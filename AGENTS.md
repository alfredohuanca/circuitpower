# AGENTS.md — Contexto Portable de CircuitMay para Google Antigravity

Este archivo resume el estado completo del proyecto **CircuitMay** para continuar el desarrollo en cualquier computadora con Google Antigravity sin perder contexto.

## 1. Visión y Reglas del Proyecto
- Especificación maestra completa: ver `prompt_simulador_electronico_etapa1.md`.
- **Idioma**: toda la interfaz, comentarios de código y mensajes de error en **español** (con soporte `i18n` preparado para inglés en `src/i18n/index.ts`).
- **Stack**: Vite + React 18 + TypeScript (`strict: true`) + Zustand v5 + Canvas 2D + Web Worker + Vitest. 100 % cliente (sin backend; se despliega como sitio estático).
- **Licencias**: código 100 % propio y original (MIT). NO copiar código de Falstad/CircuitJS1 (GPLv2) ni símbolos/librerías propietarias de Proteus/Labcenter.
- **Diseño clave**: Flujo de trabajo CAD de **Proteus ISIS** + visualización animada y osciloscopios de **Falstad**.

## 2. Estado Actual (Etapa 1 — COMPLETADA Y VERIFICADA)
- `npm run dev` — servidor de desarrollo Vite (`http://localhost:5173`).
- `npm run build` — compilación `tsc && vite build` sin errores (bundle estático + Web Worker independiente).
- `npm run test` — **34 / 34 pruebas** aprobadas (`src/tests/acceptance.test.ts` + `src/tests/plc.test.ts` + `src/tests/mcu.test.ts`).

### Arquitectura implementada
- `src/core/`: modelo multi-hoja (`types.ts`), layout dinámico de controladores (`controllerLayout.ts`), geometría y cruces/fusión de tramos colineales (`geometry.ts`), prefijos SI (`si.ts`), extractor de netlist Union-Find (`netlist.ts`), ERC (`erc.ts`), serialización `.circuitmay.json` + IndexedDB + exportador SPICE `.cir` (`serialization.ts`).
- `src/engine/`: solver MNA (`mnaMatrix.ts`), LU con pivoteo parcial y diagnóstico de lazos/singularidad (`linearSolver.ts`), motor transitorio Trapezoidal / Backward Euler + Newton-Raphson + digital (`simulator.ts`), solver KCL de corriente exacta por segmento de cable (`wireFlow.ts`), Web Worker (`worker.ts`, `useSimulationWorker.ts`).
- `src/models/`: modelos no lineales C1 (`semiconductors.ts`: diodo Shockley/Zener, BJT, MOSFET, IGBT) y modelos industriales de sensores, interruptores, relés, válvulas, DC-DC y controladores (`industrial.ts`).
- `src/library/`: registro extensible con plugins (`registry.ts`), plantillas de pines/parámetros (`templates.ts`), catálogo por datos de **≥ 280 componentes** (`catalogData.ts`, incluyendo **38 dispositivos industriales** y marcadores deshabilitados de Etapa 2/3) y hojas de datos técnicas integradas (`datasheets.ts`).
- `src/symbols/`: primitivas vectoriales propias intercambiables entre **IEC 60617** (defecto) y **ANSI/IEEE 315** (`drawSymbol.ts`).
- `src/render/`: paleta de colores Falstad voltaje/potencia (`falstadColors.ts`), render Canvas 2D con puntos amarillos integrados por segmento (`canvasRenderer.ts`), osciloscopios con modo XY, Pico/RMS/Frecuencia y CSV (`scopeRenderer.ts`).
- `src/editor/`: estado global Zustand + historial ilimitado Undo/Redo (`store.ts`).
- `src/ui/`: `MenuBar.tsx`, `ModeSelector.tsx`, `LeftDock.tsx` (Overview + DEVICES + botón `P`), `PickDevicesDialog.tsx`, `DatasheetDialog.tsx`, `SchematicCanvas.tsx`, `RightSimPanel.tsx`, `ScopeDock.tsx`, `PropertiesDialog.tsx`.
- `src/examples/`: **36 circuitos de ejemplo** (`examples.ts`), arrancando por defecto en el Medio Puente IGBT 5 kHz e incluyendo banco de diagnóstico industrial (`#30`), 3 estaciones PLC S7-400/S7-1500 (`#31–#33`) y 3 estaciones MCU Arduino UNO / ESP32 / STM32 (`#34–#36`).
- `src/plc/` y `tools/plc-bridge/`: ecosistema PLC modular completo (perfiles S7-400/300/1200/1500/ET200, escalado `0..27648`, editor Ladder KOP + SCL + importador `.scl`/AWL/CSV, puente local WebSocket ↔ `mock_s7` / `s7comm` / `modbus_tcp` / `opcua`).
- `src/mcu/`: ecosistema de **18 microcontroladores y placas de desarrollo** (Arduino UNO/Nano/Mega/Leonardo/Due/Pro Mini, ESP32/S3/C3/ESP8266, STM32 F103/F401/Nucleo-F446, Raspberry Pi Pico RP2040, ATtiny85, ATmega328P, PIC16F877A, 8051) con intérprete Arduino C/C++, física MNA (GPIO 25 Ω, PWM, DAC, ADC 10/12-bit, `INPUT_PULLUP` 30 kΩ) e IDE con Monitor Serie.
- `src/importers/`: contrato vacío preparado para Etapa 5 (importación PDF/imagen multipágina).

## 3. Reglas de Negocio y Usabilidad CAD (Requisitos del Usuario)
1. **Propiedades con scroll y E/S dinámicas en controladores**: el diálogo de propiedades (`PropertiesDialog.tsx`) mantiene fijos encabezado y botones de acción con desplazamiento interno al expandir parámetros avanzados, y los controladores industriales permiten agregar/quitar canales de entrada y salida eligiendo el tipo de señal (`ai_ma`, `ai_v`, `in_pwm`, `in_freq`, `di`, `do`, `pwm_prop`, `vref`, etc.).
2. **Selección por área completa**: la ventana de selección por arrastre en el esquema selecciona y mueve/elimina conjuntamente todo lo incluido o intersectado (componentes, cables, etiquetas de red, textos y formas gráficas).
3. **Ubicación clara de etiquetas de referencia (`refDes`)**: el identificador del componente se dibuja a un costado del cuerpo para evitar que se confunda con nodos o uniones de cables.
4. **Instrumentos Virtuales estilo Proteus y mediciones exactas**: al activar la herramienta de Instrumentos Virtuales, `LeftDock` muestra la lista completa de instrumentos (osciloscopio, analizador lógico, multímetro, voltímetros AC/DC, amperímetros AC/DC, vatímetro, óhmetro, frecuencímetro, generadores y sondas) con cálculo físico exacto (incluido óhmetro).
5. **Catálogo de 38 dispositivos industriales y documentación integrada**: incorpora sensores analógicos 4–20 mA / 0,2–4,8 V / 0–10 V, sensores inductivos PNP, niveles NPN/PNP, presostatos, termostatos, interruptores de contaminación/cabina, electroválvulas ON/OFF y proporcionales, relés IEC/alta potencia, doble diodo y conversor 24V→12V (excluyendo conectores/borneras pasivas), todos con Hoja de Datos / Manual en la app y en `docs/manual_sensores_dispositivos_industriales.md`.
6. **Selector `Pick Devices` estilo Proteus y paridad completa mouse + teclado**: al abrir `Pick Devices` se reinician búsqueda y filtros automáticamente, cuenta con botón `×` de limpieza, limpia consultas sin coincidencia al cambiar de categoría, ofrece rescate de `Limpiar filtros`, responde de inmediato al mouse (clic en filtros en cascada, clic/doble clic en filas y botón `+` rápido sin saltos por `scrollIntoView` ni recortes en ventanas estrechas) y permite recorrer listas con teclado (`↑`/`↓`, `RePág`/`AvPág`, `Inicio`/`Fin`, `Enter`, `Esc`) tanto en `Pick Devices` como en `LeftDock`.
7. **Cruces de cables sin nodo automático y cableado continuo**: cruzar dos cables en `+` nunca genera unión ni nodo automático (aun si uno está dividido en tramos colineales); solo conectan uniones en `T` reales o nodos explícitos colocados con la herramienta de Unión (`J`). El trazado ortogonal es continuo multiclic (`Tab` alterna esquina en `L`) y fusiona extensiones colineales libres sin crear vértices fantasma.
8. **Coherencia entre dispositivo resaltado y vista previa de símbolo**: toda vista previa del símbolo (`Pick Devices`, `LeftDock`, `DatasheetDialog` y fantasma de colocación) debe renderizarse usando los parámetros por defecto reales del dispositivo (`def.params` + `def.fixedParams`) y mostrar sus características reales (rangos de ingeniería, umbrales `NA`/`NC`, salida `NPN`/`PNP`, resistencia/corriente de bobina y `VREF`) para que nunca muestre valores genéricos incoherentes con el elemento seleccionado.
9. **Ecosistema PLC Modular (Perfiles S7 + Apariencia TIA Portal / STEP 7 Clásico + Puente Online)**: los PLCs modulares (`PLC-400`, `PLC-300`, `PLC-1200`, `PLC-1500`, `PLC-ET200`) comparten un único bloque eléctrico en el esquema (`L+/M`, `DI 24V`, `AI 4–20mA / 0–10V` escalado `0..27648` con rotura de hilo `<3,6 mA`, `DO 24V`, `AO`) con tarjetas E/S configurables, IDE estilo estación de ingeniería con selector instantáneo **TIA Portal / STEP 7 Clásico / Oscuro**, Árbol del Proyecto, bastidor visual *HW Config*, editor gráfico **KOP/LAD** con flujo en vivo (**Gafas Observar ON/OFF**: verde sólido `TRUE`, azul discontinuo `FALSE`) y Catálogo de Instrucciones lateral, editor **SCL** (con numeración de líneas e importador `.scl`/AWL/CSV), Ventana de Inspección y puente local Online (`npm run bridge`) para STEP 7 / TIA Portal / PLCSIM / PLC físico.
10. **Ecosistema de Microcontroladores y Placas Dev**: incluye 18 modelos reales (`Arduino UNO/Nano/Mega/Leonardo/Due/Pro Mini`, `ESP32/S3/C3/ESP8266`, `STM32 Blue Pill/Black Pill/Nucleo`, `RP2040 Pico`, `ATtiny85`, `ATmega328P`, `PIC16F877A`, `8051`) con intérprete seguro de sketches Arduino C/C++ (soporte cooperativo de `delay(ms)`, `pinMode`, `digitalRead/Write`, `analogRead`, `analogWrite`, `dacWrite` y `Serial`), IDE con Monitor Serie y física MNA de pines (drivers `25 Ω`, `INPUT_PULLUP` `30 kΩ`, ADC 10/12 bits).
11. **Zoom exclusivo del lienzo del circuito**: el zoom con rueda del mouse, gesto pinch de trackpad o `Ctrl + rueda` / `Ctrl + (+)/(-)` escala únicamente el esquema dentro del `<canvas>` alrededor del cursor mediante listeners nativos `{ passive: false }`, sin hacer zoom sobre toda la página del navegador (manteniendo intacto el scroll normal sin `Ctrl` en paneles/listas y `Ctrl + 0` libre).

## 4. Decisiones Técnicas y Correcciones Clave de la Etapa 1
1. **Zustand v5 (`useSyncExternalStore`)**: NUNCA devolver literales nuevos (`?? []` o `{}`) dentro de un selector `useAppStore(...)`. Usar constantes estables a nivel de módulo (ej. `EMPTY_SAMPLES` en `src/ui/ScopeDock.tsx`).
2. **Sentido físico de puntos amarillos de corriente**: `src/engine/wireFlow.ts` resuelve un grafo resistivo unitario por componente conexa usando las inyecciones exactas por pin (`computePinInjections` en `simulator.ts`), asegurando KCL en cada unión y 0 A en ramas muertas (como el stub de `GND`).
3. **Animación sin saltos ni reversas falsas**: en `src/ui/SchematicCanvas.tsx` y `src/render/canvasRenderer.ts`, la fase de cada segmento se **integra incrementalmente** (`phase += dt * speed`) en lugar de multiplicar `tiempoTotal * velocidad`, evitando inversiones visuales cuando la magnitud de corriente oscila (ej. rizado PWM 5 kHz).
4. **ErrorBoundary global**: configurado en `src/main.tsx`.

## 5. Documentos de Referencia en `docs/`
- `docs/implementation_plan.md` — Plan de arquitectura y modelo de datos de la Etapa 1.
- `docs/walkthrough.md` — Resumen de entrega, pruebas, limitaciones conocidas y propuesta de Etapa 2.
- `docs/historial_sesion_etapa1.md` — Registro completo de la conversación y cambios realizados.
- `docs/manual_sensores_dispositivos_industriales.md` — Manual completo de sensores, actuadores y controladores industriales.
- `docs/guia_plc_siemens_step7_tia_portal.md` — Guía de PLCs modulares (Ladder/SCL/AWL web y puente Online STEP 7 / TIA Portal).
- `docs/guia_microcontroladores_arduino_esp32_stm32.md` — Guía de microcontroladores y placas (Arduino, ESP32, STM32, RP2040, AVR, PIC, 8051).

## 6. Próximos Pasos (Etapa 2 — Potencia y Accionamientos)
1. Drivers de compuerta IGBT aislados (`IR2110`, `IR2113`, `TLP250`, `HCPL-3120`, `1ED3124`) con bootstrap y tiempo muerto.
2. Pérdidas de conducción/conmutación y modelo térmico Foster/Cauer (`Tj(t)`).
3. Snubbers RC/RCD y parásitos (`Cies/Coes/Cres`, inductancia de bus).
4. Motor de inducción trifásico / PMSM y Variador de Frecuencia (VFD: rectificador + bus DC + inversor + control V/f y FOC).
5. Análisis FFT y THD (%) integrado en el dock de osciloscopios.
