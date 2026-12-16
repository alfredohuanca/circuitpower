# Manual Técnico de Sensores, Actuadores, Relés e Interruptores Industriales (CircuitMay)

Este manual documenta los **38 dispositivos industriales** incorporados en la biblioteca **`Sensores y Actuadores Industriales`** de CircuitMay, junto con sus especificaciones eléctricas, asignación de pines ("agujas" y colores de cable), curvas de calibración, umbrales de diagnóstico de falla y guía de simulación.

> [!IMPORTANT]
> **Acceso rápido dentro de CircuitMay:** Puedes consultar la hoja de datos individual de cualquier componente haciendo clic en **"Hoja de datos / Manual"** dentro de **Pick Devices (`P`)**, en **Propiedades** (doble clic sobre un componente) o mediante **clic derecho → Ver hoja de datos / Manual**.

---

## Reglas Obligatorias de Seguridad en Medición

- Utilice exclusivamente un **multímetro calibrado**.
- **Nunca perfore aislamientos** con alfileres ni utilice lámparas de prueba incandescentes sobre señales analógicas de `4–20 mA` o `0–10 VDC`.
- Para medir corriente en lazos de `4–20 mA`, intercale el amperímetro DC **en serie únicamente con el hilo de señal (Aguja 2)**.
- Desconecte la alimentación principal y baterías antes de intervenir conectores multipin o medir resistencia de bobinas e inductores.

---

## 1. Sensores Analógicos de Lazo de Corriente `4–20 mA` (2 Hilos, M12)

Todos los sensores de esta familia emplean conector M12 de 4 pines con **solo 2 hilos activos**:
- **Aguja 1 (`L+`, Marrón)**: Alimentación `+24 VDC` (mínimo en lazo `≥ 8 VDC`; bloqueo UVLO por debajo de `4 V` para proteger frente a mediciones pasivas).
- **Aguja 2 (`OUT`)**: Retorno de señal regulada `4–20 mA` hacia la entrada analógica (`AI_mA`, típicamente shunt interno de `250 Ω`).
- **Agujas 3 y 4**: Libres (no conectadas).

### Tabla Comparativa de Rangos y Sensibilidad

| ID en CircuitMay | Magnitud / Uso | Códigos típicos en plano | Rango nominal | Ecuación de transferencia | Falla Abierto / Corto |
|---|---|---|---|---|---|
| `TT-4-20mA` | Temperatura | `-2B19, -3B10, -3B11, -3B29, -4B10, -4B11, -4B29, -5B8` | `-50 a +150 °C` | $I = 4 + 0{,}08\,(T + 50)\text{ mA}$ | `< 4 mA` / `> 20 mA` (`> 2 s`) |
| `PT-400BAR-4-20mA` | Presión alta (bombas/giro/engrase) | `-2B17, -2B18, -3B22..-25, -4B22..-25, -5B6, -5B7` | `0 a 400 bar` | $I = 4 + 0{,}04\,P\text{ mA}$ | `< 4 mA` / `> 20 mA` |
| `PT-100BAR-4-20mA` | Presión servo/carga | `-2B7 (SIL), -3B12/-13, -4B12/-13, -5B19` | `0 a 100 bar` | $I = 4 + 0{,}16\,P\text{ mA}$ | `< 4 mA` / `> 20 mA` (`SIL: < 3 / > 21 mA`) |
| `PT-10BAR-4-20mA` | Presión de baja | Líneas de baja presión | `0 a 10 bar` | $I = 4 + 1{,}60\,P\text{ mA}$ | `< 4 mA` / `> 20 mA` |
| `PT-2.5BAR-4-20mA` | Presión tanque/diferencial | `-2B8, -2B9` | `0 a 2,5 bar` | $I = 4 + 6{,}40\,P\text{ mA}$ | `< 4 mA` / `> 20 mA` |

---

## 2. Sensor Analógico de Nivel de Combustible `0–10 VDC` (4 Hilos)

- **Dispositivo CircuitMay**: `LT-FUEL-0-10V` (códigos típicos `-3B9 LH`, `-4B9 RH`).
- **Asignación de pines**:
  - **Aguja 1**: `+24 VDC` (alimentación).
  - **Aguja 2**: `0 VDC` (masa de referencia).
  - **Aguja 3**: Señal proporcional `0–10 VDC`:
    - `0,0 VDC` → Rotura de cable / falta de alimentación (alarma ABIERTO `< 1 V` sostenido `> 2 s`).
    - `+1,0 VDC` → Depósito vacío (`0 %`).
    - `+5,5 VDC` → Mitad de depósito (`50 %`).
    - `+10,0 VDC` → Depósito lleno (`100 %`; valores `> 10 V` por `> 2 s` disparan falla CORTO).
  - **Aguja 4**: Contacto de fin de llenado (`0 VDC` cuando el depósito supera el `95 %` / lleno).

---

## 3. Sensores Inductivos de Proximidad PNP `24 VDC` (3 Hilos en M12)

Emplean 3 cables activos en conector M12 de 4 pines (**Aguja 2 NO se utiliza**):
- **Aguja 1 (Marrón)**: `+24 VDC`
- **Aguja 3 (Azul)**: `0 VDC`
- **Aguja 4 (Negro)**: `+24 VDC` cuando detecta metal / `0 VDC` en reposo

| ID en CircuitMay | Aplicación típica | Códigos típicos | Distancia / Detalle |
|---|---|---|---|
| `PROX-IND-15MM-PNP` | Escalera de servicio / compuertas | `-2B2, -3B18, -3B19, -4B18` | Alcance `15 mm`, salida PNP NA |
| `PROX-IND-30MM-PNP` | Corte fin de carrera cucharón/brazo | `-2B11, -2B12, -2B13` | Alcance `30 mm` (`M18x1`), LED 4 vías |
| `PROX-LUBE-PNP` | Iniciador ciclo lubricación automática | `-5B2, -5B3` | LED naranja integrado; pulso `< 2 min` |

---

## 4. Sensores de Nivel de Fluidos y Engrase (3 Hilos, `24 VDC`)

| ID en CircuitMay | Fluido / Sistema | Códigos típicos | Pinout y Lógica Eléctrica |
|---|---|---|---|
| `LS-CAP-OIL-NPN` | Aceite hidráulico / PTO | `-2B10, -3B17/-33, -4B17/-33, -5B1/-17/-18` | `+` (`+24 V`), `-` (`0 V`), **`S` = `0 V` (nivel OK) / Abierto (nivel bajo)** |
| `LS-CAP-WATER-NPN` | Agua / refrigerante | `-3B1, -4B1` | `+` (`+24 V`), `-` (`0 V`), **`S` = `0 V` (nivel OK) / Abierto (nivel bajo)** |
| `LS-SWING-PNP` | Engranaje de giro | `-2B15, -2B16, -2B28, -2B29` | `1` (`+24 V`), `3` (`0 V`), **`4` = `+24 V` (nivel OK) / Abierto (nivel bajo)** |
| `LS-GREASE-EMPTY` | Depósito engrase (vacío) | `-5B13, -5B14` | Marrón `+24 V`, Azul `0 V`, **Negro = `+24 V` cuando vacío / `0 V` con grasa** |
| `LS-GREASE-FULL` | Depósito engrase (lleno) | `-5B15, -5B16` | Marrón `+24 V`, Azul `0 V`, **Negro = `+24 V` al alcanzar llenado completo** |

> [!NOTE]
> En la especificación de `LS-GREASE-FULL` (`-5B15/-5B16`) se modela el comportamiento NA coherente con su símbolo eléctrico de nivel lleno, corrigiendo la duplicación textual del documento fuente `9.5.2.44`.

---

## 5. Presostatos, Termostatos e Interruptores de Contaminación (2 Hilos)

| ID en CircuitMay | Función | Códigos típicos | Pines y Umbrales con Histéresis |
|---|---|---|---|
| `SW-FILTER-CONTAM` | Contaminación de filtros | `-3B2..-3B8, -4B2..-4B8, -5B9..-5B12` | `1`: `0 V` · `2`: `0 V` cuando contaminado / Abierto cuando limpio |
| `TSW-92-87C` | Termostato bombas / giro | `-2B20..-2B27, -3B14/-15, -4B14/-15` | `1`: `0 V` · `2`: **Cierra a ≥ 92 °C** (`0 V`) y **abre a ≤ 87 °C** |
| `PSW-20BAR-NO` | Presostato servopresión NA | `-2B1` | `1`: `+24 V` · `2`: **Cierra a ≥ 20 bar** (`+24 V`), abre `< 18 bar` |
| `PSW-0.5BAR-NC` | Presostato retorno PTO NC | `-3B16, -4B16` | **Cerrado `< 0,5 bar`** (motores parados) · **Abierto ≥ 0,5 bar** (en marcha) |
| `PSW-AIR-508MM` | Restricción filtro de aire | `-3B20..-3B32, -4B20..-4B32` | `1`: `+24 V` · `2`: **Cierra a ≥ 508 mm H₂O (`20" H₂O`)** |

---

## 6. Interruptores de Cabina y Operador (`24 VDC`)

Todos los interruptores basculantes incluyen dos LEDs independientes (`7 (+) / 8 (-)` retroiluminación, `10 (+) / 9 (-)` testigo de estado a `24 VDC`):
- `ROCKER-1P-MOM-LED` (`-2S5, -3S1..-4S3...`): 1 lado momentáneo por muelle (`2–3`).
- `ROCKER-2W-MOM-LED` (`-3S5, -4S5, -5S1`): 2 lados momentáneos (`1–2` izq. / `2–3` der.).
- `ROCKER-1P-ONOFF-LED` (`-1S16, -2S1..-4S6`): 1 polo mantenido (`2–3`).
- `ROCKER-2P-ONOFF-LED` (`-1S10..-1S14`): 2 polos simultáneos DPST (`2–3` y `5–6`).
- `ROCKER-WIPER-DPDT` (`-1S15`): selector limpiaparabrisas 2 polos / 2 lados (`1–2/4–5` y `2–3/5–6`).
- `SW-SEAT-24V` (`-2S6`): microinterruptor de presencia en asiento (`1`: `+24 V`, `2`: `+24 V` con operador sentado).

---

## 7. Válvulas Hidráulicas Proporcionales y ON/OFF (`24 VDC`)

| ID en CircuitMay | Descripción | Códigos típicos | Resistencia bobina | Rango / Umbral |
|---|---|---|---|---|
| `VALVE-PROP-SERVO-23R` | Válvula proporcional bloque servo | `-2Y1..-2Y16` | `23 Ω` | `0–650 mA` |
| `VALVE-PROP-PUMP-650` | Bomba de válvula proporcional | `-3Y2, -3Y3, -3Y6, -4Y2..-4Y6` | `23 Ω` | `150–650 mA` |
| `VALVE-PROP-REG-820` | Regulación maestra de bombas | `-3Y1, -4Y1` | `23 Ω` | `150–820 mA` |
| `VALVE-ONOFF-19R` | Electroválvula asiento bloque servo | `-2Y18` | `19 Ω` | ON/OFF `24 VDC` |
| `VALVE-ONOFF-26R` | Electroválvula tensado de oruga | `-2Y20` | `26 Ω` | ON/OFF `24 VDC` |

*(También siguen disponibles los modelos genéricos `PROP-VALVE-24V` de `14 Ω` y `SOL-ONOFF-24V` de `24 Ω`).*

---

## 8. Relés, Diodos de Potencia y Conversor DC-DC `24 V / 12 V`

| ID en CircuitMay | Función | Códigos típicos | Pines y Características |
|---|---|---|---|
| `RELAY-SPDT-24V` | Relé auxiliar 1 contacto | `-1K1..-6K1, -1K32..-2K4` | Bobina `A1/A2` (`24 V`), contacto `11` COM / `12` NC / `14` NO |
| `RELAY-DPDT-24V` | Relé auxiliar 2 contactos | `-1K5..-5K9` | Bobina `A1/A2` (`24 V`), contactos `11/12/14` y `21/22/24` |
| `RELAY-BAT-MAIN-24V` | Relé principal de batería | `-1K0.1, -1K0.2` | `A1/A2` (`24 V`), puente principal `1–2` (~2 mΩ) |
| `RELAY-PWR-150A` | Relé de potencia `150 A` | `-1K8, -1K24` | `A1/A2` (`24 V`), contacto `1–2` hasta `150 A` |
| `RELAY-PWR-50A` | Relé de potencia `50 A` | `-1K19, -1K20` | `A1/A2` (`24 V`), contacto `1–2` hasta `50 A` |
| `DIODE-TERM-DIN` | Diodo bornera riel DIN | `V55, V55.1, V56, V56.1` | `A → K`, caída directa `Vf ≈ 0,64 V` |
| `DIODE-DUAL-MOD` | Módulo doble diodo chasis | `-1V1..-5V3, -3H5..-4H6` | Dos diodos independientes `A1→K1` y `A2→K2` (`Vf ≈ 0,64 V`) |
| `DCDC-24V-12V` | Conversor DC-DC `24 V / 12 V` | `-1A10, -6A1` | Entrada `24V+/24V-`, salida regulada `12V+/12V-` (`12,0 VDC`) |
