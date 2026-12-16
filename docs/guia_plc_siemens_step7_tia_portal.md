# Guía PLC Modular Siemens (Perfiles S7-400/300/1200/1500/ET200) y Conexión Online STEP 7 / TIA Portal

CircuitMay combina la simulación eléctrica física (24 VDC, sensores `4–20 mA`, `0–10 VDC`, electroválvulas y relés) con un entorno PLC completo en dos modalidades:

1. **Modo Interno 100 % Web (sin instalar nada)**:
   - Estación de ingeniería con apariencia seleccionable en tiempo real entre **TIA Portal** (defecto para `PLC-1200`, `PLC-1500`, `PLC-ET200`), **STEP 7 Clásico** (defecto para `PLC-400`, `PLC-300`) y **Oscuro**, con **Árbol del Proyecto**, vista de bastidor **Configuración de dispositivos / HW Config**, **Ventana de Inspección** y barra de estado de CPU.
   - Programación visual en **Escalera (LAD / KOP)** con símbolos vectoriales reales, **Catálogo de Instrucciones** lateral, etiquetas simbólicas encima de cada contacto/bobina y botones **Observar ON/OFF (gafas)** con flujo verde sólido (`TRUE`) y azul discontinuo (`FALSE`).
   - Programación en **Texto Estructurado SCL** (`IEC 61131-3`), compatible con bloques de TIA Portal / STEP 7 (`FC105`, `FC106`, `NORM_X`, `SCALE_X`, `TON`, `TOF`, `TP`, `CTU`, `CTD`, `R_TRIG`, `F_TRIG`), más **Variables PLC / Tabla de Símbolos** y **Watch Table / VAT**.
   - Importación directa de archivos `.scl`, transpilación automática de **AWL / STL** clásico de S7-300/400 a SCL, importación de tablas de símbolos `.csv` / `.sdf` y exportación de `.scl` listo para STEP 7 / TIA Portal.
2. **Modo Online Externo (Puente Local `npm run bridge`)**:
   - Sincronización cíclica en tiempo real entre el esquema eléctrico de CircuitMay y **STEP 7 + PLCSIM + NetToPLCsim**, **TIA Portal + PLCSIM Advanced**, **OPC UA**, **Modbus TCP**, o un **PLC físico** S7-300/400/1200/1500.

---

## 1. Modelos disponibles en el catálogo

En **Elegir Dispositivos (`P`)** → *Controladores Industriales y Móviles* → *PLCs Modulares (Perfil S7 / IEC 61131-3)*:

- **`PLC-400`** (perfil funcional S7-400): direcciones por defecto `I0.0–I0.3`, `IW256` (`4–20 mA`), `IW258` (`0–10 V`), `Q0.0–Q0.3`, `QW256` (`0–10 V`). Rack `0`, Slot `2`.
- **`PLC-300`** (perfil funcional S7-300): `I0.0–I0.3`, `IW256` (`4–20 mA`), `Q0.0–Q0.3`, `QW256` (`0–10 V`). Rack `0`, Slot `2`.
- **`PLC-1200`** (perfil funcional S7-1200): `I0.0–I0.3`, `IW64` (`0–10 V`), `IW66` (`4–20 mA`), `Q0.0–Q0.3`, `QW80` (`0–10 V`). Rack `0`, Slot `1`.
- **`PLC-1500`** (perfil funcional S7-1500): `I0.0–I0.3`, `IW64` (`4–20 mA`), `IW66` (`0–10 V`), `Q0.0–Q0.3`, `QW80` (`0–10 V`), `QW82` (`4–20 mA`). Rack `0`, Slot `1`.
- **`PLC-ET200`** (periferia distribuida / cabecera): `I0.0–I0.3`, `IW64` (`4–20 mA`), `Q0.0–Q0.3`.

> Todos permiten agregar o quitar tarjetas/pines (`DI 24V`, `AI 4–20mA`, `AI 0–10V`, `DO 24V`, `AO 0–10V`, `AO 4–20mA`) haciendo doble clic → **Tarjetas / Pines E/S**.

---

## 2. Comportamiento eléctrico y escalado `0..27648`

- **Alimentación (`L+` / `M`)**: requiere `≥ 18 VDC` nominales (`24 VDC`). Sin alimentación, la CPU apaga todas las salidas y marca `SIN 24 VDC`.
- **Entradas DI 24V**: umbral IEC con histéresis (`1` al superar `15 V`, `0` al bajar de `5 V`), carga de `4,7 kΩ` a `M`.
- **Entradas AI 4–20 mA**: shunt interno de `250 Ω` hacia `M` (`1–5 V` sobre el shunt).
  - `4,0 mA → 0 cuentas`
  - `12,0 mA → 13824 cuentas`
  - `20,0 mA → 27648 cuentas`
  - `< 3,6 mA → -32768 cuentas` (activa LED rojo **`SF`** por rotura de hilo / lazo abierto).
- **Entradas AI 0–10 V**: `0 V → 0` a `10 V → 27648` cuentas (`100 kΩ` a `M`).
- **Salidas DO 24V**: PNP `24 V` activas solo con CPU en `RUN` y tensión válida en `L+`.

---

## 3. Cómo probar hoy el modo Online SIN tener STEP 7 / TIA Portal instalados

1. Abre una terminal en la carpeta del proyecto y ejecuta:
   ```bash
   npm run bridge
   ```
2. En CircuitMay, carga el ejemplo **33. PLC-400: Banco Online STEP 7 / TIA Portal**.
3. Haz clic derecho sobre `PLC_ONLINE` → **💻 Programar PLC / Online...** → pestaña **Online STEP 7 / TIA Portal**.
4. Selecciona **Simulador S7-400 virtual (sin STEP 7)** y pulsa **Conectar con Puente Online**.
5. Presiona los pulsadores `S_ON` (`I0.0`) y `S_OFF` (`I0.1`) o varía `B_P400` (`IW256` por encima del 50 % = `13824`): verás la conmutación real en tiempo real a través del puente WebSocket con lectura de latencia en `ms`.

---

## 4. Cómo conectar STEP 7 (S7-400/300 + PLCSIM) o TIA Portal cuando los instales

### Opción A — STEP 7 v5.x + S7-PLCSIM (S7-400 / S7-300) o PLC físico por S7comm
1. Instala las dependencias opcionales del puente:
   ```bash
   cd tools/plc-bridge
   npm install
   npm start
   ```
2. Si usas **S7-PLCSIM** en la misma PC, abre **NetToPLCsim**, añade una estación apuntando a la IP local de tu PC (`127.0.0.1` o IP LAN) → IP del simulador PLCSIM, con **Rack `0` / Slot `2`** (o `3` según tu bastidor S7-400 en HW Config).
3. En CircuitMay → pestaña **Online**, elige **S7comm ISO-on-TCP**, puerto `102`, Rack `0`, Slot `2` (S7-400) y pulsa **Conectar**.
   *(En S7-1200/S7-1500 físico o TIA Portal por S7comm: usa Slot `1` y habilita **PUT/GET** y desactiva "Acceso optimizado" en los DBs si accedes a DBs).*

### Opción B — TIA Portal (S7-1200 / S7-1500 / PLCSIM Advanced) por Modbus TCP u OPC UA
- **Modbus TCP** (funciona sin dependencias extra en `tools/plc-bridge`): inserta `MB_SERVER` en TIA Portal en el puerto `502` y elige **Modbus TCP** en CircuitMay.
- **OPC UA**: activa el servidor OPC UA de la CPU en TIA Portal / PLCSIM Advanced (puerto `4840`), instala `npm install node-opcua-client` dentro de `tools/plc-bridge` y selecciona **OPC UA**.
