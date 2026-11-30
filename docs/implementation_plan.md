# Plan de Implementación — SimuPlant (Etapa 1)

## 1. Visión y Arquitectura General

**SimuPlant** es un simulador electrónico y de potencia 100 % web (sin backend) que combina:
- **Flujo de trabajo y ergonomía de Proteus ISIS**: Barra de modos vertical, ventana *Overview*, Selector de Objetos (`DEVICES`), diálogo *Elegir Dispositivos* (`P`), rotación/espejado previo a la colocación, cables ortogonales con auto-router, propiedades por doble clic y cajetín normalizado.
- **Visualización interactiva y motor en tiempo real de Falstad**: Coloreado continuo por voltaje (verde +, rojo −, gris 0 V), puntos amarillos animados de corriente proporcionales a la intensidad, modo de potencia (rojo consume / verde entrega), osciloscopios apilables en la zona inferior y componentes operables en vivo (interruptores, pulsadores, potenciómetros).

### Arquitectura de Capas y Ganchos para Etapas 2–6

```mermaid
flowchart TB
    UI["Capa UI (React + Zustand)\nISIS Layout + Pick Devices + Scopes + ERC"]
    Editor["Editor Canvas 2D\nRejilla, Hit-Testing, Wire Router, Interacción Viva"]
    Render["Render Falstad\nColores Voltaje/Potencia, Puntos Corriente, Valores Flotantes"]
    Core["Núcleo (/core)\nProyecto Multi-Hoja, Netlist, Undo/Redo, Serialización, ERC, i18n"]
    Lib["Biblioteca (/library & /symbols)\n>=250 Componentes por Datos + Registro de Plugins + IEC/ANSI"]
    Worker["Web Worker (/engine)\nMNA + LU Pivoteo + Newton-Raphson + Trapezoidal/BE + Digital"]
    Hooks["Ganchos Etapas 2–6\nCosimEngine Interface, PluginRegistry, /importers"]

    UI --> Core
    UI --> Editor
    Editor --> Render
    Editor --> Core
    Core --> Lib
    Core --> Worker
    Worker --> Hooks
    Lib --> Hooks
```

## 2. Estructura de Carpetas

```text
/
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
├── vitest.config.ts
├── README.md
└── src/
    ├── main.tsx
    ├── App.tsx
    ├── index.css
    ├── i18n/              # Diccionarios es (defecto) y en (preparado)
    ├── core/              # Modelo de datos multi-hoja, tipos, SI parser, netlist, ERC, Undo/Redo, serialización, IndexedDB, SPICE/SVG/PNG export
    ├── engine/            # Solver MNA, matriz LU con pivoteo, integración (Trapezoidal/BE), Newton-Raphson, detección de errores, co-simulación digital, Web Worker
    ├── models/            # Modelos matemáticos de dispositivos (R, C, L, fuentes, diodos, BJT, MOSFET, IGBT, SCR/TRIAC, op-amp, transformador, relé, motor DC, lógicos)
    ├── library/           # Registro extensible de plugins + catálogo de >=250 componentes definidos por datos + favoritos/recientes
    ├── symbols/           # Primitivas vectoriales IEC 60617 (defecto) y ANSI/IEEE 315
    ├── editor/            # Estado Zustand, herramientas de edición, auto-router ortogonal, hit-testing espacial, atajos de teclado
    ├── render/            # Renderizado Canvas 2D del esquema, colores de voltaje/potencia Falstad, animación de puntos de corriente, motor de scopes
    ├── ui/                # Barra de menús, barra superior, Barra de Modos, Overview, DEVICES, Pick Devices, Propiedades, Panel Falstad, Scopes, ERC
    ├── examples/          # >=25 circuitos de ejemplo categorizados (incluye todos los circuitos de aceptación)
    ├── importers/         # Contrato vacío preparado para Etapa 5 (importación PDF/imagen multipágina)
    └── tests/             # Suite Vitest con las 10 pruebas de aceptación + pruebas unitarias del solver y ERC
```

## 3. Modelo de Datos Principal (`/core/types.ts`)

- **`Project`**: `{ version, metadata, settings (standard: 'IEC' | 'ANSI', theme: 'dark' | 'light', designationFormat: 'classic' | 'IEC81346', sheetSize: 'A4' | 'A3' | 'A2', showTitleBlock, gridSize), devicesPalette: string[], sheets: Sheet[], activeSheetId: string, scopes: ScopeConfig[] }`
- **`Sheet`**: `{ id, name, number, totalSheets, components: ComponentInstance[], wires: Wire[], junctions: Point[], netLabels: NetLabel[], texts: TextAnnotation[], shapes: GraphicShape[] }`
- **`ComponentInstance`**: `{ id, definitionId, refDes, x, y, rotation (0|90|180|270), mirrorX, mirrorY, params: Record<string, number | string | boolean>, state?: Record<string, number | boolean> }`
- **`Wire`**: `{ id, points: Point[], netName?: string, isBus?: boolean }`
- **`ComponentDefinition` (por datos)**: `{ id, name, category, subcategory, manufacturer, library, description, aliases, refPrefix, iec81346Prefix, symbolId, pins: PinDef[], params: ParamDef[], modelType, stage?: number, disabledReason?: string }`
- **`SimulationFrame`**: `{ time, dt, running, nodeVoltages: Record<number, number>, branchCurrents: Record<string, number>, componentPowers: Record<string, number>, pinVoltages: Record<string, number[]>, digitalStates: Record<string, number>, motorSpeeds?: Record<string, number>, errors: SimError[] }`

## 4. Plan de Tareas — Etapa 1

1. **Inicialización del proyecto**: Configurar Vite + React + TypeScript estricto + Zustand + Lucide icons + Vitest.
2. **Núcleo (`/core`, `/i18n`, `/importers`)**: Tipos, formato multi-hoja, parser/formateador de prefijos SI (`p, n, µ, m, k, M, G`), extracción de netlist (conexión por pin, uniones, etiquetas de red), ERC básico, sistema de comandos Undo/Redo, serialización `.simuplant.json`, autoguardado IndexedDB, exportación SPICE y SVG/PNG, y contratos de `importers/`.
3. **Símbolos (`/symbols`)**: Motor de primitivas vectoriales con doble norma **IEC 60617** y **ANSI/IEEE 315** para pasivos, semiconductores, fuentes, interruptores, electromecánicos, analógicos, digitales e instrumentos.
4. **Biblioteca (`/library`)**: Registro extensible por plugins y generación por datos de **≥250 componentes** reales en todas las categorías solicitadas + marcadores deshabilitados de Etapa 2/3.
5. **Motor de simulación (`/engine`, `/models`)**: Solver MNA con LU con pivoteo parcial y detección de singularidad/lazos de voltaje/nodos flotantes, integración Trapezoidal y Backward Euler, Newton-Raphson con limitación de voltaje, modelos completos (R, C, L, fuentes AC/DC/PWM/trifásica/controladas, diodos/Zener/LED, BJT, MOSFET, IGBT, SCR/TRIAC, Op-Amp, 555, regulador, transformador acoplado, relé/contactor, motor DC, compuertas/flip-flops/contador/7-seg), más Web Worker.
6. **Renderizado Falstad (`/render`)**: Colores continuos por voltaje y modo potencia, animación de puntos amarillos de corriente sobre cables y ramas, saltos en cruces sin conexión, valores flotantes V/I/P, y motor de dibujo de osciloscopios (verde V / amarillo I, XY, peak/RMS/frecuencia, CSV).
7. **Editor y UI estilo ISIS + Falstad (`/editor`, `/ui`)**: Layout acoplable/redimensionable, barra de menús, barra superior, Barra de Modos, Overview arrastrable, Selector DEVICES con botón `P`, diálogo *Elegir Dispositivos*, auto-router de cables ortogonales, propiedades por doble clic, menú contextual, panel Falstad derecho, osciloscopios inferiores, panel ERC y atajos de teclado.
8. **Ejemplos (`/examples`)**: Crear ≥25 circuitos de ejemplo funcionales y navegables desde el menú *Ejemplos*, incluyendo todos los circuitos de las pruebas de aceptación.
9. **Pruebas automáticas (`/tests`)**: Implementar y ejecutar con Vitest las 10 pruebas de aceptación (RC, RLC, rectificador puente, potenciómetro, MOSFET+inductiva, medio puente IGBT 5 kHz, puente trifásico IGBT, contador digital 4 bits + 7-seg, round-trip JSON, y validación de catálogo ≥250 y ≥25 ejemplos).
10. **Verificación en navegador y documentación**: Compilar (`npm run build`), verificar en navegador real con capturas (Pick Devices, colocación con rotación, colores Falstad + scopes, medio puente IGBT), escribir `README.md` en español y entregar resumen final con limitaciones conocidas y propuesta de Etapa 2.
