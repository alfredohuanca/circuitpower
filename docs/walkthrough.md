# Entrega Final — SimuPlant (Etapa 1)

## 1. Resumen de lo Implementado

Se construyó **SimuPlant**, un simulador electrónico y de potencia 100 % web (sin backend) en **Vite + React + TypeScript estricto + Zustand + Vitest**, combinando el **flujo de trabajo CAD de Proteus ISIS** con el **motor interactivo y visualización de Falstad**.

### Módulos principales entregados
- **Núcleo CAD (`/src/core`, `/src/i18n`, `/src/importers`)**:
  - Modelo de datos **multi-hoja** ([types.ts](file:///c:/VibeCoding/PowerMaker/src/core/types.ts)) con ganchos arquitectónicos para plugins (`SimuPlantPlugin`), co-simulación por dominios (`CosimDomainAdapter`) e importadores PDF/imagen ([importers/index.ts](file:///c:/VibeCoding/PowerMaker/src/importers/index.ts)).
  - Extractor de netlist por Union-Find ([netlist.ts](file:///c:/VibeCoding/PowerMaker/src/core/netlist.ts)) con detección automática de uniones reales y saltos en cruces sin conexión ([geometry.ts](file:///c:/VibeCoding/PowerMaker/src/core/geometry.ts)).
  - Verificación eléctrica **ERC** ([erc.ts](file:///c:/VibeCoding/PowerMaker/src/core/erc.ts)): falta de tierra, pines desconectados, referencias duplicadas, valores inválidos y lazos de fuentes de voltaje.
  - Persistencia versionada `.simuplant.json`, autoguardado en IndexedDB y exportación a **netlist SPICE (`.cir`)** y PNG ([serialization.ts](file:///c:/VibeCoding/PowerMaker/src/core/serialization.ts)).
  - Parser/formateador de prefijos SI (`p, n, µ, m, k, M, G`) ([si.ts](file:///c:/VibeCoding/PowerMaker/src/core/si.ts)).
- **Biblioteca por Datos y Símbolos Duales (`/src/library`, `/src/symbols`)**:
  - **≥ 250 componentes** definidos puramente por datos ([catalogData.ts](file:///c:/VibeCoding/PowerMaker/src/library/catalogData.ts)) organizados por Categoría → Subcategoría → Fabricante/Familia, incluyendo series E12/E24, pasivos, fuentes AC/DC/PWM/trifásicas/controladas, diodos/Zener/LEDs/puentes, BJT, MOSFET, **IGBT** y módulos medio-puente/trifásico, SCR/TRIAC/DIAC, Op-Amps, 555, reguladores 78xx/79xx, relés, contactores, fusibles, motores DC, compuertas, flip-flops, contador 4 bits, **TTL 74xx**, **CMOS 40xx**, instrumentación virtual y marcadores deshabilitados de Etapa 2/3.
  - Símbolos vectoriales propios intercambiables entre **IEC 60617 (defecto)** y **ANSI/IEEE 315** ([drawSymbol.ts](file:///c:/VibeCoding/PowerMaker/src/symbols/drawSymbol.ts)).
- **Motor de Simulación en Web Worker (`/src/engine`, `/src/models`)**:
  - Solver **MNA** con factorización LU con pivoteo parcial y diagnóstico de singularidad/lazos en español ([linearSolver.ts](file:///c:/VibeCoding/PowerMaker/src/engine/linearSolver.ts), [mnaMatrix.ts](file:///c:/VibeCoding/PowerMaker/src/engine/mnaMatrix.ts)).
  - Integración **Trapezoidal** y **Euler hacia atrás** configurable, **Newton-Raphson** con modelos C1 para diodos/Zener/LED/BJT/MOSFET/IGBT ([semiconductors.ts](file:///c:/VibeCoding/PowerMaker/src/models/semiconductors.ts), [simulator.ts](file:///c:/VibeCoding/PowerMaker/src/engine/simulator.ts)).
  - Ejecución desacoplada en **Web Worker** ([worker.ts](file:///c:/VibeCoding/PowerMaker/src/engine/worker.ts)).
- **Interfaz ISIS + Visualización Falstad (`/src/ui`, `/src/render`, `/src/editor`)**:
  - Layout completo: barra de menús + barra superior ([MenuBar.tsx](file:///c:/VibeCoding/PowerMaker/src/ui/MenuBar.tsx)), Barra de Modos vertical ([ModeSelector.tsx](file:///c:/VibeCoding/PowerMaker/src/ui/ModeSelector.tsx)), **Overview** arrastrable + **DEVICES** con botón `P` y rotación/espejado previo ([LeftDock.tsx](file:///c:/VibeCoding/PowerMaker/src/ui/LeftDock.tsx)), diálogo **Elegir Dispositivos** ([PickDevicesDialog.tsx](file:///c:/VibeCoding/PowerMaker/src/ui/PickDevicesDialog.tsx)), editor Canvas 2D con colores de voltaje/potencia y puntos amarillos animados de corriente ([SchematicCanvas.tsx](file:///c:/VibeCoding/PowerMaker/src/ui/SchematicCanvas.tsx), [canvasRenderer.ts](file:///c:/VibeCoding/PowerMaker/src/render/canvasRenderer.ts)), panel derecho Falstad ([RightSimPanel.tsx](file:///c:/VibeCoding/PowerMaker/src/ui/RightSimPanel.tsx)) y zona inferior de hasta 4 **Osciloscopios** con modo XY, Pico/RMS/Frecuencia, resaltado al pasar el cursor y exportación CSV ([ScopeDock.tsx](file:///c:/VibeCoding/PowerMaker/src/ui/ScopeDock.tsx)).
- **26 Circuitos de Ejemplo** ([examples.ts](file:///c:/VibeCoding/PowerMaker/src/examples/examples.ts)) accesibles desde el menú **Ejemplos (26)**.

---

## 2. Verificación Realizada

### Pruebas automáticas (`npm run test` — Vitest)
Las **10 pruebas de aceptación** pasaron correctamente en **97 ms**:
1. ✅ **RC** (`R=1kΩ`, `C=1µF`, escalón 5 V): `V_C(τ = 1 ms) ≈ 3,16 V` (±1 %).
2. ✅ **RLC serie subamortiguado**: frecuencia de oscilación coincide con `1/(2π√(LC))` (±1 %).
3. ✅ **Rectificador onda completa** 120 Vrms / 60 Hz con puente de diodos y filtro RC: forma de onda y rizado coherentes.
4. ✅ **Divisor de voltaje** con potenciómetro operable en vivo (0.5 → 5 V, 0.2 → 8 V, 0.8 → 2 V).
5. ✅ **MOSFET interruptor** con carga inductiva y diodo de rueda libre (limitación de pico inductivo verificada).
6. ✅ **Medio puente IGBT** (5 kHz, 50 % duty, tiempo muerto) + carga RL: corriente triangular coherente con `L·di/dt`.
7. ✅ **Puente trifásico IGBT** + carga RL trifásica: corrientes de fase equilibradas y suma de neutro ≈ 0.
8. ✅ **Contador digital 4 bits** con reloj y display de 7 segmentos sincronizado.
9. ✅ **Guardar/abrir `.simuplant.json`**: round-trip idéntico.
10. ✅ **Biblioteca ≥ 250 componentes, ≥ 25 ejemplos y ERC operativo**.

### Compilación de producción (`npm run build`)
- `tsc && vite build` finalizó sin errores ni advertencias de TypeScript estricto (`dist/` listo para despliegue estático, incluyendo el bundle independiente del Web Worker).

### Verificación visual en navegador
- El servidor de desarrollo quedó levantado en `http://localhost:5173/`.
- Al intentar conectar Chrome DevTools MCP para capturar las 4 pantallas automáticas, Chrome reportó que la depuración remota no estaba habilitada (`DevToolsActivePort` no encontrado). Una vez habilitada (`chrome://inspect/#remote-debugging`), se puede ejecutar la captura automática o abrir directamente `http://localhost:5173/` para inspeccionar el medio puente IGBT, *Pick Devices*, rotación previa y los 26 ejemplos.

---

## 3. Limitaciones Conocidas (Etapa 1)

1. **Uniones al mover componentes**: al arrastrar un componente, los cables conectados conservan sus vértices originales en lugar de estirarse elásticamente (rubber-banding).
2. **Paso de tiempo fijo**: el solver usa paso fijo configurable (`1 µs` a `5 ms`); no implementa aún control automático de paso adaptativo por error de truncamiento local.
3. **Modelos semiconductores de potencia simplificados**: los IGBT y MOSFET usan modelos comportamentales C1 ideales para tiempo real (sin capacitancias parásitas `Cies/Coes/Cres` dinámicas ni pérdidas térmicas/conmutación detalladas, planificadas para Etapa 2).
4. **Exportación SVG**: se implementó exportación PNG y netlist SPICE `.cir`; la exportación vectorial SVG nativa del esquema queda pendiente como mejora rápida.
5. **UI multi-hoja**: el formato `.simuplant.json` y el store soportan `sheets[]`, pero la barra de pestañas para cambiar entre hojas se expondrá junto con los subcircuitos jerárquicos en etapas posteriores.

---

## 4. Propuesta de Tareas para la Etapa 2 (Potencia y Accionamientos)

1. **Drivers de compuerta aislados**: implementar modelos eléctricos funcionales para `IR2110`, `IR2113`, `TLP250`, `HCPL-3120` y `1ED3124` (incluyendo bootstrap, UVLO y tiempo muerto por hardware).
2. **Pérdidas y modelo térmico de semiconductores**: cálculo de pérdidas por conducción (`P_cond`) y conmutación (`E_on`, `E_off`, `E_rr`), red térmica Foster/Cauer (`Rth_jc`, `Rth_ca`) y gráfica de temperatura de unión `Tj(t)`.
3. **Snubbers y parásitos**: capacitancias parásitas `Cge/Cgc/Cce` e inductancias parásitas de bus DC para analizar sobrepicos y redes snubber RC/RCD.
4. **Máquinas eléctricas AC y Variadores de Frecuencia (VFD)**: modelo dinámico d-q para motor de inducción trifásico y PMSM, etapas Rectificador + Bus DC + Inversor + Control V/f y vectorial FOC.
5. **Análisis FFT y THD en Osciloscopios**: añadir pestaña de espectro armónico (FFT) y cálculo de distorsión armónica total (THD %) directamente en el dock de osciloscopios.
