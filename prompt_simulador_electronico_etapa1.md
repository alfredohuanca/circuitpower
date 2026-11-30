# PROMPT MAESTRO PARA ANTIGRAVITY — SIMULADOR ELECTRÓNICO Y DE POTENCIA WEB ("SimuPlant")

## 0. ROL Y FORMA DE TRABAJO

Actúa como un equipo senior: arquitecto de software, especialista en simulación de circuitos (SPICE/MNA), ingeniero electrónico de potencia/control y diseñador UX de herramientas CAD.

Reglas de trabajo:
1. ANTES de escribir código, genera un **Plan de implementación** (artefacto) con arquitectura, estructura de carpetas, modelo de datos y lista de tareas de la Etapa 1. Espera mi visto bueno solo si hay dudas bloqueantes; si no, continúa.
2. Construye SOLO la **Etapa 1** (sección 4), pero con una arquitectura que permita las etapas 2–6 sin reescribir (sección 5).
3. Escribe pruebas automáticas del motor (sección 4.9) y ejecútalas. No des por terminada una tarea sin demostrar que corre en el navegador.
4. Todo el texto de la interfaz en **español** (con i18n preparado para inglés).
5. Código limpio, TypeScript estricto, comentado en español, sin dependencias de servidores: debe funcionar 100 % en el navegador (se despliega como sitio estático).
6. Licencias: NO copies código de CircuitJS1/Falstad (GPLv2) ni librerías o símbolos de Proteus/Labcenter. Implementa todo de forma propia y original. Puedes usar librerías MIT/Apache/BSD.

---

## 1. OBJETIVO GENERAL (VISIÓN FINAL)

Una aplicación web muy potente y completa para diseñar y simular sistemas de control y potencia: etapas de potencia con IGBT/MOSFET y sus drivers, variadores de frecuencia, PLC, microcontroladores, motores, redes industriales. Debe respetar normas de esquemas (IEC 60617, ANSI/IEEE 315, IEC 81346/61346 para designaciones, IEC 61131-3 para PLC). Más adelante debe cargar esquemas en PDF/imagen (varias páginas, planta completa), interpretarlos y simularlos.

Esta primera entrega fija la base: **editor de esquemas estilo ISIS de Proteus + visualización y motor interactivo estilo Falstad**.

---

## 2. LO QUE SE ANALIZÓ DE LOS PROGRAMAS DE REFERENCIA (usar como especificación)

### 2.1 Proteus ISIS — de aquí tomamos el FLUJO DE TRABAJO y la ORGANIZACIÓN
- Pantalla: barra de menús, barras de herramientas acoplables, **ventana de edición** (con rejilla/puntos y coordenadas del cursor en la barra de estado), **Ventana de Vista General (Overview)** arriba a la izquierda, y debajo el **Selector de Objetos** (lista "DEVICES" = la "caja de piezas" del proyecto).
- **Barra de modos (Mode Selector)** vertical a la izquierda: Selección, **Componente**, Unión (junction), Etiqueta de cable, Texto, Buses, Subcircuito, Terminales (Default, Input, Output, Bidir, Power, Ground, Bus), Pines de dispositivo, Gráficos de simulación, Registrador de cinta, Generadores, Sonda de voltaje, Sonda de corriente, Instrumentos virtuales, y herramientas 2D (línea, caja, círculo, arco, texto, símbolo).
- **Flujo para agregar componentes (EXACTAMENTE así):**
  1. Activar modo Componente.
  2. Pulsar el botón **P** (o tecla `P`, o menú Biblioteca → Elegir dispositivo) encima del Selector de Objetos → se abre el diálogo **"Pick Devices / Elegir Dispositivos"**.
  3. El diálogo tiene: campo **Palabras clave** con búsqueda instantánea, columnas **Categoría** / **Subcategoría** / **Fabricante** (filtros), lista de **Resultados** (Dispositivo, Biblioteca, Descripción), y a la derecha **vista previa del símbolo** y del encapsulado.
  4. **Doble clic** en un resultado → se añade a la lista DEVICES del proyecto (aún no se coloca).
  5. Se cierra el diálogo, se hace clic en un ítem de DEVICES (se resalta y su **vista previa aparece en Overview con la orientación actual**), se puede **rotar/espejar antes de colocar** (botones de rotación/espejo, teclas `+`/`-` o Ctrl+R… y X/Y para espejo), y se hace **clic en la hoja para colocar**; se pueden colocar copias repetidas (el reloj R1, R2, R3 se auto-incrementa).
- Interacción: clic izquierdo selecciona/arrastra, clic derecho sobre objeto = menú contextual (Arrastrar, Editar propiedades, Eliminar, Rotar, Espejar, Ir a hoja hija…), **doble clic = Editar propiedades** (referencia, valor, modelo, parámetros). Auto-router de cables (Wire Auto-Router), unión automática y puntos de unión, bloque copiar/mover/borrar/rotar, deshacer/rehacer ilimitado, zoom con rueda, pan con botón central, Zoom a todo / a área.
- Biblioteca: miles de partes organizadas por categorías (Analog ICs, Capacitors, CMOS 4000, Diodes, Electromechanical, Inductors, Memory ICs, Microprocessor ICs, Miscellaneous, Optoelectronics, Resistors, Simulator Primitives, Switches & Relays, Transistors, TTL 74 series, etc.), con modelos de simulación listos.
- Simulación mixta analógico+digital con instrumentos virtuales (osciloscopio, generador, voltímetro, amperímetro, analizador lógico) y gráficos de simulación.

### 2.2 Falstad / CircuitJS1 — de aquí tomamos la VISUALIZACIÓN y la SENSACIÓN INTERACTIVA
- Simulación **en tiempo real y animada** mientras se edita; el circuito se resuelve por **pasos de tiempo cortos** con modelos de componentes (companion models) y solución matricial (MNA + Newton-Raphson para no linealidad).
- **Código de colores (OBLIGATORIO, copiar el comportamiento):**
  - Cables y componentes se **colorean según su voltaje**: **verde = voltaje positivo**, **rojo = voltaje negativo**, **gris = 0 V/tierra**; la intensidad del color escala con la magnitud (degradado continuo).
  - **Puntos amarillos en movimiento = corriente** (sentido y velocidad proporcionales a la corriente; con control "Velocidad de corriente").
  - Modo de potencia: en componentes, **rojo = consume potencia, verde = entrega potencia**.
- **Osciloscopios incrustados** abajo (hasta 3+ vistas, apilables): **voltaje en verde, corriente en amarillo**; fondo oscuro con cuadrícula tenue, valor pico mostrado; al pasar el mouse sobre el scope se **resalta el componente** que grafica; clic derecho en el scope = menú (quitar, escala, qué valores ver, XY, FFT, etc.). Clic derecho en componente → "Ver en Scope".
- Controles en panel lateral derecho: **Velocidad de simulación**, **Velocidad de corriente**, **Lectura de potencia**, botón **Reiniciar**, ejecutar/detener, paso único.
- Interruptores se accionan con clic **en vivo**; sliders/ajustes en vivo de valores (R, C, frecuencia).
- Mensajes de error claros: "Lazo de fuentes de voltaje sin resistencia", "Matriz singular", "Convergencia fallida"; los nodos sin conectar se resaltan con **círculo rojo**.
- Fondo oscuro (negro) por defecto, con opción de tema claro. Menú de circuitos de ejemplo.

### 2.3 CircuitMaker / Multisim (referencia secundaria)
- Biblioteca grande, instrumentos virtuales (osciloscopio, generador de funciones, multímetro, analizador lógico), análisis (transitorio, AC, DC sweep, Monte Carlo, paramétrico), anotación de esquema, exportación de netlist SPICE. Se usará como guía para las etapas posteriores (análisis AC, Bode, etc.).

### 2.4 DECISIÓN DE DISEÑO CLAVE
**Interfaz y flujo de ISIS + render de señales y apariencia de simulación de Falstad.**
Es decir: el esquema se edita como en ISIS (modo Componente, botón P, DEVICES, rotar antes de colocar, doble clic para propiedades), pero al correr la simulación, cables y componentes se animan y colorean al estilo Falstad y los scopes son los de Falstad.

---

## 3. STACK TECNOLÓGICO

- **Vite + React + TypeScript (strict)**, estado con **Zustand** (o similar) + historial de deshacer/rehacer por comandos.
- **Render del esquema: Canvas 2D** (alto rendimiento, miles de elementos) con capa de interacción separada; hit-testing propio con índice espacial (rejilla o R-tree). Preparado para hojas grandes.
- **Motor de simulación en un Web Worker** (no bloquear la UI), comunicación por mensajes tipados/transferibles.
- Solver: **Análisis Nodal Modificado (MNA)**, integración **trapezoidal / Euler hacia atrás** configurable, **Newton-Raphson** con limitación de paso (voltage limiting en diodos/BJT/IGBT), **LU dispersa** (implementación propia con reordenamiento) y detección de singularidad con mensajes en español. Paso de tiempo fijo con submuestreo y paso adaptativo ante eventos de conmutación.
- Cálculo digital: simulador de eventos para compuertas/flip-flops acoplado al analógico por puentes (umbrales).
- Persistencia: JSON versionado (`.simuplant.json`), autoguardado en IndexedDB, exportar/importar archivo, exportar PNG/SVG del esquema, **exportar netlist SPICE** (básico).
- Pruebas: Vitest para el motor y los modelos.

Estructura sugerida:
```
/src
  /core        (modelo de datos del esquema, nets, undo/redo, serialización)
  /engine      (MNA, solver, integración, worker)
  /models      (resistor, capacitor, inductor, fuentes, diodo, BJT, MOSFET, IGBT, op-amp, transformador, switch, lógicos…)
  /library     (definiciones de componentes en JSON/TS + índice de categorías)
  /symbols     (símbolos IEC y ANSI como primitivas vectoriales)
  /editor      (canvas, herramientas, wire router, selección, mapa de teclas)
  /ui          (Pick Devices, Selector de Objetos, Overview, barras, panel de propiedades, scopes)
  /render      (render Falstad: colores por voltaje, puntos de corriente, scopes)
  /examples    (circuitos de demostración)
  /tests
```

---

## 4. ETAPA 1 — ALCANCE EXACTO

### 4.1 Disposición de la pantalla (ISIS)
- Barra de menús: Archivo, Editar, Ver, Herramientas, Diseño, Biblioteca, Simulación, Ejemplos, Ayuda.
- Barra de herramientas superior (nuevo, abrir, guardar, deshacer, rehacer, cortar, copiar, pegar, rotar, espejar, zoom, rejilla, exportar).
- **Izquierda:** Barra de Modos (iconos verticales) + **Ventana Overview** (miniatura con rectángulo de vista arrastrable) + **Selector de Objetos / DEVICES** con botón **P** y botones de rotar/espejar.
- **Centro:** hoja de edición con rejilla de puntos (conmutable), coordenadas en barra de estado, hoja con marco y cajetín opcional.
- **Derecha:** panel de simulación estilo Falstad (Ejecutar/Detener, Reiniciar, Velocidad de simulación, Velocidad de corriente, Lectura de potencia, selector de modo de color: Voltaje / Potencia).
- **Abajo:** zona de **osciloscopios** estilo Falstad (varias vistas apilables, redimensionables).
- Todo acoplable/redimensionable, con tema oscuro por defecto (fondo negro tipo Falstad) y tema claro opcional.

### 4.2 Diálogo "Elegir Dispositivos" (idéntico en concepto a ISIS)
- Se abre con botón **P**, tecla `P` o menú Biblioteca.
- Búsqueda por palabras clave instantánea (nombre, descripción, alias; tolerante a tildes y mayúsculas).
- Filtros en cascada: **Categoría → Subcategoría → Fabricante/Familia**.
- Lista de resultados con columnas Dispositivo / Biblioteca / Descripción.
- Vista previa del símbolo (con el estándar activo) y de sus parámetros por defecto.
- **Doble clic** o Enter agrega a DEVICES; permite seleccionar varios seguidos sin cerrar.
- Los dispositivos de DEVICES se pueden quitar (clic derecho → Eliminar de la lista) y se guardan con el proyecto.
- Colocación: seleccionar ítem en DEVICES → vista previa que sigue al cursor con la orientación actual → rotar (`R`/botones/rueda con tecla) y espejar (`X`/`Y`) antes de colocar → clic para colocar, múltiples colocaciones consecutivas → `Esc` termina. **Auto-numeración de referencias** (R1, R2, C1, Q1, U1…).

### 4.3 Biblioteca de componentes (muy grande y extensible)
Definir cada componente por **datos** (no código suelto): `id`, categoría, subcategoría, descripción, alias, símbolos (IEC y ANSI), pines (nombre, posición, tipo eléctrico), parámetros editables con unidades y valores por defecto, modelo de simulación asociado, y opcional encapsulado.

Generar al menos **250 componentes** en la Etapa 1 organizados así:
- **Pasivos:** resistencias (fija, variable/potenciómetro, NTC/PTC, LDR, varistor MOV, shunt), capacitores (cerámico, electrolítico polarizado, variable), inductores, ferrita, transformador ideal y con acoplamiento (con inductancia de dispersión/magnetización), autotransformador.
- **Fuentes y generadores:** fuente DC, batería, fuente AC (senoidal, cuadrada, triangular, diente de sierra, pulso, ruido), trifásica (3 fuentes desfasadas 120° con neutro), fuente de corriente, **fuentes controladas** (VCVS, VCCS, CCVS, CCCS), generador de funciones, generador PWM, reloj digital.
- **Semiconductores:** diodo (ideal, silicio, Schottky, Zener, LED de colores, varicap, fotodiodo), puente rectificador, **BJT NPN/PNP**, **MOSFET N/P**, JFET, **IGBT** (modelo con curva de saturación, Vge(th), Cies/Cres básicos, tiempos de conmutación configurables), **SCR/tiristor, TRIAC, DIAC**, diodo de potencia, optoacoplador, **módulo medio-puente y puente en H/trifásico de IGBT** (como componente compuesto con diodos de recuperación).
- **Analógicos:** amplificador operacional (ideal y con ganancia/ancho de banda/saturación finitos), comparador, 555 (modelo comportamental), regulador lineal tipo 78xx/79xx/LM317 (comportamental), referencia de voltaje, sample&hold, multiplicador, integrador/diferenciador.
- **Interruptores y electromecánicos:** interruptor SPST/SPDT/DPDT, pulsador NA/NC, relé (bobina + contactos), contactor (bobina + 3 contactos de potencia + auxiliares), fusible, interruptor termomagnético, motor DC, motor paso a paso (modelo simple), lámpara, zumbador, solenoide.
- **Digital:** compuertas AND/OR/NOT/NAND/NOR/XOR/XNOR/Buffer/Schmitt, flip-flops D/JK/T/SR, latch, contadores, registros de desplazamiento, decodificadores, multiplexores, **familias TTL 74xx y CMOS 40xx** (las más usadas como bloques comportamentales), display de 7 segmentos, LED, interruptor lógico, sonda lógica.
- **Instrumentación y sondas (modo virtual):** voltímetro, amperímetro, osciloscopio de 4 canales, analizador lógico, sonda de voltaje, sonda de corriente, vatímetro, punto de prueba.
- **Terminales y utilería:** tierra, tierra de chasis, VCC/VDD/VEE, terminal de entrada/salida, etiqueta de red (net label), texto, cuadros y líneas decorativas.
- **Marcadores de futuras etapas (visibles pero deshabilitados con aviso "Etapa 2/3"):** microcontroladores (8051, AVR/Arduino, PIC, STM32, ESP32), PLC y módulos de E/S, variadores de frecuencia, drivers de compuerta IGBT (IR2110, TLP250, etc.), sensores industriales.

Incluir buscador, favoritos y "usados recientemente".

### 4.4 Símbolos y normas
- Dos juegos de símbolos intercambiables en Configuración: **IEC 60617 (por defecto)** y **ANSI/IEEE 315**. Implementar ambos al menos para resistencia, capacitor, inductor, diodos, transistores, fuentes, interruptores, relé, fusible, motor, transformador, tierra.
- **Designaciones de referencia** según convención (R, C, L, D, Q, U, K, F, T, M, S, X) con auto-numeración y edición manual; opción de formato IEC 81346.
- Rejilla de 0,1 in / 2,54 mm por defecto (múltiplos configurables); pines siempre alineados a rejilla; cables ortogonales.
- Hoja con marco y **cajetín normalizado** (título, autor, fecha, revisión, hoja n/N) opcional; tamaños A4/A3/A2.
- Cruces de cables sin conexión visibles como saltos; **puntos de unión solo donde hay conexión real**.

### 4.5 Edición de esquemas
- Cables con auto-router ortogonal, arrastre de componentes manteniendo conexiones, unión por pin automática, etiquetas de red (conexión sin cable), buses básicos.
- Selección individual/ventana/ctrl+clic, **bloque copiar/mover/borrar/rotar**, copiar/pegar entre proyectos, alinear, deshacer/rehacer ilimitado (patrón comando).
- Panel/diálogo de **propiedades** por doble clic (referencia, valor con prefijos SI: p, n, µ, m, k, M, G; modelo; parámetros avanzados).
- Zoom con rueda (centrado en cursor), pan con botón central/espacio, Zoom a todo, a selección, a área; Overview sincronizado.
- Detección de **errores eléctricos en vivo** (ver 4.8).
- Atajos de teclado coherentes con ISIS (P, R, X, Y, Del, Ctrl+Z/Y/C/V/X/A, F8 todo, etc.) y mapa de atajos editable.

### 4.6 Motor de simulación (Etapa 1)
- Modelos: R, C, L, fuentes (todas las formas de onda), fuentes controladas, diodo (Shockley con Rs, Cj opcional), Zener, LED, BJT (Ebers-Moll/Gummel-Poon simplificado), MOSFET (nivel 1 con capacidades), **IGBT** (MOSFET de entrada + BJT de salida, modelo comportamental robusto), SCR/TRIAC (modelo con corriente de mantenimiento), op-amp, comparador, transformador acoplado, interruptores controlados por voltaje/estado, relé (bobina con inductancia + contactos), motor DC (R, L, Ke, Kt, J, B) con carga mecánica simple.
- Digital: compuertas y flip-flops con retardos de propagación, niveles lógicos 0/1/X/Z, puentes A/D y D/A.
- Pasos de tiempo configurables (ej. 1 µs a 1 ms), control de **velocidad de simulación** (pasos por frame) y **tiempo simulado** mostrado.
- Detección y reporte de: **lazo de fuentes de voltaje, matriz singular, nodo flotante, falta de tierra, convergencia fallida** — con mensaje en español y resaltado del componente/nodo culpable.
- Reiniciar, pausar, paso único, "ejecutar hasta t = X".

### 4.7 Visualización estilo Falstad (OBLIGATORIA)
- Color de cada cable/pin/terminal según el **voltaje del nodo**: verde (+), rojo (−), gris (0), con degradado según magnitud normalizada por el voltaje máximo del circuito (con opción de escala fija).
- **Puntos de corriente amarillos animados** sobre cables y componentes, con sentido convencional y velocidad proporcional a la corriente (tope razonable), controlados por el deslizador "Velocidad de corriente".
- Modo **Potencia:** componentes en rojo (consume) / verde (entrega) con intensidad proporcional.
- **Osciloscopios:** hasta 4 vistas apilables; trazas de voltaje (verde) y corriente (amarillo); cuadrícula tenue, escala automática o manual, valor pico/RMS/frecuencia mostrados, modo XY, modo apilado/superpuesto, **resaltar componente** al pasar el mouse sobre el scope, clic derecho en componente → "Ver en Scope", clic derecho en scope → menú de opciones, y exportar datos CSV.
- Interruptores, pulsadores y potenciómetros **operables en vivo** durante la simulación.
- Valores flotantes junto a componentes (V, I, P) activables.
- Rendimiento objetivo: ≥ 30 fps con 300 componentes en un portátil Intel i7-8550U / 16 GB (laptop Lenovo, Windows 11, Chrome/Edge).

### 4.8 Verificación del esquema (ERC básico)
Pines sin conectar, redes con un solo pin, conflictos de fuentes, falta de referencia a tierra, referencias duplicadas, valores faltantes. Panel de errores con navegación al elemento.

### 4.9 Pruebas de aceptación (deben pasar y mostrarse)
1. **RC:** R = 1 kΩ, C = 1 µF, escalón de 5 V → V_C(τ = 1 ms) ≈ 3,16 V (±1 %).
2. **RLC serie** subamortiguado: frecuencia de oscilación coincide con 1/(2π√(LC)) (±1 %).
3. **Rectificador de onda completa** con puente de diodos, 120 V RMS / 60 Hz y filtro RC: forma de onda y rizado coherentes.
4. **Divisor de voltaje** con potenciómetro en vivo.
5. **Transistor/MOSFET como interruptor** con carga resistiva e inductiva (con diodo de rueda libre).
6. **Medio puente con 2 IGBT** + diodos antiparalelo + carga RL, PWM de 5 kHz al 50 %: la corriente de carga debe ser un triángulo coherente con L·di/dt, con tiempos muertos configurables.
7. **Puente trifásico a IGBT** con carga RL trifásica y PWM senoidal básico: corrientes de fase senoidales.
8. **Circuito digital:** contador 4 bits con reloj y display de 7 segmentos.
9. **Guardar/abrir:** un circuito se guarda, se recarga idéntico (round-trip).
10. Incluir **al menos 25 circuitos de ejemplo** navegables desde el menú Ejemplos (básicos, rectificación, filtros, op-amps, lógicos, potencia con IGBT, motor DC).

---

## 5. ARQUITECTURA PREPARADA PARA LAS SIGUIENTES ETAPAS (no implementar ahora, solo dejar los ganchos)

- **Etapa 2 — Potencia y accionamientos:** drivers de compuerta IGBT con aislamiento, snubbers, pérdidas de conmutación y conducción, modelo térmico, variadores de frecuencia (V/f, vectorial), rectificador + bus DC + inversor, motores de inducción/síncronos, análisis FFT/THD.
- **Etapa 3 — Control y programación:** microcontroladores (8051/AVR/PIC/STM32/ESP32) con emulación de CPU y carga de HEX/ELF, periféricos (GPIO, ADC, PWM, UART, timers), editor de código; **PLC** con lenguajes IEC 61131-3 (Ladder, ST, FBD), E/S, simulación de ciclo de scan.
- **Etapa 4 — Análisis avanzado:** AC/Bode, barrido DC, Monte Carlo, paramétrico, ruido; compatibilidad con **netlists SPICE** y modelos de fabricantes (.lib/.subckt).
- **Etapa 5 — Importación de esquemas PDF/imagen multipágina:** PDF.js + visión por computadora (OpenCV.js) + detección de símbolos y OCR (referencias, valores) + reconstrucción de redes entre hojas (conectores fuera de página) → esquema editable + simulación de la planta completa, con revisión humana de lo interpretado y puntuación de confianza.
- **Etapa 6 — Planta completa:** jerarquía (subcircuitos/hojas hijas), simulación por dominios (potencia/control/mecánico), co-simulación, informes (PDF) y colaboración.

Ganchos que deben existir YA: sistema de **plugins de componentes y modelos**, formato de proyecto **multi-hoja** (aunque la UI muestre una), **interfaz del motor** que admita cosimulación (analógico/digital/eventos/firmware), y módulo `importers/` vacío con contrato definido.

---

## 6. ENTREGABLES DE LA ETAPA 1

1. Aplicación web funcionando (`npm run dev`, `npm run build`, `npm run test`).
2. README en español: arquitectura, cómo agregar un componente nuevo por datos, cómo agregar un modelo.
3. Biblioteca ≥ 250 componentes, 25+ ejemplos, 10 pruebas de aceptación pasando.
4. Grabación/capturas en el artefacto final mostrando: Pick Devices, colocación con rotación previa, simulación con colores Falstad y scopes, y el medio puente IGBT.
5. Lista de limitaciones conocidas y propuesta de tareas para la Etapa 2.

**Criterio de calidad global:** que alguien que usa ISIS reconozca el flujo de trabajo en menos de un minuto, y que alguien que conoce Falstad reconozca de inmediato los colores, puntos de corriente y osciloscopios.
