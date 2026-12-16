# CircuitMay — Simulador Electrónico y de Potencia Web (Etapa 1)

**CircuitMay** es una aplicación web 100 % cliente (sin backend, desplegable como sitio estático) para el diseño de esquemas y simulación interactiva de electrónica analógica, digital y de potencia.

Combina el **flujo de trabajo CAD de Proteus ISIS** (Barra de Modos, ventana *Overview*, Selector de Objetos `DEVICES`, diálogo *Elegir Dispositivos* con `P`, rotación/espejado previo a la colocación, cables ortogonales, propiedades por doble clic y cajetín normalizado) con la **visualización interactiva en tiempo real de Falstad** (cables coloreados por voltaje verde/gris/rojo, puntos amarillos animados de corriente, modo de potencia y osciloscopios apilables).

---

## Inicio Rápido

```bash
npm install
npm run dev      # Servidor de desarrollo Vite (http://localhost:5173)
npm run test     # Ejecuta las 10 pruebas de aceptación con Vitest
npm run build    # Compilación TypeScript estricta + bundle estático en /dist
```

---

## Arquitectura del Proyecto

```text
src/
├── core/         # Modelo multi-hoja, geometría, prefijos SI, extractor Netlist, ERC, serialización JSON/IndexedDB/SPICE
├── engine/       # Solver MNA, LU con pivoteo parcial, integración Trapezoidal/Euler, Newton-Raphson, Web Worker
├── models/       # Modelos no lineales C1 (Diodo Shockley/Zener, BJT, MOSFET, IGBT)
├── library/      # Registro extensible de plugins + catálogo por datos (>= 250 componentes)
├── symbols/      # Primitivas vectoriales duales: IEC 60617 (por defecto) y ANSI/IEEE 315
├── editor/       # Estado global Zustand + historial ilimitado Undo/Redo
├── render/       # Renderizado Canvas 2D (esquema + colores Falstad + puntos de corriente + osciloscopios)
├── ui/           # Menú superior, Barra de Modos, Overview, DEVICES, Pick Devices, Propiedades, Panel Falstad, Scopes
├── examples/     # 26 circuitos de ejemplo listos para simular
├── importers/    # Contrato preparado para importación PDF/imagen multipágina (Etapa 5)
├── i18n/         # Diccionarios español (defecto) e inglés (preparado)
└── tests/        # Suite Vitest con las 10 pruebas de aceptación
```

### Ganchos preparados para Etapas 2–6
- **Plugins de componentes y modelos**: `registerPlugin(plugin)` en `src/library/registry.ts`.
- **Proyecto multi-hoja**: `Project.sheets: Sheet[]` en `src/core/types.ts`.
- **Co-simulación por dominios**: `CosimDomainAdapter` y `CircuitSimulator.registerCosimAdapter(...)` en `src/engine/simulator.ts`.
- **Importación PDF/imagen**: contrato `SchematicImporter` en `src/importers/index.ts`.

---

## Cómo agregar un componente nuevo (por datos)

No es necesario escribir código de interfaz ni lógica de simulación para agregar variantes comerciales (resistencias, diodos, MOSFET, IGBT, integrados TTL/CMOS, etc.). Basta añadir un objeto `ComponentDefinition` en `src/library/catalogData.ts` o registrarlo mediante un plugin:

```ts
import { registerPlugin } from './src/library/registry';
import { PINS_3_TRANSISTOR, PARAMS_IGBT } from './src/library/templates';

registerPlugin({
  id: 'mi-plugin-potencia',
  name: 'IGBTs Industriales',
  version: '1.0.0',
  components: [
    {
      id: 'igbt_ff300r12',
      name: 'FF300R12KE4',
      category: 'Semiconductores',
      subcategory: 'IGBT de Potencia',
      manufacturer: 'Infineon',
      library: 'POWER_IGBT',
      description: 'IGBT de potencia 1200 V / 300 A',
      aliases: ['igbt', '300a', 'infineon'],
      refPrefix: 'Q',
      iec81346Prefix: 'V',
      symbolId: 'igbt',
      packageName: 'EconoDUAL-3',
      pins: PINS_3_TRANSISTOR,
      params: PARAMS_IGBT(5.8, 1.75, 0.008),
      modelType: 'igbt',
    },
  ],
});
```

---

## Cómo agregar un modelo matemático nuevo

1. Añade el identificador al tipo unión `ModelType` en `src/core/types.ts`.
2. (Opcional) Implementa la función de evaluación no lineal `CompanionStamp` en `src/models/`.
3. En `src/engine/simulator.ts`:
   - Si el dispositivo introduce una ecuación de voltaje forzado, resérvale un índice `vIdx` en `loadCircuit()`.
   - Estampa sus conductancias/corrientes/fuentes en `stampElement()`.
   - Si tiene memoria temporal (estado reactivo, digital o mecánico), actualízala en `commitStates()`.
   - Reporta su medición de voltaje/corriente en `measureElement()`.
4. Si requiere un símbolo gráfico nuevo, añade un `case` en `src/symbols/drawSymbol.ts` soportando `IEC` y `ANSI`.

---

## Pruebas de Aceptación (Vitest)

Ejecuta `npm run test` para verificar automáticamente:
1. Circuito RC (`R=1kΩ`, `C=1µF`, escalón 5 V) → `V_C(1 ms) ≈ 3,16 V (±1 %)`.
2. RLC serie subamortiguado → frecuencia de oscilación coincide con `1/(2π√(LC))` (±1 %).
3. Rectificador de onda completa 120 Vrms / 60 Hz con filtro RC.
4. Divisor de voltaje con potenciómetro operable en vivo.
5. MOSFET como interruptor con carga inductiva y diodo de rueda libre.
6. Medio puente IGBT a 5 kHz (50 % duty, tiempo muerto) + carga RL con corriente triangular.
7. Puente trifásico IGBT con carga RL trifásica y corrientes equilibradas.
8. Circuito digital: contador 4 bits + reloj + display de 7 segmentos.
9. Guardar/abrir `.circuitmay.json` (round-trip idéntico).
10. Catálogo ≥ 250 componentes, ≥ 25 circuitos de ejemplo y detección ERC.

---

## Licencia

Código 100 % original y propio (MIT). No contiene código de Falstad/CircuitJS1 (GPLv2) ni símbolos o librerías propietarias de Proteus/Labcenter.
