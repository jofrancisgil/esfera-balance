# Esfera Balance Gold (Zepp OS 3 / 4 — Amazfit Balance 480×480)

Esfera analógica AMOLED de alto contraste en **negro puro (`#000000`)** y tonos **dorado / ámbar / bronce**, programada 100% con primitivas nativas de Zepp OS (`FILL_RECT`, `CIRCLE`, `ARC`, `TEXT`, `WIDGET_DELEGATE`) sin depender de recursos PNG externos para el renderizado de la esfera.

## Características

- **Estética AMOLED**:
  - Fondo negro puro: `0x000000`
  - Dorado claro (números cardinales, valores y aguja horaria): `#F9E6A8` (`0xF9E6A8`)
  - Dorado principal (acentos activos, progreso de pasos, aguja minutero y mes vigente): `#F2A900` (`0xF2A900`)
  - Ámbar medio (segundero, etiquetas de subesferas, muescas horarias y modo AOD): `#CC6F00` (`0xCC6F00`)
  - Bronce oscuro (pistas inactivas, bordes de subesferas y marcas de minutos): `#4D2A00` (`0x4D2A00`)
- **Esfera Analógica**:
  - Números grandes únicamente en **12, 3, 6 y 9** (`#F9E6A8`) y muescas minimalistas para el resto de horas y minutos.
  - Tres agujas centradas en `(240, 240)` con embellecedor central multicapa.
- **Indicador de Meses**:
  - Dial circular superior central con las iniciales `E F M A M J J A S O N D` y aguja que señala y resalta el mes en curso.
- **Tres Subesferas Interactivas (Toque para cambiar + Memoria persistente)**:
  - Toca cualquiera de los 3 círculos interiores para ciclar entre 7 métricas reales de Zepp OS (guardadas en `LocalStorage` / `SysPro`):
    1. `BPM` — Pulsaciones (`HeartRate`)
    2. `STRESS` — Nivel de estrés (`Stress`)
    3. `SLEEP` — Sueño total (`Sleep`, formato `Xh Ym`)
    4. `FATIGA` — Nivel de fatiga / carga de entrenamiento (`Fatigue` / `BodyBattery` / `Workout`)
    5. `TEMP` — Temperatura en `°C` (`Weather`)
    6. `KCAL` — Calorías consumidas (`Calorie`)
    7. `SPO2` — Oxígeno en sangre en `%` (`BloodOxygen`)
- **Arco Inferior de Pasos**:
  - Arco de las **9** a las **3** pasando por las **6** con pista en `#4D2A00`, progreso en `#F2A900` según el objetivo diario (`Step`) y contador numérico en `#F9E6A8`.
- **Modo Always-On Display (`ONLY_AOD`)**:
  - Fondo negro puro, números `12, 3, 6, 9` y agujas de hora y minuto en tono tenue `#CC6F00` / `#4D2A00`, ocultando segundero y sensores para mínimo consumo.

## Archivo instalable

El paquete compilado listo para instalar se encuentra en la raíz del repositorio:

- [`esfera-balance.zab`](./esfera-balance.zab)

## Compilación desde el código fuente

```bash
npm install
npx zeus build
```