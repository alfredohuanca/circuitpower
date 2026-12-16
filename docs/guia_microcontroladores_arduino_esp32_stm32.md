# Guía de Microcontroladores y Placas de Desarrollo en CircuitMay

CircuitMay incluye **18 microcontroladores y placas de desarrollo** programables en Arduino C/C++ directamente en el navegador y acoplados físicamente al motor eléctrico MNA.

---

## 1. Catálogo disponible (`Microcontroladores y Placas Dev`)

### Familia Arduino (6 placas)
- **`Arduino UNO R3`** (`ATmega328P`, 5 V, 16 MHz, ADC 10-bit `A0–A5`, 6 PWM, `LED_BUILTIN=D13`)
- **`Arduino Nano`** (`ATmega328P`, 5 V, 16 MHz, `A0–A7`, `D2–D13`)
- **`Arduino Mega 2560`** (`ATmega2560`, 5 V, 16 MHz, `A0–A7`, `D2–D13`, `D22–D25`)
- **`Arduino Leonardo`** (`ATmega32U4`, 5 V, 16 MHz, USB HID nativo, `A0–A5`, `D2–D13`)
- **`Arduino Due`** (`ATSAM3X8E ARM Cortex-M3`, 3,3 V, 84 MHz, ADC 12-bit, `DAC0`, `D2–D13`)
- **`Arduino Pro Mini`** (`ATmega328P`, 5 V, 16 MHz, compacto `A0–A5`, `D2–D13`)

### Familia Espressif ESP32 / ESP8266 (4 placas)
- **`ESP32-WROOM-32 DevKit`** (3,3 V, 240 MHz dual-core, ADC 12-bit, `DAC` en `GPIO25`/`GPIO26`, `LED_BUILTIN=GPIO2`)
- **`ESP32-S3 DevKitC`** (3,3 V, 240 MHz LX7, `GPIO1–GPIO17`, `GPIO48` LED)
- **`ESP32-C3 SuperMini`** (3,3 V, 160 MHz RISC-V, `GPIO0–GPIO10`, `GPIO8` LED)
- **`ESP8266 NodeMCU v3`** (3,3 V, 80 MHz, `A0` 10-bit, `D0–D8`, `D4` LED)

### Familia STM32 ARM Cortex-M (3 placas)
- **`STM32F103C8 (Blue Pill)`** (3,3 V, 72 MHz Cortex-M3, `PA0–PA7` ADC 12-bit, `PB0/1/10..15`, `PC13` LED)
- **`STM32F401CC (Black Pill)`** (3,3 V, 84 MHz Cortex-M4F, `PA0–PA7`, `PB0..PB10`, `PC13` LED)
- **`STM32 Nucleo-F446RE`** (3,3 V, 180 MHz Cortex-M4, headers Arduino `A0–A5`/`D2–D13`, `DAC` `PA4`/`PA5`)

### Raspberry Pi Pico y Microcontroladores Clásicos (5 modelos)
- **`Raspberry Pi Pico (RP2040)`** (3,3 V, 133 MHz dual Cortex-M0+, `GP0–GP15`, `GP26–GP28` ADC 12-bit, `GP25` LED)
- **`ATtiny85 (DIP-8 AVR)`** (5 V, 8 MHz, `PB0–PB5`)
- **`ATmega328P (DIP-28 AVR)`** (5 V, 16 MHz, `PC0–PC5`, `PD2–PD7`, `PB0–PB5`)
- **`PIC16F877A (Microchip 8-bit)`** (5 V, 20 MHz, `RA0–RA3`, `RB0–RB7`, `RC1/RC2`, `RD0–RD3`)
- **`AT89C51 / 8051 (MCS-51)`** (5 V, 12 MHz, `P0.0–P0.3`, `P1.0–P1.7`, `P2.0–P2.3`)

---

## 2. Cómo programar y depurar un MCU

1. Coloca la placa desde **Elegir Dispositivos (`P`)** → *Microcontroladores y Placas Dev*.
2. Conecta siempre **GND** (segundo pin izquierdo) a la tierra del circuito externo (LEDs, resistencias, potenciómetros, transistores, MOSFETs, relés).
3. Haz **clic derecho sobre la placa → `💻 Programar MCU (IDE / Monitor Serie)...`** (o desde el panel derecho → **`IDE MCU / Serie`**).
4. Escribe o carga una plantilla / archivo `.ino`, pulsa **`Compilar y Cargar Sketch`** y observa:
   - El LED integrado (`L`) y los indicadores por pin directamente sobre el esquema.
   - El **Monitor Serie** con todos los mensajes `Serial.print` / `Serial.println`.
   - La pestaña **Pines en Vivo** con voltaje real, cuentas ADC, ciclo PWM y estado lógico de cada terminal.

---

## 3. Ejemplos incluidos

- **#34** — Arduino UNO R3: Potenciómetro en `A0` → salida PWM en `D9` + Blink en `D13`.
- **#35** — ESP32-WROOM-32: ADC 12-bit en `GPIO34` + DAC en `GPIO25` + LED `GPIO2` + Monitor Serie.
- **#36** — STM32F103 Blue Pill: Pulsador con resistencia `INPUT_PULLUP` en `PA0` → LED en `PC13`.
