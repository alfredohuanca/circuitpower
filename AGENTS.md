# AGENTS.md — Contexto Portable de SimuPlant para Google Antigravity

Este archivo resume el estado completo del proyecto **SimuPlant** para continuar el desarrollo en cualquier computadora con Google Antigravity sin perder contexto.

## 1. Visión y Reglas del Proyecto
- Especificación maestra completa: ver `prompt_simulador_electronico_etapa1.md`.
- **Idioma**: toda la interfaz, comentarios de código y mensajes de error en **español** (con soporte `i18n` preparado para inglés en `src/i18n/index.ts`).
- **Stack**: Vite + React 18 + TypeScript (`strict: true`) + Zustand v5 + Canvas 2D + Web Worker + Vitest. 100 % cliente (sin backend; se despliega como sitio estático).
- **Licencias**: código 100 % propio y original (MIT). NO copiar código de Falstad/CircuitJS1 (GPLv2) ni símbolos/librerías propietarias de Proteus/Labcenter.
- **Diseño clave**: Flujo de trabajo CAD de **Proteus ISIS** + visualización animada y osciloscopios de **Falstad**.

## 2. Estado Actual (Etapa 1 — COMPLETADA Y VERIFICADA)
- `npm run dev` — servidor de desarrollo Vite (`http://localhost:5173`).
- `npm run build` — compilación `tsc && vite build` sin errores (bundle estático + Web Worker independiente).
- `npm run test` — **10 / 10 pruebas de aceptación aprobadas** en `src/tests/acceptance.test.ts`.

### Arquitectura implementada
- `src/core/`: modelo multi-hoja (`types.ts`), geometría y cruces (`geometry.ts`), prefijos SI (`si.ts`), extractor de netlist Union-Find (`netlist.ts`), ERC (`erc.ts`), serialización `.simuplant.json` + IndexedDB + exportador SPICE `.cir` (`serialization.ts`).
- `src/engine/`: solver MNA (`mnaMatrix.ts`), LU con pivoteo parcial y diagnóstico de lazos/singularidad (`linearSolver.ts`), motor transitorio Trapezoidal / Backward Euler + Newton-Raphson + digital (`simulator.ts`), solver KCL de corriente exacta por segmento de cable (`wireFlow.ts`), Web Worker (`worker.ts`, `useSimulationWorker.ts`).
- `src/models/`: modelos no lineales C1 (`semiconductors.ts`: diodo Shockley/Zener, BJT, MOSFET, IGBT).
- `src/library/`: registro extensible con plugins (`registry.ts`), plantillas de pines/parámetros (`templates.ts`), catálogo por datos de **≥ 250 componentes** (`catalogData.ts`) incluyendo marcadores deshabilitados de Etapa 2/3.
- `src/symbols/`: primitivas vectoriales propias intercambiables entre **IEC 60617** (defecto) y **ANSI/IEEE 315** (`drawSymbol.ts`).
- `src/render/`: paleta de colores Falstad voltaje/potencia (`falstadColors.ts`), render Canvas 2D con puntos amarillos integrados por segmento (`canvasRenderer.ts`), osciloscopios con modo XY, Pico/RMS/Frecuencia y CSV (`scopeRenderer.ts`).
- `src/editor/`: estado global Zustand + historial ilimitado Undo/Redo (`store.ts`).
- `src/ui/`: `MenuBar.tsx`, `ModeSelector.tsx`, `LeftDock.tsx` (Overview + DEVICES + botón `P`), `PickDevicesDialog.tsx`, `SchematicCanvas.tsx`, `RightSimPanel.tsx`, `ScopeDock.tsx`, `PropertiesDialog.tsx`.
- `src/examples/`: **26 circuitos de ejemplo** (`examples.ts`), arrancando por defecto en el Medio Puente IGBT 5 kHz.
- `src/importers/`: contrato vacío preparado para Etapa 5 (importación PDF/imagen multipágina).

## 3. Decisiones Técnicas y Correcciones Clave de la Etapa 1
1. **Zustand v5 (`useSyncExternalStore`)**: NUNCA devolver literales nuevos (`?? []` o `{}`) dentro de un selector `useAppStore(...)`. Usar constantes estables a nivel de módulo (ej. `EMPTY_SAMPLES` en `src/ui/ScopeDock.tsx`).
2. **Sentido físico de puntos amarillos de corriente**: `src/engine/wireFlow.ts` resuelve un grafo resistivo unitario por componente conexa usando las inyecciones exactas por pin (`computePinInjections` en `simulator.ts`), asegurando KCL en cada unión y 0 A en ramas muertas (como el stub de `GND`).
3. **Animación sin saltos ni reversas falsas**: en `src/ui/SchematicCanvas.tsx` y `src/render/canvasRenderer.ts`, la fase de cada segmento se **integra incrementalmente** (`phase += dt * speed`) en lugar de multiplicar `tiempoTotal * velocidad`, evitando inversiones visuales cuando la magnitud de corriente oscila (ej. rizado PWM 5 kHz).
4. **ErrorBoundary global**: configurado en `src/main.tsx`.

## 4. Documentos de Referencia en `docs/`
- `docs/implementation_plan.md` — Plan de arquitectura y modelo de datos de la Etapa 1.
- `docs/walkthrough.md` — Resumen de entrega, pruebas, limitaciones conocidas y propuesta de Etapa 2.
- `docs/historial_sesion_etapa1.md` — Registro completo de la conversación y cambios realizados.

## 5. Próximos Pasos (Etapa 2 — Potencia y Accionamientos)
1. Drivers de compuerta IGBT aislados (`IR2110`, `IR2113`, `TLP250`, `HCPL-3120`, `1ED3124`) con bootstrap y tiempo muerto.
2. Pérdidas de conducción/conmutación y modelo térmico Foster/Cauer (`Tj(t)`).
3. Snubbers RC/RCD y parásitos (`Cies/Coes/Cres`, inductancia de bus).
4. Motor de inducción trifásico / PMSM y Variador de Frecuencia (VFD: rectificador + bus DC + inversor + control V/f y FOC).
5. Análisis FFT y THD (%) integrado en el dock de osciloscopios.
