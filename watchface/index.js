import * as zosUI from '@zos/ui'
import * as zosSensor from '@zos/sensor'
import * as zosStorage from '@zos/storage'

const ui = zosUI && zosUI.createWidget ? zosUI : typeof hmUI !== 'undefined' ? hmUI : {}
const sensorMod = zosSensor && zosSensor.Time ? zosSensor : typeof hmSensor !== 'undefined' ? hmSensor : {}
const createWidget = ui.createWidget || (typeof hmUI !== 'undefined' ? hmUI.createWidget : null)
const W = ui.widget || (typeof hmUI !== 'undefined' ? hmUI.widget : {})
const PROP = ui.prop || (typeof hmUI !== 'undefined' ? hmUI.prop : {})
const ALIGN = ui.align || (typeof hmUI !== 'undefined' ? hmUI.align : {})
const TEXT_STYLE = ui.text_style || (typeof hmUI !== 'undefined' ? hmUI.text_style : {})
const EVENT = ui.event || (typeof hmUI !== 'undefined' ? hmUI.event : {})
const SHOW_LEVEL = ui.show_level || (typeof hmUI !== 'undefined' ? hmUI.show_level : {})

const LEVEL_NORMAL = SHOW_LEVEL.ONLY_NORMAL !== undefined ? SHOW_LEVEL.ONLY_NORMAL : 1
const LEVEL_AOD =
  SHOW_LEVEL.ONLY_AOD !== undefined
    ? SHOW_LEVEL.ONLY_AOD
    : SHOW_LEVEL.ONAL_AOD !== undefined
      ? SHOW_LEVEL.ONAL_AOD
      : 2
const LEVEL_BOTH = LEVEL_NORMAL | LEVEL_AOD

const CX = 240
const CY = 240

const COLOR_BG = 0x000000
const COLOR_LIGHT_GOLD = 0xf9e6a8
const COLOR_PRIMARY_GOLD = 0xf2a900
const COLOR_AMBER = 0xcc6f00
const COLOR_DARK_BRONZE = 0x4d2a00
const COLOR_SUBDIAL_BG = 0x0a0500
const COLOR_MONTH_BG = 0x060300

const MONTH_INITIALS = ['E', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D']
const MONTH_CX = 240
const MONTH_CY = 96
const MONTH_R = 35
const MONTH_TEXT_R = 24

const SUBDIAL_CONFIGS = [
  { cx: 240, cy: 176, r: 37, labelSize: 13, valueSize: 18, storageKey: 'esfera_bal_slot_0', defaultMetric: 0 },
  { cx: 134, cy: 286, r: 44, labelSize: 14, valueSize: 21, storageKey: 'esfera_bal_slot_1', defaultMetric: 5 },
  { cx: 346, cy: 286, r: 44, labelSize: 14, valueSize: 21, storageKey: 'esfera_bal_slot_2', defaultMetric: 6 },
]

const STEPS_ARC_R = 228
const STEPS_ARC_W = 7
const STEPS_ARC_BOX = {
  x: CX - STEPS_ARC_R,
  y: CY - STEPS_ARC_R,
  w: STEPS_ARC_R * 2,
  h: STEPS_ARC_R * 2,
  radius: STEPS_ARC_R,
  line_width: STEPS_ARC_W,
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

function safeCreateSensor(zosClassName, hmIdKey) {
  try {
    if (sensorMod && typeof sensorMod[zosClassName] === 'function') {
      return new sensorMod[zosClassName]()
    }
  } catch (e) {}
  try {
    if (typeof hmSensor !== 'undefined' && hmSensor.createSensor && hmSensor.id && hmSensor.id[hmIdKey] !== undefined) {
      return hmSensor.createSensor(hmSensor.id[hmIdKey])
    }
  } catch (e) {}
  return null
}

function buildHandSegments(spec, showLevel) {
  const segments = []
  for (let i = 0; i < spec.offsets.length; i++) {
    const seg = spec.offsets[i]
    const w = createWidget(W.CIRCLE, {
      center_x: CX,
      center_y: CY,
      radius: seg.r,
      color: seg.color || spec.color,
      show_level: showLevel,
    })
    segments.push({ widget: w, dist: seg.d, r: seg.r, color: seg.color || spec.color })
  }
  return segments
}

function updateHandSegments(segments, angleDeg, cx = CX, cy = CY) {
  const rad = degToRad(angleDeg)
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i]
    const px = Math.round(cx + seg.dist * cos)
    const py = Math.round(cy + seg.dist * sin)
    seg.widget.setProperty(PROP.MORE, {
      center_x: px,
      center_y: py,
      radius: seg.r,
      color: seg.color,
    })
  }
}

function makeLineSpec(startDist, endDist, count, rStart, rEnd, color) {
  const offsets = []
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0 : i / (count - 1)
    const d = startDist + (endDist - startDist) * t
    const r = Math.max(1, Math.round(rStart + (rEnd - rStart) * t))
    offsets.push({ d, r, color })
  }
  return { color, offsets }
}

WatchFace({
  onInit() {
    this.storage = null
    try {
      if (zosStorage && typeof zosStorage.LocalStorage === 'function') {
        this.storage = new zosStorage.LocalStorage()
      } else if (zosStorage && zosStorage.localStorage) {
        this.storage = zosStorage.localStorage
      }
    } catch (e) {
      this.storage = null
    }

    this.selectedMetrics = SUBDIAL_CONFIGS.map((cfg) => this.loadSlotMetric(cfg.storageKey, cfg.defaultMetric))

    this.timeSensor = safeCreateSensor('Time', 'TIME')
    this.heartSensor = safeCreateSensor('HeartRate', 'HEART')
    this.stressSensor = safeCreateSensor('Stress', 'STRESS')
    this.sleepSensor = safeCreateSensor('Sleep', 'SLEEP')
    this.workoutSensor = safeCreateSensor('Workout', 'WORKOUT')
    this.fatigueSensor = safeCreateSensor('Fatigue', 'FATIGUE')
    this.bodyBatterySensor = safeCreateSensor('BodyBattery', 'BODY_BATTERY')
    this.weatherSensor = safeCreateSensor('Weather', 'WEATHER')
    this.calorieSensor = safeCreateSensor('Calorie', 'CALORIE')
    this.spo2Sensor = safeCreateSensor('BloodOxygen', 'SPO2')
    this.stepSensor = safeCreateSensor('Step', 'STEP')

    this.liveHeartRate = 0
    this.secondCounter = 0
    this.tickTimer = null
    this.isPaused = false
    this.lastMonthIndex = -1
    this.lastStepsRatio = -1
    this.lastStepsText = ''
  },

  loadSlotMetric(key, fallbackIdx) {
    try {
      if (this.storage && typeof this.storage.getItem === 'function') {
        const raw = this.storage.getItem(key)
        const val = parseInt(raw, 10)
        if (!isNaN(val) && val >= 0 && val < METRICS.length) {
          return val
        }
      }
    } catch (e) {}
    try {
      if (typeof hmFS !== 'undefined' && typeof hmFS.SysProGetInt === 'function') {
        const val = hmFS.SysProGetInt(key)
        if (typeof val === 'number' && val >= 0 && val < METRICS.length) {
          return val
        }
      }
    } catch (e) {}
    return fallbackIdx
  },

  saveSlotMetric(key, metricIdx) {
    try {
      if (this.storage && typeof this.storage.setItem === 'function') {
        this.storage.setItem(key, String(metricIdx))
      }
    } catch (e) {}
    try {
      if (typeof hmFS !== 'undefined' && typeof hmFS.SysProSetInt === 'function') {
        hmFS.SysProSetInt(key, metricIdx)
      }
    } catch (e) {}
  },

  build() {
    if (!createWidget) return

    // 1. Pure AMOLED Black background (Normal + AOD)
    createWidget(W.FILL_RECT, {
      x: 0,
      y: 0,
      w: 480,
      h: 480,
      color: COLOR_BG,
      show_level: LEVEL_BOTH,
    })

    // 2. Outer bezel ring & 60 perimeter hour/minute markers (Normal mode)
    createWidget(W.CIRCLE, {
      center_x: CX,
      center_y: CY,
      radius: 238,
      color: COLOR_DARK_BRONZE,
      show_level: LEVEL_NORMAL,
    })
    createWidget(W.CIRCLE, {
      center_x: CX,
      center_y: CY,
      radius: 236,
      color: COLOR_BG,
      show_level: LEVEL_NORMAL,
    })

    for (let m = 0; m < 60; m++) {
      if (m % 15 === 0) continue
      const rad = degToRad(m * 6 - 90)
      if (m % 5 === 0) {
        // Hours 1, 2, 4, 5, 7, 8, 10, 11
        createWidget(W.CIRCLE, {
          center_x: Math.round(CX + 215 * Math.cos(rad)),
          center_y: Math.round(CY + 215 * Math.sin(rad)),
          radius: 5,
          color: COLOR_AMBER,
          show_level: LEVEL_NORMAL,
        })
        createWidget(W.CIRCLE, {
          center_x: Math.round(CX + 204 * Math.cos(rad)),
          center_y: Math.round(CY + 204 * Math.sin(rad)),
          radius: 3,
          color: COLOR_DARK_BRONZE,
          show_level: LEVEL_NORMAL,
        })
      } else {
        // Skip minute dots right adjacent to wide 12, 3, 9 numerals
        if (m === 59 || m === 1 || m === 14 || m === 16 || m === 44 || m === 46) continue
        createWidget(W.CIRCLE, {
          center_x: Math.round(CX + 215 * Math.cos(rad)),
          center_y: Math.round(CY + 215 * Math.sin(rad)),
          radius: 2,
          color: COLOR_DARK_BRONZE,
          show_level: LEVEL_NORMAL,
        })
      }
    }

    // 3. Cardinal numbers (12, 3, 6, 9) - Normal and AOD at identical coordinates
    const cardinalSpecs = [
      { text: '12', x: 204, y: 12, w: 72, h: 48 },
      { text: '3', x: 406, y: 216, w: 52, h: 48 },
      { text: '6', x: 204, y: 350, w: 72, h: 48 },
      { text: '9', x: 22, y: 216, w: 52, h: 48 },
    ]
    for (let i = 0; i < cardinalSpecs.length; i++) {
      const c = cardinalSpecs[i]
      createWidget(W.TEXT, {
        x: c.x,
        y: c.y,
        w: c.w,
        h: c.h,
        color: COLOR_LIGHT_GOLD,
        text_size: 40,
        align_h: ALIGN.CENTER_H,
        align_v: ALIGN.CENTER_V,
        text_style: TEXT_STYLE.NONE,
        text: c.text,
        show_level: LEVEL_NORMAL,
      })
      createWidget(W.TEXT, {
        x: c.x,
        y: c.y,
        w: c.w,
        h: c.h,
        color: COLOR_AMBER,
        text_size: 40,
        align_h: ALIGN.CENTER_H,
        align_v: ALIGN.CENTER_V,
        text_style: TEXT_STYLE.NONE,
        text: c.text,
        show_level: LEVEL_AOD,
      })
    }

    // 4. Month indicator dial (top center below 12)
    createWidget(W.CIRCLE, {
      center_x: MONTH_CX,
      center_y: MONTH_CY,
      radius: MONTH_R,
      color: COLOR_DARK_BRONZE,
      show_level: LEVEL_NORMAL,
    })
    createWidget(W.CIRCLE, {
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
      const mw = createWidget(W.TEXT, {
        x: tx,
        y: ty,
        w: 18,
        h: 18,
        color: COLOR_DARK_BRONZE,
        text_size: 12,
        align_h: ALIGN.CENTER_H,
        align_v: ALIGN.CENTER_V,
        text_style: TEXT_STYLE.NONE,
        text: MONTH_INITIALS[i],
        show_level: LEVEL_NORMAL,
      })
      this.monthTextWidgets.push(mw)
    }

    this.monthHandSegments = []
    const monthHandRadii = [
      { d: 4, r: 2, color: COLOR_PRIMARY_GOLD },
      { d: 8, r: 2, color: COLOR_PRIMARY_GOLD },
      { d: 12, r: 2, color: COLOR_PRIMARY_GOLD },
      { d: 15, r: 2, color: COLOR_LIGHT_GOLD },
    ]
    for (let i = 0; i < monthHandRadii.length; i++) {
      const seg = monthHandRadii[i]
      const w = createWidget(W.CIRCLE, {
        center_x: MONTH_CX,
        center_y: MONTH_CY,
        radius: seg.r,
        color: seg.color,
        show_level: LEVEL_NORMAL,
      })
      this.monthHandSegments.push({ widget: w, dist: seg.d, r: seg.r, color: seg.color })
    }
    createWidget(W.CIRCLE, {
      center_x: MONTH_CX,
      center_y: MONTH_CY,
      radius: 3,
      color: COLOR_LIGHT_GOLD,
      show_level: LEVEL_NORMAL,
    })

    // 5. Three interactive subdials
    this.subdialWidgets = []
    for (let i = 0; i < SUBDIAL_CONFIGS.length; i++) {
      const cfg = SUBDIAL_CONFIGS[i]
      createWidget(W.CIRCLE, {
        center_x: cfg.cx,
        center_y: cfg.cy,
        radius: cfg.r,
        color: COLOR_DARK_BRONZE,
        show_level: LEVEL_NORMAL,
      })
      createWidget(W.CIRCLE, {
        center_x: cfg.cx,
        center_y: cfg.cy,
        radius: cfg.r - 3,
        color: COLOR_SUBDIAL_BG,
        show_level: LEVEL_NORMAL,
      })
      createWidget(W.ARC, {
        x: cfg.cx - (cfg.r - 6),
        y: cfg.cy - (cfg.r - 6),
        w: (cfg.r - 6) * 2,
        h: (cfg.r - 6) * 2,
        radius: cfg.r - 6,
        start_angle: -145,
        end_angle: -35,
        line_width: 2,
        color: COLOR_DARK_BRONZE,
        show_level: LEVEL_NORMAL,
      })

      const labelW = createWidget(W.TEXT, {
        x: cfg.cx - cfg.r + 4,
        y: cfg.cy - Math.round(cfg.r * 0.62),
        w: (cfg.r - 4) * 2,
        h: 20,
        color: COLOR_AMBER,
        text_size: cfg.labelSize,
        align_h: ALIGN.CENTER_H,
        align_v: ALIGN.CENTER_V,
        text_style: TEXT_STYLE.NONE,
        text: '---',
        show_level: LEVEL_NORMAL,
      })
      const valueW = createWidget(W.TEXT, {
        x: cfg.cx - cfg.r + 4,
        y: cfg.cy - 6,
        w: (cfg.r - 4) * 2,
        h: 32,
        color: COLOR_LIGHT_GOLD,
        text_size: cfg.valueSize,
        align_h: ALIGN.CENTER_H,
        align_v: ALIGN.CENTER_V,
        text_style: TEXT_STYLE.ELLIPSIS,
        text: '--',
        show_level: LEVEL_NORMAL,
      })

      this.subdialWidgets.push({ labelW, valueW })
    }

    // 6. Bottom steps arc (from 9 o'clock = 180 deg through 6 o'clock = 90 deg to 3 o'clock = 0 deg)
    createWidget(W.ARC, {
      ...STEPS_ARC_BOX,
      start_angle: 0,
      end_angle: 180,
      color: COLOR_DARK_BRONZE,
      show_level: LEVEL_NORMAL,
    })
    this.stepsProgressArc = createWidget(W.ARC, {
      ...STEPS_ARC_BOX,
      start_angle: 179,
      end_angle: 180,
      color: COLOR_PRIMARY_GOLD,
      show_level: LEVEL_NORMAL,
    })
    this.stepsProgressArc.setProperty(PROP.VISIBLE, false)

    this.stepsValueText = createWidget(W.TEXT, {
      x: 165,
      y: 404,
      w: 150,
      h: 26,
      color: COLOR_LIGHT_GOLD,
      text_size: 20,
      align_h: ALIGN.CENTER_H,
      align_v: ALIGN.CENTER_V,
      text_style: TEXT_STYLE.NONE,
      text: '0',
      show_level: LEVEL_NORMAL,
    })
    createWidget(W.TEXT, {
      x: 190,
      y: 430,
      w: 100,
      h: 16,
      color: COLOR_AMBER,
      text_size: 12,
      align_h: ALIGN.CENTER_H,
      align_v: ALIGN.CENTER_V,
      text_style: TEXT_STYLE.NONE,
      text: 'PASOS',
      show_level: LEVEL_NORMAL,
    })

    // 7. Analog clock hands (Normal mode)
    this.normalHourHand = buildHandSegments(makeLineSpec(-16, 108, 15, 6, 3, COLOR_LIGHT_GOLD), LEVEL_NORMAL)
    this.normalMinuteHand = buildHandSegments(makeLineSpec(-20, 154, 19, 5, 2, COLOR_PRIMARY_GOLD), LEVEL_NORMAL)
    this.normalSecondHand = buildHandSegments(
      {
        color: COLOR_AMBER,
        offsets: [
          ...makeLineSpec(-28, -16, 3, 3, 4, COLOR_AMBER).offsets,
          ...makeLineSpec(-12, 182, 22, 2, 1, COLOR_AMBER).offsets,
        ],
      },
      LEVEL_NORMAL
    )

    // Center hub cap (Normal mode)
    createWidget(W.CIRCLE, { center_x: CX, center_y: CY, radius: 12, color: COLOR_DARK_BRONZE, show_level: LEVEL_NORMAL })
    createWidget(W.CIRCLE, { center_x: CX, center_y: CY, radius: 9, color: COLOR_PRIMARY_GOLD, show_level: LEVEL_NORMAL })
    createWidget(W.CIRCLE, { center_x: CX, center_y: CY, radius: 5, color: COLOR_LIGHT_GOLD, show_level: LEVEL_NORMAL })
    createWidget(W.CIRCLE, { center_x: CX, center_y: CY, radius: 2, color: COLOR_BG, show_level: LEVEL_NORMAL })

    // 8. Analog clock hands + center cap (AOD mode: no second hand, muted bronze/amber palette)
    this.aodHourHand = buildHandSegments(makeLineSpec(-14, 104, 14, 5, 3, COLOR_AMBER), LEVEL_AOD)
    this.aodMinuteHand = buildHandSegments(makeLineSpec(-18, 148, 18, 4, 2, COLOR_DARK_BRONZE), LEVEL_AOD)
    createWidget(W.CIRCLE, { center_x: CX, center_y: CY, radius: 9, color: COLOR_DARK_BRONZE, show_level: LEVEL_AOD })
    createWidget(W.CIRCLE, { center_x: CX, center_y: CY, radius: 5, color: COLOR_AMBER, show_level: LEVEL_AOD })
    createWidget(W.CIRCLE, { center_x: CX, center_y: CY, radius: 2, color: COLOR_BG, show_level: LEVEL_AOD })

    // 9. Top-layer touch hitboxes over the 3 subdials (created above hands so hands never block taps)
    const clickEvt = EVENT.CLICK_UP !== undefined ? EVENT.CLICK_UP : 1
    for (let i = 0; i < SUBDIAL_CONFIGS.length; i++) {
      const cfg = SUBDIAL_CONFIGS[i]
      const slotIndex = i
      const hitbox = createWidget(W.TEXT, {
        x: cfg.cx - cfg.r,
        y: cfg.cy - cfg.r,
        w: cfg.r * 2,
        h: cfg.r * 2,
        color: COLOR_BG,
        text_size: 16,
        text: ' ',
        show_level: LEVEL_NORMAL,
      })
      if (hitbox && typeof hitbox.setEnable === 'function') {
        try {
          hitbox.setEnable(true)
        } catch (e) {}
      }
      if (hitbox && typeof hitbox.addEventListener === 'function') {
        hitbox.addEventListener(clickEvt, () => {
          this.cycleSubdialMetric(slotIndex)
        })
      }
    }

    // 10. Lifecycle delegate & sensor listeners
    this.attachListeners()
    this.updateAll(true)
    this.startTickTimer()
  },

  cycleSubdialMetric(slotIndex) {
    const nextIdx = (this.selectedMetrics[slotIndex] + 1) % METRICS.length
    this.selectedMetrics[slotIndex] = nextIdx
    this.saveSlotMetric(SUBDIAL_CONFIGS[slotIndex].storageKey, nextIdx)
    this.updateSubdial(slotIndex)
  },

  attachListeners() {
    if (W.WIDGET_DELEGATE) {
      createWidget(W.WIDGET_DELEGATE, {
        resume_call: () => {
          this.isPaused = false
          this.updateAll(true)
          this.startTickTimer()
        },
        pause_call: () => {
          this.isPaused = true
          this.stopTickTimer()
        },
      })
    }

    this.onPerMinuteCb = () => {
      this.updateAll(true)
    }
    if (this.timeSensor) {
      if (typeof this.timeSensor.onPerMinute === 'function') {
        this.timeSensor.onPerMinute(this.onPerMinuteCb)
      } else if (typeof this.timeSensor.addEventListener === 'function' && typeof hmSensor !== 'undefined') {
        this.timeSensor.addEventListener(hmSensor.event.MINUTEEND, this.onPerMinuteCb)
      }
    }

    this.onHeartCurrentCb = () => {
      try {
        if (this.heartSensor && typeof this.heartSensor.getCurrent === 'function') {
          const val = this.heartSensor.getCurrent()
          if (val > 0) this.liveHeartRate = val
        }
      } catch (e) {}
      this.refreshActiveSubdials()
    }
    this.onHeartLastCb = () => {
      this.refreshActiveSubdials()
    }
    if (this.heartSensor) {
      if (typeof this.heartSensor.onLastChange === 'function') {
        this.heartSensor.onLastChange(this.onHeartLastCb)
      } else if (typeof this.heartSensor.onCurrentChange === 'function') {
        this.heartSensor.onCurrentChange(this.onHeartCurrentCb)
      } else if (typeof this.heartSensor.addEventListener === 'function' && typeof hmSensor !== 'undefined') {
        this.heartSensor.addEventListener(hmSensor.event.LAST, this.onHeartLastCb)
      }
    }

    this.onStepCb = () => this.updateStepsDisplay()
    if (this.stepSensor) {
      if (typeof this.stepSensor.onChange === 'function') {
        this.stepSensor.onChange(this.onStepCb)
      } else if (typeof this.stepSensor.addEventListener === 'function' && typeof hmSensor !== 'undefined') {
        this.stepSensor.addEventListener(hmSensor.event.CHANGE, this.onStepCb)
      }
    }

    this.onCalorieCb = () => this.refreshActiveSubdials()
    if (this.calorieSensor) {
      if (typeof this.calorieSensor.onChange === 'function') {
        this.calorieSensor.onChange(this.onCalorieCb)
      } else if (typeof this.calorieSensor.addEventListener === 'function' && typeof hmSensor !== 'undefined') {
        this.calorieSensor.addEventListener(hmSensor.event.CHANGE, this.onCalorieCb)
      }
    }

    this.onStressCb = () => this.refreshActiveSubdials()
    if (this.stressSensor) {
      if (typeof this.stressSensor.onChange === 'function') {
        this.stressSensor.onChange(this.onStressCb)
      } else if (typeof this.stressSensor.addEventListener === 'function' && typeof hmSensor !== 'undefined') {
        this.stressSensor.addEventListener(hmSensor.event.CHANGE, this.onStressCb)
      }
    }

    this.onSpo2Cb = () => this.refreshActiveSubdials()
    if (this.spo2Sensor) {
      if (typeof this.spo2Sensor.onChange === 'function') {
        this.spo2Sensor.onChange(this.onSpo2Cb)
      } else if (typeof this.spo2Sensor.addEventListener === 'function' && typeof hmSensor !== 'undefined') {
        this.spo2Sensor.addEventListener(hmSensor.event.CHANGE, this.onSpo2Cb)
      }
    }
  },

  startTickTimer() {
    this.stopTickTimer()
    const tick = () => {
      if (this.isPaused) return
      this.updateTimeHands(false)
      this.secondCounter = (this.secondCounter + 1) % 5
      if (this.secondCounter === 0) {
        this.refreshActiveSubdials()
        this.updateStepsDisplay()
      }
    }
    try {
      if (typeof timer !== 'undefined' && typeof timer.createTimer === 'function') {
        this.tickTimer = { kind: 'zos', id: timer.createTimer(1000, 1000, tick, {}) }
        return
      }
    } catch (e) {}
    try {
      if (typeof setInterval === 'function') {
        this.tickTimer = { kind: 'js', id: setInterval(tick, 1000) }
      }
    } catch (e) {}
  },

  stopTickTimer() {
    if (!this.tickTimer) return
    try {
      if (this.tickTimer.kind === 'zos' && typeof timer !== 'undefined' && typeof timer.stopTimer === 'function') {
        timer.stopTimer(this.tickTimer.id)
      } else if (this.tickTimer.kind === 'js' && typeof clearInterval === 'function') {
        clearInterval(this.tickTimer.id)
      }
    } catch (e) {}
    this.tickTimer = null
  },

  getTimeSnapshot() {
    let hour = 0
    let minute = 0
    let second = 0
    let month = 1
    try {
      if (this.timeSensor) {
        hour = typeof this.timeSensor.getHours === 'function' ? this.timeSensor.getHours() : this.timeSensor.hour || 0
        minute = typeof this.timeSensor.getMinutes === 'function' ? this.timeSensor.getMinutes() : this.timeSensor.minute || 0
        second = typeof this.timeSensor.getSeconds === 'function' ? this.timeSensor.getSeconds() : this.timeSensor.second || 0
        month = typeof this.timeSensor.getMonth === 'function' ? this.timeSensor.getMonth() : this.timeSensor.month || 1
      } else {
        const d = new Date()
        hour = d.getHours()
        minute = d.getMinutes()
        second = d.getSeconds()
        month = d.getMonth() + 1
      }
    } catch (e) {}
    return { hour, minute, second, month }
  },

  updateTimeHands(updateAod) {
    const { hour, minute, second, month } = this.getTimeSnapshot()
    const secDeg = second * 6 - 90
    const minDeg = (minute + second / 60) * 6 - 90
    const hourDeg = ((hour % 12) + minute / 60 + second / 3600) * 30 - 90

    if (this.normalHourHand) updateHandSegments(this.normalHourHand, hourDeg)
    if (this.normalMinuteHand) updateHandSegments(this.normalMinuteHand, minDeg)
    if (this.normalSecondHand) updateHandSegments(this.normalSecondHand, secDeg)

    if (updateAod) {
      const aodMinDeg = minute * 6 - 90
      const aodHourDeg = ((hour % 12) + minute / 60) * 30 - 90
      if (this.aodHourHand) updateHandSegments(this.aodHourHand, aodHourDeg)
      if (this.aodMinuteHand) updateHandSegments(this.aodMinuteHand, aodMinDeg)
      this.updateMonthDial(month)
    }
  },

  updateMonthDial(month) {
    const idx = Math.max(0, Math.min(11, (month || 1) - 1))
    if (idx === this.lastMonthIndex) return
    this.lastMonthIndex = idx

    for (let i = 0; i < this.monthTextWidgets.length; i++) {
      this.monthTextWidgets[i].setProperty(PROP.COLOR, i === idx ? COLOR_LIGHT_GOLD : COLOR_DARK_BRONZE)
    }
    const angleDeg = idx * 30 - 90
    updateHandSegments(this.monthHandSegments, angleDeg, MONTH_CX, MONTH_CY)
  },

  readMetricValue(metricId) {
    try {
      if (metricId === 'heart') {
        let bpm = 0
        if (this.heartSensor) {
          if (typeof this.heartSensor.getLast === 'function') bpm = this.heartSensor.getLast()
          if (!bpm && typeof this.heartSensor.getCurrent === 'function') bpm = this.heartSensor.getCurrent()
          if (!bpm && typeof this.heartSensor.last === 'number') bpm = this.heartSensor.last
          if (!bpm && typeof this.heartSensor.current === 'number') bpm = this.heartSensor.current
        }
        if (!bpm && this.liveHeartRate > 0) bpm = this.liveHeartRate
        return bpm > 0 ? String(Math.round(bpm)) : '--'
      }

      if (metricId === 'stress') {
        let stressVal = 0
        if (this.stressSensor) {
          if (typeof this.stressSensor.getCurrent === 'function') {
            const res = this.stressSensor.getCurrent()
            stressVal = typeof res === 'object' && res !== null ? res.value : res
          } else if (typeof this.stressSensor.current === 'number') {
            stressVal = this.stressSensor.current
          }
        }
        return typeof stressVal === 'number' && stressVal > 0 ? String(Math.round(stressVal)) : '--'
      }

      if (metricId === 'sleep') {
        let totalMins = 0
        if (this.sleepSensor) {
          try {
            if (typeof this.sleepSensor.updateInfo === 'function') this.sleepSensor.updateInfo()
          } catch (e) {}
          if (typeof this.sleepSensor.getInfo === 'function') {
            const info = this.sleepSensor.getInfo()
            if (info && typeof info.totalTime === 'number') totalMins = info.totalTime
          } else if (typeof this.sleepSensor.getTotalTime === 'function') {
            totalMins = this.sleepSensor.getTotalTime()
          }
        }
        if (totalMins > 0) {
          const h = Math.floor(totalMins / 60)
          const m = Math.round(totalMins % 60)
          return h + 'h ' + pad2(m) + 'm'
        }
        return '0h 00m'
      }

      if (metricId === 'fatigue') {
        if (this.fatigueSensor) {
          const fVal =
            typeof this.fatigueSensor.getCurrent === 'function'
              ? this.fatigueSensor.getCurrent()
              : this.fatigueSensor.current
          const num = typeof fVal === 'object' && fVal !== null ? fVal.value : fVal
          if (typeof num === 'number' && num > 0) return String(Math.round(num))
        }
        if (this.bodyBatterySensor) {
          const bVal =
            typeof this.bodyBatterySensor.getCurrent === 'function'
              ? this.bodyBatterySensor.getCurrent()
              : this.bodyBatterySensor.current
          const num = typeof bVal === 'object' && bVal !== null ? bVal.value : bVal
          if (typeof num === 'number' && num > 0) return String(Math.round(num))
        }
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
        if (this.weatherSensor) {
          let data = null
          if (typeof this.weatherSensor.getForecast === 'function') {
            data = this.weatherSensor.getForecast()
          } else if (typeof this.weatherSensor.getForecastWeather === 'function') {
            data = this.weatherSensor.getForecastWeather()
          }
          if (data && data.forecastData && data.forecastData.data && data.forecastData.data.length > 0) {
            const today = data.forecastData.data[0]
            if (typeof today.current === 'number' && today.current > -100 && today.current < 100) {
              return Math.round(today.current) + '°C'
            }
            if (typeof today.temp === 'number' && today.temp > -100 && today.temp < 100) {
              return Math.round(today.temp) + '°C'
            }
            if (
              typeof today.high === 'number' &&
              typeof today.low === 'number' &&
              today.high > -100 &&
              today.high < 100 &&
              today.low > -100 &&
              today.low < 100
            ) {
              return Math.round((today.high + today.low) / 2) + '°C'
            }
            if (typeof today.high === 'number' && today.high > -100 && today.high < 100) {
              return Math.round(today.high) + '°C'
            }
          }
        }
        return '--°C'
      }

      if (metricId === 'calorie') {
        let kcal = 0
        if (this.calorieSensor) {
          kcal =
            typeof this.calorieSensor.getCurrent === 'function'
              ? this.calorieSensor.getCurrent()
              : this.calorieSensor.current || 0
        }
        return kcal >= 0 ? formatNumber(kcal) : '0'
      }

      if (metricId === 'spo2') {
        let spo2 = 0
        if (this.spo2Sensor) {
          if (typeof this.spo2Sensor.getCurrent === 'function') {
            const res = this.spo2Sensor.getCurrent()
            spo2 = typeof res === 'object' && res !== null ? res.value : res
          } else if (typeof this.spo2Sensor.current === 'number') {
            spo2 = this.spo2Sensor.current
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
    widgets.labelW.setProperty(PROP.TEXT, metric.label)
    widgets.valueW.setProperty(PROP.TEXT, valueText)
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
        current =
          typeof this.stepSensor.getCurrent === 'function'
            ? this.stepSensor.getCurrent()
            : this.stepSensor.current || 0
        const t =
          typeof this.stepSensor.getTarget === 'function'
            ? this.stepSensor.getTarget()
            : this.stepSensor.target || 0
        if (t > 0) target = t
      }
    } catch (e) {}

    const safeCurrent = Math.max(0, Math.round(current))
    const ratio = target > 0 ? Math.max(0, Math.min(1, safeCurrent / target)) : 0

    const stepsStr = formatNumber(safeCurrent)
    if (stepsStr !== this.lastStepsText) {
      this.lastStepsText = stepsStr
      this.stepsValueText.setProperty(PROP.TEXT, stepsStr)
    }

    if (Math.abs(ratio - this.lastStepsRatio) >= 0.002 || this.lastStepsRatio < 0) {
      this.lastStepsRatio = ratio
      if (safeCurrent <= 0 || ratio <= 0) {
        this.stepsProgressArc.setProperty(PROP.VISIBLE, false)
      } else {
        const startAngle = Math.min(179, Math.max(0, Math.round(180 * (1 - ratio))))
        this.stepsProgressArc.setProperty(PROP.VISIBLE, true)
        this.stepsProgressArc.setProperty(PROP.MORE, {
          ...STEPS_ARC_BOX,
          start_angle: startAngle,
          end_angle: 180,
          color: COLOR_PRIMARY_GOLD,
        })
      }
    }
  },

  updateAll(updateAod) {
    this.updateTimeHands(updateAod)
    this.refreshActiveSubdials()
    this.updateStepsDisplay()
  },

  onDestroy() {
    this.stopTickTimer()
    try {
      if (this.timeSensor && this.onPerMinuteCb && typeof this.timeSensor.offPerMinute === 'function') {
        this.timeSensor.offPerMinute(this.onPerMinuteCb)
      }
    } catch (e) {}
    try {
      if (this.heartSensor) {
        if (this.onHeartCurrentCb && typeof this.heartSensor.offCurrentChange === 'function') {
          this.heartSensor.offCurrentChange(this.onHeartCurrentCb)
        }
        if (this.onHeartLastCb && typeof this.heartSensor.offLastChange === 'function') {
          this.heartSensor.offLastChange(this.onHeartLastCb)
        }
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
    try {
      if (this.stressSensor && this.onStressCb && typeof this.stressSensor.offChange === 'function') {
        this.stressSensor.offChange(this.onStressCb)
      }
    } catch (e) {}
    try {
      if (this.spo2Sensor && this.onSpo2Cb && typeof this.spo2Sensor.offChange === 'function') {
        this.spo2Sensor.offChange(this.onSpo2Cb)
      }
    } catch (e) {}
  },
})
