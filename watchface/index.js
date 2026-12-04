import { createWidget, widget, prop, align, text_style, event, show_level } from '@zos/ui'
import { getScene, SCENE_AOD } from '@zos/app'
import { Time, HeartRate, Stress, Sleep, Weather, Calorie, BloodOxygen, Step, Workout } from '@zos/sensor'
import { openSync, readSync, writeSync, closeSync, statSync, O_RDONLY, O_WRONLY, O_CREAT, O_TRUNC } from '@zos/fs'

const LEVEL_NORMAL =
  show_level && show_level.ONLY_NORMAL !== undefined ? show_level.ONLY_NORMAL : 1
const LEVEL_AOD =
  show_level && show_level.ONLY_AOD !== undefined
    ? show_level.ONLY_AOD
    : show_level && show_level.ONAL_AOD !== undefined
      ? show_level.ONAL_AOD
      : 2

const CX = 240
const CY = 240

const COLOR_BG = 0x000000
const COLOR_LIGHT_GOLD = 0xf9e6a8
const COLOR_PRIMARY_GOLD = 0xf2a900
const COLOR_AMBER = 0xcc6f00
const COLOR_DARK_BRONZE = 0x4d2a00
const COLOR_SUBDIAL_BG = 0x0a0500
const COLOR_MONTH_BG = 0x080400

const MONTH_INITIALS = ['E', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D']
const MONTH_CX = 240
const MONTH_CY = 96
const MONTH_R = 35
const MONTH_TEXT_R = 24

const STORAGE_FILE = 'esfera_slots.json'
const DEFAULT_SLOTS = [0, 5, 6]

const SUBDIAL_CONFIGS = [
  { cx: 240, cy: 178, r: 36, labelSize: 13, valueSize: 18 },
  { cx: 134, cy: 286, r: 44, labelSize: 14, valueSize: 21 },
  { cx: 346, cy: 286, r: 44, labelSize: 14, valueSize: 21 },
]

const CARDINAL_SPECS = [
  { text: '12', x: 204, y: 12, w: 72, h: 48 },
  { text: '3', x: 406, y: 216, w: 52, h: 48 },
  { text: '6', x: 204, y: 350, w: 72, h: 48 },
  { text: '9', x: 22, y: 216, w: 52, h: 48 },
]

const MINOR_HOURS = [1, 2, 4, 5, 7, 8, 10, 11]

const STEPS_ARC_GEOM = {
  center_x: CX,
  center_y: CY,
  radius: 226,
  line_width: 8,
}

const METRICS = [
  { id: 'heart', label: 'BPM' },
  { id: 'stress', label: 'STRESS' },
  { id: 'sleep', label: 'SLEEP' },
  { id: 'fatigue', label: 'FATIGA' },
  { id: 'weather', label: 'TEMP' },
  { id: 'calorie', label: 'KCAL' },
  { id: 'spo2', label: 'SPO2' },
]

function degToRad(deg) {
  return (deg * Math.PI) / 180
}

function pad2(n) {
  return n < 10 ? '0' + n : '' + n
}

function formatNumber(n) {
  const num = Math.max(0, Math.round(Number(n) || 0))
  return String(num)
}

function safeCreateWidget(type, params) {
  try {
    if (typeof createWidget === 'function' && type !== undefined) {
      return createWidget(type, params)
    }
  } catch (e) {}
  return null
}

function safeSetProp(targetWidget, propId, value) {
  try {
    if (targetWidget && typeof targetWidget.setProperty === 'function' && propId !== undefined) {
      targetWidget.setProperty(propId, value)
    }
  } catch (e) {}
}

function safeNewSensor(Ctor) {
  try {
    if (typeof Ctor === 'function') {
      return new Ctor()
    }
  } catch (e) {}
  return null
}

function makeLineSpec(startDist, endDist, count, rStart, rEnd, color) {
  const offsets = []
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0 : i / (count - 1)
    const d = startDist + (endDist - startDist) * t
    const r = Math.max(1, Math.round(rStart + (rEnd - rStart) * t))
    offsets.push({ d, r, color })
  }
  return offsets
}

function buildHandSegments(offsets, showLevel) {
  const segments = []
  for (let i = 0; i < offsets.length; i++) {
    const seg = offsets[i]
    const w = safeCreateWidget(widget.CIRCLE, {
      center_x: CX,
      center_y: CY,
      radius: seg.r,
      color: seg.color,
      show_level: showLevel,
    })
    segments.push({ widget: w, dist: seg.d, r: seg.r, color: seg.color })
  }
  return segments
}

function updateHandSegments(segments, angleDeg, cx = CX, cy = CY) {
  if (!segments || segments.length === 0) return
  const rad = degToRad(angleDeg)
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i]
    if (!seg.widget) continue
    const px = Math.round(cx + seg.dist * cos)
    const py = Math.round(cy + seg.dist * sin)
    safeSetProp(seg.widget, prop.MORE, {
      center_x: px,
      center_y: py,
      radius: seg.r,
      color: seg.color,
    })
  }
}

function loadSlotMetrics() {
  try {
    const st = statSync({ path: STORAGE_FILE })
    if (!st || !st.size || st.size <= 0 || st.size > 128) {
      return DEFAULT_SLOTS.slice()
    }
    const fd = openSync({ path: STORAGE_FILE, flag: O_RDONLY })
    if (fd === undefined || fd === null || fd < 0) {
      return DEFAULT_SLOTS.slice()
    }
    const buf = new ArrayBuffer(st.size)
    try {
      readSync({ fd, buffer: buf })
    } finally {
      closeSync({ fd })
    }
    const bytes = new Uint8Array(buf)
    let raw = ''
    for (let i = 0; i < bytes.length; i++) {
      raw += String.fromCharCode(bytes[i])
    }
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed) && parsed.length === SUBDIAL_CONFIGS.length) {
      const valid = parsed.every(
        (v) => typeof v === 'number' && !isNaN(v) && v >= 0 && v < METRICS.length && Math.floor(v) === v
      )
      if (valid) {
        return parsed.slice()
      }
    }
  } catch (e) {}
  return DEFAULT_SLOTS.slice()
}

function saveSlotMetrics(slots) {
  try {
    const raw = JSON.stringify(slots)
    const bytes = new Uint8Array(raw.length)
    for (let i = 0; i < raw.length; i++) {
      bytes[i] = raw.charCodeAt(i) & 0x7f
    }
    const fd = openSync({ path: STORAGE_FILE, flag: O_WRONLY | O_CREAT | O_TRUNC })
    if (fd === undefined || fd === null || fd < 0) return
    try {
      writeSync({ fd, buffer: bytes.buffer })
    } finally {
      closeSync({ fd })
    }
  } catch (e) {}
}

function lastPositiveFromArray(arr, minVal = 1, maxVal = 9999) {
  if (!Array.isArray(arr) || arr.length === 0) return 0
  for (let i = arr.length - 1; i >= 0; i--) {
    const item = arr[i]
    const v = typeof item === 'object' && item !== null ? item.value || item.spo2 || 0 : item
    if (typeof v === 'number' && !isNaN(v) && v >= minVal && v <= maxVal) {
      return v
    }
  }
  return 0
}

WatchFace({
  onInit() {
    try {
      this.isAod = false
      this.selectedMetrics = DEFAULT_SLOTS.slice()
      this.timeSensor = safeNewSensor(Time)
      this.heartSensor = null
      this.stressSensor = null
      this.sleepSensor = null
      this.weatherSensor = null
      this.calorieSensor = null
      this.spo2Sensor = null
      this.stepSensor = null
      this.workoutSensor = null

      this.tickIntervalId = null
      this.isPaused = false
      this.startedAt = 0
      this.secondCounter = 0

      this.lastMonthIndex = -1
      this.lastStepsRatio = -1
      this.lastStepsText = ''
      this.lastHourDeg = null
      this.lastMinDeg = null
      this.lastAodHourDeg = null
      this.lastAodMinDeg = null
      this.subdialCache = ['', '', '']
      this.subdialLabelCache = ['', '', '']

      this.aodHourHand = null
      this.aodMinuteHand = null
      this.normalHourHand = null
      this.normalMinuteHand = null
      this.normalSecondHand = null
      this.monthTextWidgets = []
      this.monthHandSegments = null
      this.subdialWidgets = []
      this.stepsProgressArc = null
      this.stepsValueText = null

      this.onPerMinuteCb = null
      this.onHeartLastCb = null
      this.onStepCb = null
      this.onCalorieCb = null
    } catch (e) {}
  },

  build() {
    try {
      this.startedAt = Date.now()
      if (!this.timeSensor) {
        this.timeSensor = safeNewSensor(Time)
      }

      let isAod = false
      try {
        isAod =
          typeof getScene === 'function' &&
          typeof SCENE_AOD !== 'undefined' &&
          getScene() === SCENE_AOD
      } catch (e) {
        isAod = false
      }
      this.isAod = isAod

      if (this.isAod) {
        this.buildAod()
      } else {
        this.buildNormal()
      }
    } catch (e) {}
  },

  buildAod() {
    try {
      safeCreateWidget(widget.FILL_RECT, {
        x: 0,
        y: 0,
        w: 480,
        h: 480,
        color: COLOR_BG,
        show_level: LEVEL_AOD,
      })

      for (let i = 0; i < CARDINAL_SPECS.length; i++) {
        const c = CARDINAL_SPECS[i]
        safeCreateWidget(widget.TEXT, {
          x: c.x,
          y: c.y,
          w: c.w,
          h: c.h,
          color: COLOR_AMBER,
          text_size: 42,
          align_h: align.CENTER_H,
          align_v: align.CENTER_V,
          text_style: text_style.NONE,
          text: c.text,
          show_level: LEVEL_AOD,
        })
      }

      this.aodHourHand = buildHandSegments(
        makeLineSpec(-10, 89, 12, 5, 3, COLOR_AMBER),
        LEVEL_AOD
      )

      const aodMinOffsets = [
        { d: -12, r: 3, color: COLOR_DARK_BRONZE },
        ...makeLineSpec(-3, 138, 15, 4, 2, COLOR_AMBER),
      ]
      this.aodMinuteHand = buildHandSegments(aodMinOffsets, LEVEL_AOD)

      safeCreateWidget(widget.CIRCLE, {
        center_x: CX,
        center_y: CY,
        radius: 9,
        color: COLOR_DARK_BRONZE,
        show_level: LEVEL_AOD,
      })
      safeCreateWidget(widget.CIRCLE, {
        center_x: CX,
        center_y: CY,
        radius: 5,
        color: COLOR_AMBER,
        show_level: LEVEL_AOD,
      })
      safeCreateWidget(widget.CIRCLE, {
        center_x: CX,
        center_y: CY,
        radius: 2,
        color: COLOR_BG,
        show_level: LEVEL_AOD,
      })

      safeCreateWidget(widget.WIDGET_DELEGATE, {
        resume_call: () => {
          try {
            this.updateAodHands()
          } catch (e) {}
        },
        pause_call: () => {},
      })

      this.onPerMinuteCb = () => {
        try {
          this.updateAodHands()
        } catch (e) {}
      }
      if (this.timeSensor && typeof this.timeSensor.onPerMinute === 'function') {
        try {
          this.timeSensor.onPerMinute(this.onPerMinuteCb)
        } catch (e) {}
      }

      this.updateAodHands()
    } catch (e) {}
  },

  buildNormal() {
    try {
      this.selectedMetrics = loadSlotMetrics()

      this.heartSensor = safeNewSensor(HeartRate)
      this.stressSensor = safeNewSensor(Stress)
      this.sleepSensor = safeNewSensor(Sleep)
      this.weatherSensor = safeNewSensor(Weather)
      this.calorieSensor = safeNewSensor(Calorie)
      this.spo2Sensor = safeNewSensor(BloodOxygen)
      this.stepSensor = safeNewSensor(Step)
      this.workoutSensor = safeNewSensor(Workout)

      // 1. Pure AMOLED black background
      safeCreateWidget(widget.FILL_RECT, {
        x: 0,
        y: 0,
        w: 480,
        h: 480,
        color: COLOR_BG,
        show_level: LEVEL_NORMAL,
      })

      // 2. Outer bronze bezel ring
      safeCreateWidget(widget.ARC_PROGRESS, {
        center_x: CX,
        center_y: CY,
        radius: 237,
        start_angle: 0,
        end_angle: 360,
        line_width: 2,
        color: COLOR_DARK_BRONZE,
        level: 100,
        show_level: LEVEL_NORMAL,
      })

      // 3. Radial notches for hours 1, 2, 4, 5, 7, 8, 10, 11
      for (let i = 0; i < MINOR_HOURS.length; i++) {
        const deg = MINOR_HOURS[i] * 30
        safeCreateWidget(widget.ARC_PROGRESS, {
          center_x: CX,
          center_y: CY,
          radius: 215,
          start_angle: deg - 1,
          end_angle: deg + 1,
          line_width: 14,
          color: COLOR_AMBER,
          level: 100,
          show_level: LEVEL_NORMAL,
        })
      }

      // 4. Cardinal numbers (12, 3, 6, 9)
      for (let i = 0; i < CARDINAL_SPECS.length; i++) {
        const c = CARDINAL_SPECS[i]
        safeCreateWidget(widget.TEXT, {
          x: c.x,
          y: c.y,
          w: c.w,
          h: c.h,
          color: COLOR_LIGHT_GOLD,
          text_size: 42,
          align_h: align.CENTER_H,
          align_v: align.CENTER_V,
          text_style: text_style.NONE,
          text: c.text,
          show_level: LEVEL_NORMAL,
        })
      }

      // 5. Top-center Month Indicator Dial
      safeCreateWidget(widget.CIRCLE, {
        center_x: MONTH_CX,
        center_y: MONTH_CY,
        radius: MONTH_R,
        color: COLOR_DARK_BRONZE,
        show_level: LEVEL_NORMAL,
      })
      safeCreateWidget(widget.CIRCLE, {
        center_x: MONTH_CX,
        center_y: MONTH_CY,
        radius: MONTH_R - 2,
        color: COLOR_MONTH_BG,
        show_level: LEVEL_NORMAL,
      })

      this.monthTextWidgets = []
      for (let i = 0; i < 12; i++) {
        const rad = degToRad(i * 30 - 90)
        const tx = Math.round(MONTH_CX + MONTH_TEXT_R * Math.cos(rad) - 9)
        const ty = Math.round(MONTH_CY + MONTH_TEXT_R * Math.sin(rad) - 9)
        const mw = safeCreateWidget(widget.TEXT, {
          x: tx,
          y: ty,
          w: 18,
          h: 18,
          color: COLOR_DARK_BRONZE,
          text_size: 12,
          align_h: align.CENTER_H,
          align_v: align.CENTER_V,
          text_style: text_style.NONE,
          text: MONTH_INITIALS[i],
          show_level: LEVEL_NORMAL,
        })
        this.monthTextWidgets.push(mw)
      }

      this.monthHandSegments = buildHandSegments(
        [
          { d: 5, r: 2, color: COLOR_PRIMARY_GOLD },
          { d: 10, r: 2, color: COLOR_PRIMARY_GOLD },
          { d: 14, r: 2, color: COLOR_LIGHT_GOLD },
        ],
        LEVEL_NORMAL
      )
      safeCreateWidget(widget.CIRCLE, {
        center_x: MONTH_CX,
        center_y: MONTH_CY,
        radius: 3,
        color: COLOR_LIGHT_GOLD,
        show_level: LEVEL_NORMAL,
      })

      // 6. Three interactive subdials (borders, fills, labels, values)
      this.subdialWidgets = []
      for (let i = 0; i < SUBDIAL_CONFIGS.length; i++) {
        const cfg = SUBDIAL_CONFIGS[i]
        safeCreateWidget(widget.CIRCLE, {
          center_x: cfg.cx,
          center_y: cfg.cy,
          radius: cfg.r,
          color: COLOR_DARK_BRONZE,
          show_level: LEVEL_NORMAL,
        })
        safeCreateWidget(widget.CIRCLE, {
          center_x: cfg.cx,
          center_y: cfg.cy,
          radius: cfg.r - 3,
          color: COLOR_SUBDIAL_BG,
          show_level: LEVEL_NORMAL,
        })

        const labelW = safeCreateWidget(widget.TEXT, {
          x: cfg.cx - cfg.r + 4,
          y: cfg.cy - Math.round(cfg.r * 0.58),
          w: (cfg.r - 4) * 2,
          h: 20,
          color: COLOR_AMBER,
          text_size: cfg.labelSize,
          align_h: align.CENTER_H,
          align_v: align.CENTER_V,
          text_style: text_style.NONE,
          text: '---',
          show_level: LEVEL_NORMAL,
        })
        const valueW = safeCreateWidget(widget.TEXT, {
          x: cfg.cx - cfg.r + 4,
          y: cfg.cy - 4,
          w: (cfg.r - 4) * 2,
          h: 30,
          color: COLOR_LIGHT_GOLD,
          text_size: cfg.valueSize,
          align_h: align.CENTER_H,
          align_v: align.CENTER_V,
          text_style: text_style.ELLIPSIS,
          text: '--',
          show_level: LEVEL_NORMAL,
        })

        this.subdialWidgets.push({ labelW, valueW })
      }

      // 7. Bottom steps arc (9 o'clock = 270° -> 6 o'clock = 180° -> 3 o'clock = 90°)
      safeCreateWidget(widget.ARC_PROGRESS, {
        ...STEPS_ARC_GEOM,
        start_angle: 90,
        end_angle: 270,
        color: COLOR_DARK_BRONZE,
        level: 100,
        show_level: LEVEL_NORMAL,
      })
      this.stepsProgressArc = safeCreateWidget(widget.ARC_PROGRESS, {
        ...STEPS_ARC_GEOM,
        start_angle: 269,
        end_angle: 270,
        color: COLOR_PRIMARY_GOLD,
        level: 0,
        show_level: LEVEL_NORMAL,
      })

      this.stepsValueText = safeCreateWidget(widget.TEXT, {
        x: 165,
        y: 404,
        w: 150,
        h: 26,
        color: COLOR_LIGHT_GOLD,
        text_size: 22,
        align_h: align.CENTER_H,
        align_v: align.CENTER_V,
        text_style: text_style.NONE,
        text: '0',
        show_level: LEVEL_NORMAL,
      })
      safeCreateWidget(widget.TEXT, {
        x: 190,
        y: 430,
        w: 100,
        h: 16,
        color: COLOR_AMBER,
        text_size: 13,
        align_h: align.CENTER_H,
        align_v: align.CENTER_V,
        text_style: text_style.NONE,
        text: 'PASOS',
        show_level: LEVEL_NORMAL,
      })

      // 8. Three analog clock hands + center hub cap
      this.normalHourHand = buildHandSegments(
        makeLineSpec(-10, 92, 13, 6, 3, COLOR_LIGHT_GOLD),
        LEVEL_NORMAL
      )
      this.normalMinuteHand = buildHandSegments(
        makeLineSpec(-12, 141, 18, 5, 2, COLOR_PRIMARY_GOLD),
        LEVEL_NORMAL
      )

      const secondOffsets = [{ d: -20, r: 4, color: COLOR_AMBER }, { d: -12, r: 3, color: COLOR_AMBER }]
      for (let d = 8; d <= 162; d += 11) {
        secondOffsets.push({ d, r: 2, color: COLOR_AMBER })
      }
      secondOffsets.push({ d: 172, r: 3, color: COLOR_PRIMARY_GOLD })
      this.normalSecondHand = buildHandSegments(secondOffsets, LEVEL_NORMAL)

      safeCreateWidget(widget.CIRCLE, {
        center_x: CX,
        center_y: CY,
        radius: 11,
        color: COLOR_DARK_BRONZE,
        show_level: LEVEL_NORMAL,
      })
      safeCreateWidget(widget.CIRCLE, {
        center_x: CX,
        center_y: CY,
        radius: 7,
        color: COLOR_PRIMARY_GOLD,
        show_level: LEVEL_NORMAL,
      })
      safeCreateWidget(widget.CIRCLE, {
        center_x: CX,
        center_y: CY,
        radius: 3,
        color: COLOR_LIGHT_GOLD,
        show_level: LEVEL_NORMAL,
      })

      // 9. Top-layer invisible IMG hitboxes over the 3 subdials
      for (let i = 0; i < SUBDIAL_CONFIGS.length; i++) {
        const cfg = SUBDIAL_CONFIGS[i]
        const slotIndex = i
        const hitbox = safeCreateWidget(widget.IMG, {
          x: cfg.cx - cfg.r,
          y: cfg.cy - cfg.r,
          w: cfg.r * 2,
          h: cfg.r * 2,
          show_level: LEVEL_NORMAL,
        })
        if (hitbox && typeof hitbox.addEventListener === 'function') {
          let downState = null
          try {
            hitbox.addEventListener(event.CLICK_DOWN, (info) => {
              try {
                downState = {
                  t: Date.now(),
                  x: info && typeof info.x === 'number' ? info.x : null,
                  y: info && typeof info.y === 'number' ? info.y : null,
                }
              } catch (e) {}
            })
            hitbox.addEventListener(event.CLICK_UP, (info) => {
              try {
                if (downState) {
                  const elapsed = Date.now() - downState.t
                  if (elapsed > 650) {
                    downState = null
                    return
                  }
                  if (
                    downState.x !== null &&
                    downState.y !== null &&
                    info &&
                    typeof info.x === 'number' &&
                    typeof info.y === 'number'
                  ) {
                    if (
                      Math.abs(info.x - downState.x) > 28 ||
                      Math.abs(info.y - downState.y) > 28
                    ) {
                      downState = null
                      return
                    }
                  }
                }
                downState = null
                this.cycleSubdialMetric(slotIndex)
              } catch (e) {}
            })
          } catch (e) {}
        }
      }

      // 10. Lifecycle delegate, listeners, initial paint & 1s ticker
      safeCreateWidget(widget.WIDGET_DELEGATE, {
        resume_call: () => {
          try {
            this.isPaused = false
            this.updateAll()
            this.startTickTimer()
          } catch (e) {}
        },
        pause_call: () => {
          try {
            if (Date.now() - this.startedAt < 1500) return
            this.isPaused = true
            this.stopTickTimer()
          } catch (e) {}
        },
      })

      this.attachNormalListeners()
      this.updateAll()
      this.startTickTimer()
    } catch (e) {}
  },

  attachNormalListeners() {
    this.onPerMinuteCb = () => {
      try {
        this.updateAll()
      } catch (e) {}
    }
    if (this.timeSensor && typeof this.timeSensor.onPerMinute === 'function') {
      try {
        this.timeSensor.onPerMinute(this.onPerMinuteCb)
      } catch (e) {}
    }

    this.onHeartLastCb = () => {
      try {
        this.refreshActiveSubdials()
      } catch (e) {}
    }
    if (this.heartSensor && typeof this.heartSensor.onLastChange === 'function') {
      try {
        this.heartSensor.onLastChange(this.onHeartLastCb)
      } catch (e) {}
    }

    this.onStepCb = () => {
      try {
        this.updateStepsDisplay()
      } catch (e) {}
    }
    if (this.stepSensor && typeof this.stepSensor.onChange === 'function') {
      try {
        this.stepSensor.onChange(this.onStepCb)
      } catch (e) {}
    }

    this.onCalorieCb = () => {
      try {
        this.refreshActiveSubdials()
      } catch (e) {}
    }
    if (this.calorieSensor && typeof this.calorieSensor.onChange === 'function') {
      try {
        this.calorieSensor.onChange(this.onCalorieCb)
      } catch (e) {}
    }
  },

  startTickTimer() {
    this.stopTickTimer()
    try {
      if (typeof setInterval !== 'function') return
      this.tickIntervalId = setInterval(() => {
        try {
          if (this.isPaused) return
          this.updateNormalHands()
          this.secondCounter = (this.secondCounter + 1) % 5
          if (this.secondCounter === 0) {
            this.refreshActiveSubdials()
            this.updateStepsDisplay()
          }
        } catch (e) {}
      }, 1000)
    } catch (e) {
      this.tickIntervalId = null
    }
  },

  stopTickTimer() {
    if (this.tickIntervalId === null) return
    try {
      if (typeof clearInterval === 'function') {
        clearInterval(this.tickIntervalId)
      }
    } catch (e) {}
    this.tickIntervalId = null
  },

  getTimeSnapshot() {
    let hour = 0
    let minute = 0
    let second = 0
    let month = 1
    try {
      if (this.timeSensor) {
        hour =
          typeof this.timeSensor.getHours === 'function'
            ? this.timeSensor.getHours()
            : this.timeSensor.hour || 0
        minute =
          typeof this.timeSensor.getMinutes === 'function'
            ? this.timeSensor.getMinutes()
            : this.timeSensor.minute || 0
        second =
          typeof this.timeSensor.getSeconds === 'function'
            ? this.timeSensor.getSeconds()
            : this.timeSensor.second || 0
        month =
          typeof this.timeSensor.getMonth === 'function'
            ? this.timeSensor.getMonth()
            : this.timeSensor.month || 1
      }
    } catch (e) {}
    return {
      hour: typeof hour === 'number' && !isNaN(hour) ? hour : 0,
      minute: typeof minute === 'number' && !isNaN(minute) ? minute : 0,
      second: typeof second === 'number' && !isNaN(second) ? second : 0,
      month: typeof month === 'number' && !isNaN(month) ? month : 1,
    }
  },

  updateAodHands() {
    const { hour, minute } = this.getTimeSnapshot()
    const aodMinDeg = minute * 6 - 90
    const aodHourDeg = ((hour % 12) + minute / 60) * 30 - 90

    if (this.lastAodHourDeg === null || Math.abs(aodHourDeg - this.lastAodHourDeg) >= 0.1) {
      this.lastAodHourDeg = aodHourDeg
      updateHandSegments(this.aodHourHand, aodHourDeg)
    }
    if (this.lastAodMinDeg === null || Math.abs(aodMinDeg - this.lastAodMinDeg) >= 0.1) {
      this.lastAodMinDeg = aodMinDeg
      updateHandSegments(this.aodMinuteHand, aodMinDeg)
    }
  },

  updateNormalHands() {
    const { hour, minute, second, month } = this.getTimeSnapshot()
    const secDeg = second * 6 - 90
    const minDeg = (minute + second / 60) * 6 - 90
    const hourDeg = ((hour % 12) + minute / 60 + second / 3600) * 30 - 90

    if (this.lastHourDeg === null || Math.abs(hourDeg - this.lastHourDeg) >= 0.05) {
      this.lastHourDeg = hourDeg
      updateHandSegments(this.normalHourHand, hourDeg)
    }
    if (this.lastMinDeg === null || Math.abs(minDeg - this.lastMinDeg) >= 0.05) {
      this.lastMinDeg = minDeg
      updateHandSegments(this.normalMinuteHand, minDeg)
    }
    updateHandSegments(this.normalSecondHand, secDeg)

    this.updateMonthDial(month)
  },

  updateMonthDial(month) {
    const idx = Math.max(0, Math.min(11, (month || 1) - 1))
    if (idx === this.lastMonthIndex) return
    this.lastMonthIndex = idx

    for (let i = 0; i < this.monthTextWidgets.length; i++) {
      safeSetProp(this.monthTextWidgets[i], prop.MORE, {
        color: i === idx ? COLOR_LIGHT_GOLD : COLOR_DARK_BRONZE,
      })
    }
    updateHandSegments(this.monthHandSegments, idx * 30 - 90, MONTH_CX, MONTH_CY)
  },

  cycleSubdialMetric(slotIndex) {
    try {
      if (slotIndex < 0 || slotIndex >= SUBDIAL_CONFIGS.length) return
      const nextIdx = (this.selectedMetrics[slotIndex] + 1) % METRICS.length
      this.selectedMetrics[slotIndex] = nextIdx
      saveSlotMetrics(this.selectedMetrics)
      this.updateSubdial(slotIndex)
    } catch (e) {}
  },

  readMetricValue(metricId) {
    try {
      if (metricId === 'heart') {
        let bpm = 0
        if (this.heartSensor) {
          if (typeof this.heartSensor.getLast === 'function') bpm = this.heartSensor.getLast()
          if (!bpm && typeof this.heartSensor.getToday === 'function') {
            bpm = lastPositiveFromArray(this.heartSensor.getToday(), 25, 240)
          }
          if (!bpm && typeof this.heartSensor.getResting === 'function') {
            bpm = this.heartSensor.getResting()
          }
        }
        return typeof bpm === 'number' && bpm > 0 ? String(Math.round(bpm)) : '--'
      }

      if (metricId === 'stress') {
        let val = 0
        if (this.stressSensor) {
          if (typeof this.stressSensor.getCurrent === 'function') {
            const res = this.stressSensor.getCurrent()
            val = typeof res === 'object' && res !== null ? res.value : res
          }
          if ((!val || val <= 0) && typeof this.stressSensor.getToday === 'function') {
            val = lastPositiveFromArray(this.stressSensor.getToday(), 1, 100)
          }
        }
        return typeof val === 'number' && val > 0 ? String(Math.round(val)) : '--'
      }

      if (metricId === 'sleep') {
        let totalMins = 0
        if (this.sleepSensor) {
          try {
            if (typeof this.sleepSensor.updateInfo === 'function') {
              this.sleepSensor.updateInfo()
            }
          } catch (e) {}
          if (typeof this.sleepSensor.getInfo === 'function') {
            const info = this.sleepSensor.getInfo()
            if (info && typeof info.totalTime === 'number') totalMins = info.totalTime
          }
        }
        if (typeof totalMins === 'number' && totalMins > 0) {
          const rounded = Math.round(totalMins)
          const h = Math.floor(rounded / 60)
          const m = rounded % 60
          return h + 'h ' + pad2(m) + 'm'
        }
        return '0h 00m'
      }

      if (metricId === 'fatigue') {
        if (this.workoutSensor && typeof this.workoutSensor.getStatus === 'function') {
          const st = this.workoutSensor.getStatus()
          if (st && typeof st.trainingLoad === 'number' && st.trainingLoad > 0) {
            return String(Math.round(st.trainingLoad))
          }
          if (st && typeof st.fullRecoveryTime === 'number' && st.fullRecoveryTime > 0) {
            return Math.round(st.fullRecoveryTime) + 'h'
          }
        }
        return '--'
      }

      if (metricId === 'weather') {
        if (this.weatherSensor && typeof this.weatherSensor.getForecast === 'function') {
          const data = this.weatherSensor.getForecast()
          if (
            data &&
            data.forecastData &&
            Array.isArray(data.forecastData.data) &&
            data.forecastData.data.length > 0
          ) {
            const today = data.forecastData.data[0]
            if (today) {
              if (typeof today.current === 'number' && !isNaN(today.current) && today.current > -80 && today.current < 80) {
                return Math.round(today.current) + '°C'
              }
              if (typeof today.temp === 'number' && !isNaN(today.temp) && today.temp > -80 && today.temp < 80) {
                return Math.round(today.temp) + '°C'
              }
              if (
                typeof today.high === 'number' &&
                !isNaN(today.high) &&
                typeof today.low === 'number' &&
                !isNaN(today.low) &&
                today.high > -80 &&
                today.high < 80 &&
                today.low > -80 &&
                today.low < 80
              ) {
                return Math.round((today.high + today.low) / 2) + '°C'
              }
              if (typeof today.high === 'number' && !isNaN(today.high) && today.high > -80 && today.high < 80) {
                return Math.round(today.high) + '°C'
              }
            }
          }
        }
        return '--°C'
      }

      if (metricId === 'calorie') {
        let kcal = 0
        if (this.calorieSensor && typeof this.calorieSensor.getCurrent === 'function') {
          kcal = this.calorieSensor.getCurrent()
        }
        return typeof kcal === 'number' && !isNaN(kcal) && kcal >= 0 ? formatNumber(kcal) : '0'
      }

      if (metricId === 'spo2') {
        let spo2 = 0
        if (this.spo2Sensor) {
          if (typeof this.spo2Sensor.getCurrent === 'function') {
            const res = this.spo2Sensor.getCurrent()
            spo2 = typeof res === 'object' && res !== null ? res.value : res
          }
          if ((!spo2 || spo2 <= 0) && typeof this.spo2Sensor.getLastDay === 'function') {
            spo2 = lastPositiveFromArray(this.spo2Sensor.getLastDay(), 50, 100)
          }
        }
        return typeof spo2 === 'number' && spo2 > 0 ? Math.round(spo2) + '%' : '--%'
      }
    } catch (e) {}
    return '--'
  },

  updateSubdial(slotIndex) {
    const widgets = this.subdialWidgets[slotIndex]
    if (!widgets) return
    const metric = METRICS[this.selectedMetrics[slotIndex]] || METRICS[0]
    const valueText = this.readMetricValue(metric.id)

    if (this.subdialLabelCache[slotIndex] !== metric.label) {
      this.subdialLabelCache[slotIndex] = metric.label
      safeSetProp(widgets.labelW, prop.MORE, { text: metric.label })
    }
    if (this.subdialCache[slotIndex] !== valueText) {
      this.subdialCache[slotIndex] = valueText
      safeSetProp(widgets.valueW, prop.MORE, { text: valueText })
    }
  },

  refreshActiveSubdials() {
    for (let i = 0; i < SUBDIAL_CONFIGS.length; i++) {
      this.updateSubdial(i)
    }
  },

  updateStepsDisplay() {
    let current = 0
    let target = 8000
    try {
      if (this.stepSensor) {
        if (typeof this.stepSensor.getCurrent === 'function') {
          current = this.stepSensor.getCurrent()
        }
        if (typeof this.stepSensor.getTarget === 'function') {
          const t = this.stepSensor.getTarget()
          if (typeof t === 'number' && t > 0) target = t
        }
      }
    } catch (e) {}

    const safeCurrent = Math.max(0, Math.round(Number(current) || 0))
    const ratio = target > 0 ? Math.max(0, Math.min(1, safeCurrent / target)) : 0

    const stepsStr = formatNumber(safeCurrent)
    if (stepsStr !== this.lastStepsText) {
      this.lastStepsText = stepsStr
      safeSetProp(this.stepsValueText, prop.MORE, { text: stepsStr })
    }

    if (Math.abs(ratio - this.lastStepsRatio) >= 0.002 || this.lastStepsRatio < 0) {
      this.lastStepsRatio = ratio
      if (safeCurrent <= 0 || ratio <= 0) {
        safeSetProp(this.stepsProgressArc, prop.MORE, {
          ...STEPS_ARC_GEOM,
          start_angle: 269,
          end_angle: 270,
          color: COLOR_PRIMARY_GOLD,
          level: 0,
        })
      } else {
        const startAngle = Math.min(269, Math.max(90, Math.round(270 - 180 * ratio)))
        safeSetProp(this.stepsProgressArc, prop.MORE, {
          ...STEPS_ARC_GEOM,
          start_angle: startAngle,
          end_angle: 270,
          color: COLOR_PRIMARY_GOLD,
          level: 100,
        })
      }
    }
  },

  updateAll() {
    try {
      if (this.isAod) {
        this.updateAodHands()
        return
      }
      this.updateNormalHands()
      this.refreshActiveSubdials()
      this.updateStepsDisplay()
    } catch (e) {}
  },

  onDestroy() {
    try {
      this.stopTickTimer()
    } catch (e) {}
    try {
      if (this.timeSensor && this.onPerMinuteCb && typeof this.timeSensor.offPerMinute === 'function') {
        this.timeSensor.offPerMinute(this.onPerMinuteCb)
      }
    } catch (e) {}
    try {
      if (this.heartSensor && this.onHeartLastCb && typeof this.heartSensor.offLastChange === 'function') {
        this.heartSensor.offLastChange(this.onHeartLastCb)
      }
    } catch (e) {}
    try {
      if (this.stepSensor && this.onStepCb && typeof this.stepSensor.offChange === 'function') {
        this.stepSensor.offChange(this.onStepCb)
      }
    } catch (e) {}
    try {
      if (this.calorieSensor && this.onCalorieCb && typeof this.calorieSensor.offChange === 'function') {
        this.calorieSensor.offChange(this.onCalorieCb)
      }
    } catch (e) {}
  },
})
