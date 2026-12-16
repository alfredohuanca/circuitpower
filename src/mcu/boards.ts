/**
 * Definición declarativa de las 18 placas de desarrollo y microcontroladores de CircuitMay:
 * - Familia Arduino (UNO R3, Nano, Mega 2560, Leonardo, Due, Pro Mini)
 * - Familia Espressif (ESP32-WROOM-32, ESP32-S3, ESP32-C3, ESP8266 NodeMCU)
 * - Familia STM32 (F103 Blue Pill, F401 Black Pill, Nucleo-F446RE)
 * - Otros microcontroladores (Raspberry Pi Pico RP2040, ATtiny85, ATmega328P, PIC16F877A, 8051/AT89C51)
 */

import type { PinDef } from '../core/types';
import type { McuBoardSpec, McuPinCapability, McuPinConfig } from './types';

interface RawPinSpec {
  id: string;
  name: string;
  aliases?: string[];
  caps: McuPinCapability[];
  num?: number;
}

function layoutBoardPins(
  leftRaw: RawPinSpec[],
  rightRaw: RawPinSpec[]
): { boxHalfH: number; pins: McuPinConfig[] } {
  const maxSide = Math.max(leftRaw.length, rightRaw.length, 3);
  const startY = -Math.floor(maxSide / 2) + 1;
  let minY = startY;
  let maxY = startY;

  const leftPins: McuPinConfig[] = leftRaw.map((p, i) => {
    const y = startY + i;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    return {
      id: p.id,
      name: p.name,
      aliases: p.aliases ?? [],
      side: 'left',
      y,
      caps: p.caps,
      num: p.num,
    };
  });

  const rightPins: McuPinConfig[] = rightRaw.map((p, i) => {
    const y = startY + i;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    return {
      id: p.id,
      name: p.name,
      aliases: p.aliases ?? [],
      side: 'right',
      y,
      caps: p.caps,
      num: p.num,
    };
  });

  const boxHalfH = Math.max(4, Math.abs(minY) + 2.2, Math.abs(maxY) + 1.0);
  // Garantiza Pin 0 = alimentación y Pin 1 = GND
  return { boxHalfH, pins: [...leftPins, ...rightPins] };
}

function pwrPin(name: '5V' | '3V3' | 'VCC' | 'VDD'): RawPinSpec {
  return { id: 'PWR', name, aliases: [name, 'VIN', 'POWER'], caps: ['power'] };
}

function gndPin(name: 'GND' | 'VSS' = 'GND'): RawPinSpec {
  return { id: 'GND', name, aliases: ['GND', 'VSS', '0V'], caps: ['ground'] };
}

function analogPins(
  count: number,
  prefix = 'A',
  baseNum = 14,
  startIdx = 0,
  extraNames?: string[]
): RawPinSpec[] {
  return Array.from({ length: count }, (_, i) => {
    const idx = startIdx + i;
    const label = extraNames ? extraNames[i] : `${prefix}${idx}`;
    const num = baseNum + idx;
    return {
      id: label,
      name: label,
      aliases: [label, `${prefix}${idx}`, String(num)],
      caps: ['digital', 'analog'],
      num,
    };
  });
}

function arduinoDigitalPins(
  nums: number[],
  pwmSet: Set<number>,
  ledNum = 13
): RawPinSpec[] {
  return nums.map((n) => {
    const caps: McuPinCapability[] = pwmSet.has(n) ? ['digital', 'pwm'] : ['digital'];
    const aliases = [`D${n}`, String(n)];
    if (n === ledNum) aliases.push('LED_BUILTIN');
    return {
      id: `D${n}`,
      name: pwmSet.has(n) ? `D${n}~` : `D${n}`,
      aliases,
      caps,
      num: n,
    };
  });
}

function makeBoard(
  cfg: Omit<McuBoardSpec, 'boxHalfH' | 'pins'> & {
    left: RawPinSpec[];
    right: RawPinSpec[];
  }
): McuBoardSpec {
  const { boxHalfH, pins } = layoutBoardPins(cfg.left, cfg.right);
  return {
    id: cfg.id,
    name: cfg.name,
    shortTitle: cfg.shortTitle,
    family: cfg.family,
    subcategory: cfg.subcategory,
    manufacturer: cfg.manufacturer,
    chip: cfg.chip,
    clockLabel: cfg.clockLabel,
    vLogic: cfg.vLogic,
    vMinSupply: cfg.vMinSupply,
    adcBits: cfg.adcBits,
    ledPin: cfg.ledPin,
    pkg: cfg.pkg,
    description: cfg.description,
    aliases: cfg.aliases,
    boxHalfW: cfg.boxHalfW,
    boxHalfH,
    pins,
    defaultSketch: cfg.defaultSketch,
  };
}

const UNO_PWM = new Set([3, 5, 6, 9, 10, 11]);
const MEGA_PWM = new Set([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);

export const MCU_BOARDS: McuBoardSpec[] = [
  // =========================================================================
  // 1. FAMILIA ARDUINO (6 placas)
  // =========================================================================
  makeBoard({
    id: 'mcu_arduino_uno',
    name: 'Arduino UNO R3',
    shortTitle: 'ARDUINO UNO',
    family: 'arduino',
    subcategory: 'Arduino',
    manufacturer: 'Arduino (Open Hardware)',
    chip: 'ATmega328P',
    clockLabel: '16 MHz',
    vLogic: 5.0,
    vMinSupply: 4.5,
    adcBits: 10,
    ledPin: 'D13',
    pkg: 'Placa Dev UNO R3 (DIP-28 / USB-B)',
    boxHalfW: 4,
    description:
      'Placa Arduino UNO R3 basada en ATmega328P (5 V, 16 MHz, ADC 10-bit A0–A5, 6 canales PWM D3/D5/D6/D9/D10/D11, LED en D13). Programable en Arduino C/C++ con Monitor Serie.',
    aliases: ['arduino', 'uno', 'r3', 'atmega328p', 'avr', 'blink', 'pwm', 'adc'],
    left: [pwrPin('5V'), gndPin(), ...analogPins(6, 'A', 14)],
    right: arduinoDigitalPins([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13], UNO_PWM, 13),
  }),

  makeBoard({
    id: 'mcu_arduino_nano',
    name: 'Arduino Nano',
    shortTitle: 'ARDUINO NANO',
    family: 'arduino',
    subcategory: 'Arduino',
    manufacturer: 'Arduino (Open Hardware)',
    chip: 'ATmega328P',
    clockLabel: '16 MHz',
    vLogic: 5.0,
    vMinSupply: 4.5,
    adcBits: 10,
    ledPin: 'D13',
    pkg: 'Módulo Nano DIP-30 (Breadboard)',
    boxHalfW: 4,
    description:
      'Placa compacta Arduino Nano (ATmega328P, 5 V, 16 MHz) con 8 entradas analógicas A0–A7 (10-bit), 6 PWM y pines digitales D2–D13.',
    aliases: ['arduino', 'nano', 'v3', 'atmega328p', 'a6', 'a7', 'breadboard'],
    left: [pwrPin('5V'), gndPin(), ...analogPins(8, 'A', 14)],
    right: arduinoDigitalPins([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13], UNO_PWM, 13),
  }),

  makeBoard({
    id: 'mcu_arduino_mega',
    name: 'Arduino Mega 2560',
    shortTitle: 'MEGA 2560',
    family: 'arduino',
    subcategory: 'Arduino',
    manufacturer: 'Arduino (Open Hardware)',
    chip: 'ATmega2560',
    clockLabel: '16 MHz',
    vLogic: 5.0,
    vMinSupply: 4.5,
    adcBits: 10,
    ledPin: 'D13',
    pkg: 'Placa Dev Mega 2560 (256 KB Flash)',
    boxHalfW: 4,
    description:
      'Arduino Mega 2560 de alta capacidad E/S (ATmega2560, 5 V, 16 MHz): canales analógicos A0–A7, 12 salidas PWM en D2–D13 y puertos extendidos D22–D25.',
    aliases: ['arduino', 'mega', '2560', 'atmega2560', 'ramps', 'cnc'],
    left: [pwrPin('5V'), gndPin(), ...analogPins(8, 'A', 54)],
    right: [
      ...arduinoDigitalPins([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13], MEGA_PWM, 13),
      ...arduinoDigitalPins([22, 23, 24, 25], new Set(), 13),
    ],
  }),

  makeBoard({
    id: 'mcu_arduino_leonardo',
    name: 'Arduino Leonardo',
    shortTitle: 'LEONARDO',
    family: 'arduino',
    subcategory: 'Arduino',
    manufacturer: 'Arduino (Open Hardware)',
    chip: 'ATmega32U4',
    clockLabel: '16 MHz',
    vLogic: 5.0,
    vMinSupply: 4.5,
    adcBits: 10,
    ledPin: 'D13',
    pkg: 'Placa Dev ATmega32U4 (USB Nativo)',
    boxHalfW: 4,
    description:
      'Arduino Leonardo con USB HID nativo (ATmega32U4, 5 V, 16 MHz, ADC 10-bit A0–A5, 7 PWM incluyendo D13).',
    aliases: ['arduino', 'leonardo', 'pro micro', 'atmega32u4', 'usb hid'],
    left: [pwrPin('5V'), gndPin(), ...analogPins(6, 'A', 18)],
    right: arduinoDigitalPins([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13], new Set([3, 5, 6, 9, 10, 11, 13]), 13),
  }),

  makeBoard({
    id: 'mcu_arduino_due',
    name: 'Arduino Due (ARM 32-bit)',
    shortTitle: 'ARDUINO DUE',
    family: 'arduino',
    subcategory: 'Arduino',
    manufacturer: 'Arduino (Open Hardware)',
    chip: 'ATSAM3X8E (Cortex-M3)',
    clockLabel: '84 MHz',
    vLogic: 3.3,
    vMinSupply: 3.0,
    adcBits: 12,
    ledPin: 'D13',
    pkg: 'Placa ARM 32-bit 3,3 V (Cortex-M3)',
    boxHalfW: 4,
    description:
      'Arduino Due ARM Cortex-M3 a 84 MHz (lógica estricta 3,3 V): ADC 12-bit (0..4095) en A0–A5, DAC real en DAC0 y 12 canales PWM en D2–D13.',
    aliases: ['arduino', 'due', 'sam3x8e', 'arm', 'cortex-m3', 'dac', '3.3v', '12bit'],
    left: [
      pwrPin('3V3'),
      gndPin(),
      ...analogPins(6, 'A', 54),
      { id: 'DAC0', name: 'DAC0', aliases: ['DAC0', 'DAC'], caps: ['digital', 'analog', 'dac'], num: 66 },
    ],
    right: arduinoDigitalPins([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13], MEGA_PWM, 13),
  }),

  makeBoard({
    id: 'mcu_arduino_pro_mini',
    name: 'Arduino Pro Mini',
    shortTitle: 'PRO MINI',
    family: 'arduino',
    subcategory: 'Arduino',
    manufacturer: 'Arduino / SparkFun (Open Hardware)',
    chip: 'ATmega328P',
    clockLabel: '16 MHz',
    vLogic: 5.0,
    vMinSupply: 4.2,
    adcBits: 10,
    ledPin: 'D13',
    pkg: 'Módulo Mini Embebido 5 V',
    boxHalfW: 4,
    description:
      'Arduino Pro Mini minimalista de bajo consumo (ATmega328P, 5 V, 16 MHz, A0–A5, D2–D13 con PWM).',
    aliases: ['arduino', 'pro mini', 'promini', 'atmega328p', 'bajo consumo'],
    left: [pwrPin('5V'), gndPin(), ...analogPins(6, 'A', 14)],
    right: arduinoDigitalPins([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13], UNO_PWM, 13),
  }),

  // =========================================================================
  // 2. FAMILIA ESPRESSIF ESP32 / ESP8266 (4 placas)
  // =========================================================================
  makeBoard({
    id: 'mcu_esp32',
    name: 'ESP32-WROOM-32 DevKit',
    shortTitle: 'ESP32 WROOM',
    family: 'esp',
    subcategory: 'ESP32 / ESP8266',
    manufacturer: 'Espressif Systems',
    chip: 'ESP32-D0WDQ6 (Dual-Core)',
    clockLabel: '240 MHz',
    vLogic: 3.3,
    vMinSupply: 2.8,
    adcBits: 12,
    ledPin: 'GPIO2',
    pkg: 'Módulo DevKitC WiFi/BLE 3,3 V',
    boxHalfW: 4,
    description:
      'Módulo ESP32-WROOM-32 dual-core 240 MHz (WiFi/BLE, lógica 3,3 V): ADC 12-bit (GPIO32–GPIO35), 2 salidas DAC reales (GPIO25/GPIO26), PWM en GPIOs y LED interno en GPIO2.',
    aliases: ['esp32', 'wroom', 'espressif', 'wifi', 'ble', 'iot', 'dac', 'gpio2', 'devkit'],
    left: [
      pwrPin('3V3'),
      gndPin(),
      { id: 'GPIO34', name: 'GPIO34(ADC)', aliases: ['34', 'A6'], caps: ['digital', 'analog'], num: 34 },
      { id: 'GPIO35', name: 'GPIO35(ADC)', aliases: ['35', 'A7'], caps: ['digital', 'analog'], num: 35 },
      { id: 'GPIO32', name: 'GPIO32(ADC)', aliases: ['32', 'A4'], caps: ['digital', 'analog', 'pwm'], num: 32 },
      { id: 'GPIO33', name: 'GPIO33(ADC)', aliases: ['33', 'A5'], caps: ['digital', 'analog', 'pwm'], num: 33 },
      { id: 'GPIO25', name: 'GPIO25(DAC)', aliases: ['25', 'DAC1'], caps: ['digital', 'analog', 'pwm', 'dac'], num: 25 },
      { id: 'GPIO26', name: 'GPIO26(DAC)', aliases: ['26', 'DAC2'], caps: ['digital', 'analog', 'pwm', 'dac'], num: 26 },
      { id: 'GPIO27', name: 'GPIO27~', aliases: ['27'], caps: ['digital', 'analog', 'pwm'], num: 27 },
      { id: 'GPIO14', name: 'GPIO14~', aliases: ['14'], caps: ['digital', 'analog', 'pwm'], num: 14 },
    ],
    right: [
      { id: 'GPIO2', name: 'GPIO2(LED)', aliases: ['2', 'D2', 'LED_BUILTIN'], caps: ['digital', 'pwm'], num: 2 },
      { id: 'GPIO4', name: 'GPIO4~', aliases: ['4', 'D4'], caps: ['digital', 'analog', 'pwm'], num: 4 },
      { id: 'GPIO5', name: 'GPIO5~', aliases: ['5', 'D5'], caps: ['digital', 'pwm'], num: 5 },
      { id: 'GPIO12', name: 'GPIO12~', aliases: ['12'], caps: ['digital', 'pwm'], num: 12 },
      { id: 'GPIO13', name: 'GPIO13~', aliases: ['13'], caps: ['digital', 'pwm'], num: 13 },
      { id: 'GPIO15', name: 'GPIO15~', aliases: ['15'], caps: ['digital', 'pwm'], num: 15 },
      { id: 'GPIO18', name: 'GPIO18~', aliases: ['18', 'SCK'], caps: ['digital', 'pwm'], num: 18 },
      { id: 'GPIO19', name: 'GPIO19~', aliases: ['19', 'MISO'], caps: ['digital', 'pwm'], num: 19 },
      { id: 'GPIO21', name: 'GPIO21(SDA)', aliases: ['21', 'SDA'], caps: ['digital', 'pwm'], num: 21 },
      { id: 'GPIO22', name: 'GPIO22(SCL)', aliases: ['22', 'SCL'], caps: ['digital', 'pwm'], num: 22 },
    ],
  }),

  makeBoard({
    id: 'mcu_esp32_s3',
    name: 'ESP32-S3 DevKitC',
    shortTitle: 'ESP32-S3',
    family: 'esp',
    subcategory: 'ESP32 / ESP8266',
    manufacturer: 'Espressif Systems',
    chip: 'ESP32-S3 (Xtensa LX7)',
    clockLabel: '240 MHz',
    vLogic: 3.3,
    vMinSupply: 2.8,
    adcBits: 12,
    ledPin: 'GPIO48',
    pkg: 'DevKitC-1 USB OTG / AI Vector',
    boxHalfW: 4,
    description:
      'ESP32-S3 dual-core LX7 a 240 MHz con USB OTG nativo y aceleración vectorial: ADC 12-bit en GPIO1–GPIO8, salidas PWM y LED integrado en GPIO48.',
    aliases: ['esp32-s3', 'esp32s3', 's3', 'espressif', 'usb otg', 'ai', 'wifi'],
    left: [
      pwrPin('3V3'),
      gndPin(),
      ...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({
        id: `GPIO${n}`,
        name: `GPIO${n}(ADC)`,
        aliases: [String(n), `A${n - 1}`],
        caps: ['digital', 'analog', 'pwm'] as McuPinCapability[],
        num: n,
      })),
    ],
    right: [
      { id: 'GPIO48', name: 'GPIO48(LED)', aliases: ['48', 'LED_BUILTIN'], caps: ['digital', 'pwm'], num: 48 },
      ...[9, 10, 11, 12, 13, 14, 15, 16, 17].map((n) => ({
        id: `GPIO${n}`,
        name: `GPIO${n}~`,
        aliases: [String(n)],
        caps: ['digital', 'pwm'] as McuPinCapability[],
        num: n,
      })),
    ],
  }),

  makeBoard({
    id: 'mcu_esp32_c3',
    name: 'ESP32-C3 SuperMini (RISC-V)',
    shortTitle: 'ESP32-C3',
    family: 'esp',
    subcategory: 'ESP32 / ESP8266',
    manufacturer: 'Espressif Systems',
    chip: 'ESP32-C3 (RISC-V 32-bit)',
    clockLabel: '160 MHz',
    vLogic: 3.3,
    vMinSupply: 2.8,
    adcBits: 12,
    ledPin: 'GPIO8',
    pkg: 'Módulo SuperMini RISC-V 16-Pin',
    boxHalfW: 4,
    description:
      'Placa ultracompacta ESP32-C3 RISC-V 160 MHz con WiFi/BLE 5.0 (3,3 V): ADC 12-bit en GPIO0–GPIO4, PWM y LED integrado en GPIO8.',
    aliases: ['esp32-c3', 'esp32c3', 'c3', 'riscv', 'supermini', 'espressif'],
    left: [
      pwrPin('3V3'),
      gndPin(),
      ...[0, 1, 2, 3, 4].map((n) => ({
        id: `GPIO${n}`,
        name: `GPIO${n}(ADC)`,
        aliases: [String(n), `A${n}`],
        caps: ['digital', 'analog', 'pwm'] as McuPinCapability[],
        num: n,
      })),
    ],
    right: [
      { id: 'GPIO8', name: 'GPIO8(LED)', aliases: ['8', 'LED_BUILTIN'], caps: ['digital', 'pwm'], num: 8 },
      ...[5, 6, 7, 9, 10].map((n) => ({
        id: `GPIO${n}`,
        name: `GPIO${n}~`,
        aliases: [String(n)],
        caps: ['digital', 'pwm'] as McuPinCapability[],
        num: n,
      })),
    ],
  }),

  makeBoard({
    id: 'mcu_esp8266',
    name: 'ESP8266 NodeMCU v3',
    shortTitle: 'ESP8266 NodeMCU',
    family: 'esp',
    subcategory: 'ESP32 / ESP8266',
    manufacturer: 'Espressif Systems',
    chip: 'ESP8266EX',
    clockLabel: '80 MHz',
    vLogic: 3.3,
    vMinSupply: 2.8,
    adcBits: 10,
    ledPin: 'D4',
    pkg: 'Placa NodeMCU LoLin / CP2102',
    boxHalfW: 4,
    description:
      'Placa WiFi ESP8266 NodeMCU (3,3 V, 80 MHz): entrada analógica A0 (10-bit), pines digitales/PWM D0–D8 mapeados a GPIO16/5/4/0/2/14/12/13/15 y LED en D4.',
    aliases: ['esp8266', 'nodemcu', 'wemos', 'd1 mini', 'wifi', 'espressif', 'iot'],
    left: [
      pwrPin('3V3'),
      gndPin(),
      { id: 'A0', name: 'A0(ADC)', aliases: ['A0', '17'], caps: ['analog'], num: 17 },
      { id: 'D0', name: 'D0(GP16)', aliases: ['D0', 'GPIO16', '16'], caps: ['digital'], num: 16 },
      { id: 'D1', name: 'D1(SCL)~', aliases: ['D1', 'GPIO5', '5'], caps: ['digital', 'pwm'], num: 5 },
      { id: 'D2', name: 'D2(SDA)~', aliases: ['D2', 'GPIO4', '4'], caps: ['digital', 'pwm'], num: 4 },
    ],
    right: [
      { id: 'D3', name: 'D3(GP0)~', aliases: ['D3', 'GPIO0', '0'], caps: ['digital', 'pwm'], num: 0 },
      { id: 'D4', name: 'D4(LED)~', aliases: ['D4', 'GPIO2', '2', 'LED_BUILTIN'], caps: ['digital', 'pwm'], num: 2 },
      { id: 'D5', name: 'D5(SCK)~', aliases: ['D5', 'GPIO14', '14'], caps: ['digital', 'pwm'], num: 14 },
      { id: 'D6', name: 'D6(MISO)~', aliases: ['D6', 'GPIO12', '12'], caps: ['digital', 'pwm'], num: 12 },
      { id: 'D7', name: 'D7(MOSI)~', aliases: ['D7', 'GPIO13', '13'], caps: ['digital', 'pwm'], num: 13 },
      { id: 'D8', name: 'D8(CS)~', aliases: ['D8', 'GPIO15', '15'], caps: ['digital', 'pwm'], num: 15 },
    ],
  }),

  // =========================================================================
  // 3. FAMILIA STM32 ARM CORTEX-M (3 placas)
  // =========================================================================
  makeBoard({
    id: 'mcu_stm32f103',
    name: 'STM32F103C8 (Blue Pill)',
    shortTitle: 'STM32 BLUE PILL',
    family: 'stm32',
    subcategory: 'STM32 (ARM Cortex-M)',
    manufacturer: 'STMicroelectronics',
    chip: 'STM32F103C8T6 (Cortex-M3)',
    clockLabel: '72 MHz',
    vLogic: 3.3,
    vMinSupply: 2.7,
    adcBits: 12,
    ledPin: 'PC13',
    pkg: 'Módulo Blue Pill DIP-40 (3,3 V)',
    boxHalfW: 4,
    description:
      'Placa STM32F103C8T6 Blue Pill ARM Cortex-M3 a 72 MHz (lógica 3,3 V): ADC 12-bit en PA0–PA7, timers PWM en PA0–PA3/PA6–PA7/PB0–PB1 y LED integrado en PC13.',
    aliases: ['stm32', 'stm32f103', 'blue pill', 'bluepill', 'cortex-m3', 'arm', 'pc13', 'stmicro'],
    left: [
      pwrPin('3V3'),
      gndPin(),
      ...[0, 1, 2, 3, 4, 5, 6, 7].map((n) => ({
        id: `PA${n}`,
        name: `PA${n}${[0, 1, 2, 3, 6, 7].includes(n) ? '(ADC/PWM)' : '(ADC)'}`,
        aliases: [`PA${n}`, `A${n}`, String(n)],
        caps: ([0, 1, 2, 3, 6, 7].includes(n)
          ? ['digital', 'analog', 'pwm']
          : ['digital', 'analog']) as McuPinCapability[],
        num: n,
      })),
    ],
    right: [
      { id: 'PC13', name: 'PC13(LED)', aliases: ['PC13', 'LED_BUILTIN', '32'], caps: ['digital'], num: 32 },
      { id: 'PB0', name: 'PB0(PWM)', aliases: ['PB0', '16'], caps: ['digital', 'analog', 'pwm'], num: 16 },
      { id: 'PB1', name: 'PB1(PWM)', aliases: ['PB1', '17'], caps: ['digital', 'analog', 'pwm'], num: 17 },
      { id: 'PB10', name: 'PB10(TX3)', aliases: ['PB10', '26'], caps: ['digital', 'pwm'], num: 26 },
      { id: 'PB11', name: 'PB11(RX3)', aliases: ['PB11', '27'], caps: ['digital', 'pwm'], num: 27 },
      { id: 'PB12', name: 'PB12(NSS)', aliases: ['PB12', '28'], caps: ['digital'], num: 28 },
      { id: 'PB13', name: 'PB13(SCK)', aliases: ['PB13', '29'], caps: ['digital'], num: 29 },
      { id: 'PB14', name: 'PB14(MISO)', aliases: ['PB14', '30'], caps: ['digital'], num: 30 },
      { id: 'PB15', name: 'PB15(MOSI)', aliases: ['PB15', '31'], caps: ['digital'], num: 31 },
      { id: 'PA8', name: 'PA8(PWM)', aliases: ['PA8', '8'], caps: ['digital', 'pwm'], num: 8 },
    ],
  }),

  makeBoard({
    id: 'mcu_stm32f401',
    name: 'STM32F401CC (Black Pill)',
    shortTitle: 'STM32 BLACK PILL',
    family: 'stm32',
    subcategory: 'STM32 (ARM Cortex-M)',
    manufacturer: 'STMicroelectronics',
    chip: 'STM32F401CCU6 (Cortex-M4F)',
    clockLabel: '84 MHz',
    vLogic: 3.3,
    vMinSupply: 2.7,
    adcBits: 12,
    ledPin: 'PC13',
    pkg: 'Módulo Black Pill USB-C (Cortex-M4F)',
    boxHalfW: 4,
    description:
      'Placa STM32F401CC Black Pill con FPU (Cortex-M4F, 84 MHz, 3,3 V): ADC 12-bit en PA0–PA7, PWM de alta resolución y LED en PC13.',
    aliases: ['stm32', 'stm32f401', 'stm32f411', 'black pill', 'blackpill', 'cortex-m4', 'fpu'],
    left: [
      pwrPin('3V3'),
      gndPin(),
      ...[0, 1, 2, 3, 4, 5, 6, 7].map((n) => ({
        id: `PA${n}`,
        name: `PA${n}(ADC)`,
        aliases: [`PA${n}`, `A${n}`, String(n)],
        caps: ['digital', 'analog', 'pwm'] as McuPinCapability[],
        num: n,
      })),
    ],
    right: [
      { id: 'PC13', name: 'PC13(LED)', aliases: ['PC13', 'LED_BUILTIN', '32'], caps: ['digital'], num: 32 },
      { id: 'PB0', name: 'PB0~', aliases: ['PB0', '16'], caps: ['digital', 'analog', 'pwm'], num: 16 },
      { id: 'PB1', name: 'PB1~', aliases: ['PB1', '17'], caps: ['digital', 'analog', 'pwm'], num: 17 },
      { id: 'PB6', name: 'PB6(SCL)~', aliases: ['PB6', '22'], caps: ['digital', 'pwm'], num: 22 },
      { id: 'PB7', name: 'PB7(SDA)~', aliases: ['PB7', '23'], caps: ['digital', 'pwm'], num: 23 },
      { id: 'PB8', name: 'PB8~', aliases: ['PB8', '24'], caps: ['digital', 'pwm'], num: 24 },
      { id: 'PB9', name: 'PB9~', aliases: ['PB9', '25'], caps: ['digital', 'pwm'], num: 25 },
      { id: 'PB10', name: 'PB10~', aliases: ['PB10', '26'], caps: ['digital', 'pwm'], num: 26 },
      { id: 'PA8', name: 'PA8~', aliases: ['PA8', '8'], caps: ['digital', 'pwm'], num: 8 },
    ],
  }),

  makeBoard({
    id: 'mcu_stm32_nucleo_f446',
    name: 'STM32 Nucleo-F446RE',
    shortTitle: 'NUCLEO-F446RE',
    family: 'stm32',
    subcategory: 'STM32 (ARM Cortex-M)',
    manufacturer: 'STMicroelectronics',
    chip: 'STM32F446RET6 (Cortex-M4)',
    clockLabel: '180 MHz',
    vLogic: 3.3,
    vMinSupply: 2.7,
    adcBits: 12,
    ledPin: 'D13',
    pkg: 'Placa Nucleo-64 (Headers Arduino + ST-LINK)',
    boxHalfW: 4,
    description:
      'Placa STM32 Nucleo-F446RE ARM Cortex-M4 a 180 MHz (3,3 V) con headers compatibles Arduino (A0–A5, D2–D13), ADC 12-bit y salidas DAC en PA4/PA5.',
    aliases: ['stm32', 'nucleo', 'f446re', 'cortex-m4', 'stmicro', 'dac', '180mhz'],
    left: [
      pwrPin('3V3'),
      gndPin(),
      ...analogPins(6, 'A', 14),
      { id: 'PA4', name: 'PA4(DAC1)', aliases: ['PA4', 'DAC1'], caps: ['digital', 'analog', 'dac'], num: 30 },
      { id: 'PA5', name: 'PA5(DAC2)', aliases: ['PA5', 'DAC2'], caps: ['digital', 'analog', 'dac'], num: 31 },
    ],
    right: arduinoDigitalPins([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13], MEGA_PWM, 13),
  }),

  // =========================================================================
  // 4. RASPBERRY PI PICO Y MICROCONTROLADORES CLÁSICOS (5 dispositivos)
  // =========================================================================
  makeBoard({
    id: 'mcu_rp2040_pico',
    name: 'Raspberry Pi Pico (RP2040)',
    shortTitle: 'RPi PICO RP2040',
    family: 'rp2040',
    subcategory: 'Raspberry Pi Pico / Otros MCU',
    manufacturer: 'Raspberry Pi',
    chip: 'RP2040 (Dual Cortex-M0+)',
    clockLabel: '133 MHz',
    vLogic: 3.3,
    vMinSupply: 2.7,
    adcBits: 12,
    ledPin: 'GP25',
    pkg: 'Placa Pico DIP-40 (RP2040)',
    boxHalfW: 4,
    description:
      'Raspberry Pi Pico con RP2040 dual-core Cortex-M0+ a 133 MHz (3,3 V): PWM hardware en todos los GPIO, ADC 12-bit en GP26/GP27/GP28 y LED integrado en GP25.',
    aliases: ['pico', 'rp2040', 'raspberry pi', 'pico w', 'cortex-m0', 'gp25'],
    left: [
      pwrPin('3V3'),
      gndPin(),
      ...[0, 1, 2, 3, 4, 5, 6, 7].map((n) => ({
        id: `GP${n}`,
        name: `GP${n}~`,
        aliases: [`GP${n}`, `D${n}`, String(n)],
        caps: ['digital', 'pwm'] as McuPinCapability[],
        num: n,
      })),
    ],
    right: [
      { id: 'GP25', name: 'GP25(LED)', aliases: ['GP25', 'LED_BUILTIN', '25'], caps: ['digital', 'pwm'], num: 25 },
      { id: 'GP26', name: 'GP26(A0)', aliases: ['GP26', 'A0', '26'], caps: ['digital', 'analog', 'pwm'], num: 26 },
      { id: 'GP27', name: 'GP27(A1)', aliases: ['GP27', 'A1', '27'], caps: ['digital', 'analog', 'pwm'], num: 27 },
      { id: 'GP28', name: 'GP28(A2)', aliases: ['GP28', 'A2', '28'], caps: ['digital', 'analog', 'pwm'], num: 28 },
      ...[10, 11, 12, 13, 14, 15].map((n) => ({
        id: `GP${n}`,
        name: `GP${n}~`,
        aliases: [`GP${n}`, String(n)],
        caps: ['digital', 'pwm'] as McuPinCapability[],
        num: n,
      })),
    ],
  }),

  makeBoard({
    id: 'mcu_attiny85',
    name: 'ATtiny85 (DIP-8 AVR)',
    shortTitle: 'ATTINY85',
    family: 'avr',
    subcategory: 'Raspberry Pi Pico / Otros MCU',
    manufacturer: 'Microchip / Atmel',
    chip: 'ATtiny85-20PU',
    clockLabel: '8 MHz',
    vLogic: 5.0,
    vMinSupply: 2.7,
    adcBits: 10,
    ledPin: 'PB0',
    pkg: 'DIP-8 / SOIC-8',
    boxHalfW: 3,
    description:
      'Microcontrolador AVR compacto DIP-8 de 8 KB Flash (5 V, 8 MHz): 5 GPIO utilizables (PB0–PB4), 2 PWM (PB0/PB1) y ADC 10-bit (PB2/PB3/PB4).',
    aliases: ['attiny', 'attiny85', 'digispark', 'avr', 'dip8', 'microchip'],
    left: [
      pwrPin('VCC'),
      gndPin(),
      { id: 'PB3', name: 'PB3(A3)', aliases: ['PB3', 'A3', '3'], caps: ['digital', 'analog'], num: 3 },
      { id: 'PB4', name: 'PB4(A2)', aliases: ['PB4', 'A2', '4'], caps: ['digital', 'analog'], num: 4 },
    ],
    right: [
      { id: 'PB0', name: 'PB0(PWM)', aliases: ['PB0', '0', 'D0', 'LED_BUILTIN'], caps: ['digital', 'pwm'], num: 0 },
      { id: 'PB1', name: 'PB1(PWM)', aliases: ['PB1', '1', 'D1'], caps: ['digital', 'pwm'], num: 1 },
      { id: 'PB2', name: 'PB2(A1)', aliases: ['PB2', 'A1', '2', 'D2'], caps: ['digital', 'analog'], num: 2 },
      { id: 'PB5', name: 'PB5(RST)', aliases: ['PB5', 'RESET', '5'], caps: ['digital', 'analog'], num: 5 },
    ],
  }),

  makeBoard({
    id: 'mcu_atmega328',
    name: 'ATmega328P (Chip AVR DIP-28)',
    shortTitle: 'ATMEGA328P',
    family: 'avr',
    subcategory: 'Raspberry Pi Pico / Otros MCU',
    manufacturer: 'Microchip / Atmel',
    chip: 'ATmega328P-PU',
    clockLabel: '16 MHz',
    vLogic: 5.0,
    vMinSupply: 4.5,
    adcBits: 10,
    ledPin: 'PB5',
    pkg: 'DIP-28 (Bare Chip)',
    boxHalfW: 4,
    description:
      'Microcontrolador AVR ATmega328P en cápsula DIP-28 (5 V, 16 MHz): puertos PB0–PB5, PC0–PC5 (ADC0–ADC5) y PD2–PD7.',
    aliases: ['atmega328', 'atmega328p', 'avr', 'dip28', 'microchip', 'arduino'],
    left: [
      pwrPin('VCC'),
      gndPin(),
      ...[0, 1, 2, 3, 4, 5].map((n) => ({
        id: `PC${n}`,
        name: `PC${n}(ADC${n})`,
        aliases: [`PC${n}`, `A${n}`, String(14 + n)],
        caps: ['digital', 'analog'] as McuPinCapability[],
        num: 14 + n,
      })),
    ],
    right: [
      ...[2, 3, 4, 5, 6, 7].map((n) => ({
        id: `PD${n}`,
        name: `PD${n}${[3, 5, 6].includes(n) ? '~' : ''}`,
        aliases: [`PD${n}`, `D${n}`, String(n)],
        caps: ([3, 5, 6].includes(n) ? ['digital', 'pwm'] : ['digital']) as McuPinCapability[],
        num: n,
      })),
      ...[0, 1, 2, 3, 4, 5].map((n) => {
        const dNum = 8 + n;
        const aliases = [`PB${n}`, `D${dNum}`, String(dNum)];
        if (n === 5) aliases.push('LED_BUILTIN');
        return {
          id: `PB${n}`,
          name: `PB${n}${[1, 2, 3].includes(n) ? '~' : ''}`,
          aliases,
          caps: ([1, 2, 3].includes(n) ? ['digital', 'pwm'] : ['digital']) as McuPinCapability[],
          num: dNum,
        };
      }),
    ],
  }),

  makeBoard({
    id: 'mcu_pic16f877',
    name: 'PIC16F877A (Microchip 8-bit)',
    shortTitle: 'PIC16F877A',
    family: 'pic',
    subcategory: 'Raspberry Pi Pico / Otros MCU',
    manufacturer: 'Microchip',
    chip: 'PIC16F877A-I/P',
    clockLabel: '20 MHz',
    vLogic: 5.0,
    vMinSupply: 4.0,
    adcBits: 10,
    ledPin: 'RB0',
    pkg: 'DIP-40 (Microchip PIC)',
    boxHalfW: 4,
    description:
      'Microcontrolador clásico Microchip PIC16F877A (5 V, 20 MHz): canales analógicos AN0–AN3 (RA0–RA3), puertos digitales RB0–RB7, PWM CCP1 (RC2) y RD0–RD3.',
    aliases: ['pic', 'pic16f877', 'pic16f877a', 'microchip', 'dip40', 'ccp1'],
    left: [
      pwrPin('VDD'),
      gndPin('VSS'),
      ...[0, 1, 2, 3].map((n) => ({
        id: `RA${n}`,
        name: `RA${n}(AN${n})`,
        aliases: [`RA${n}`, `AN${n}`, `A${n}`, String(n)],
        caps: ['digital', 'analog'] as McuPinCapability[],
        num: n,
      })),
      ...[0, 1, 2, 3].map((n) => ({
        id: `RD${n}`,
        name: `RD${n}`,
        aliases: [`RD${n}`, String(20 + n)],
        caps: ['digital'] as McuPinCapability[],
        num: 20 + n,
      })),
    ],
    right: [
      { id: 'RB0', name: 'RB0(LED)', aliases: ['RB0', 'LED_BUILTIN', '8'], caps: ['digital'], num: 8 },
      ...[1, 2, 3, 4, 5, 6, 7].map((n) => ({
        id: `RB${n}`,
        name: `RB${n}`,
        aliases: [`RB${n}`, String(8 + n)],
        caps: ['digital'] as McuPinCapability[],
        num: 8 + n,
      })),
      { id: 'RC2', name: 'RC2(CCP1)~', aliases: ['RC2', 'CCP1', '18'], caps: ['digital', 'pwm'], num: 18 },
      { id: 'RC1', name: 'RC1(CCP2)~', aliases: ['RC1', 'CCP2', '17'], caps: ['digital', 'pwm'], num: 17 },
    ],
  }),

  makeBoard({
    id: 'mcu_8051',
    name: 'AT89C51 / 8051 (MCS-51)',
    shortTitle: 'AT89C51 (8051)',
    family: 'mcs51',
    subcategory: 'Raspberry Pi Pico / Otros MCU',
    manufacturer: 'Microchip / Intel MCS-51',
    chip: 'AT89C51-24PU',
    clockLabel: '12 MHz',
    vLogic: 5.0,
    vMinSupply: 4.5,
    adcBits: 10,
    ledPin: 'P1.0',
    pkg: 'DIP-40 (Arquitectura 8051)',
    boxHalfW: 4,
    description:
      'Microcontrolador clásico arquitectura MCS-51 AT89C51 (5 V, 12 MHz): puertos P0.0–P0.3, P1.0–P1.7 y P2.0–P2.3.',
    aliases: ['8051', 'at89c51', 'at89s52', 'mcs-51', 'dip40'],
    left: [
      pwrPin('VCC'),
      gndPin(),
      ...[0, 1, 2, 3].map((n) => ({
        id: `P0.${n}`,
        name: `P0.${n}`,
        aliases: [`P0.${n}`, `P0_${n}`, String(n)],
        caps: ['digital'] as McuPinCapability[],
        num: n,
      })),
      ...[0, 1, 2, 3].map((n) => ({
        id: `P2.${n}`,
        name: `P2.${n}`,
        aliases: [`P2.${n}`, `P2_${n}`, String(16 + n)],
        caps: ['digital'] as McuPinCapability[],
        num: 16 + n,
      })),
    ],
    right: [0, 1, 2, 3, 4, 5, 6, 7].map((n) => {
      const aliases = [`P1.${n}`, `P1_${n}`, String(8 + n)];
      if (n === 0) aliases.push('LED_BUILTIN');
      return {
        id: `P1.${n}`,
        name: n === 0 ? 'P1.0(LED)' : `P1.${n}`,
        aliases,
        caps: ['digital'] as McuPinCapability[],
        num: 8 + n,
      };
    }),
  }),
];

const BOARD_MAP = new Map<string, McuBoardSpec>(MCU_BOARDS.map((b) => [b.id, b]));

export function getMcuBoardSpec(defId: string): McuBoardSpec | undefined {
  return BOARD_MAP.get(defId);
}

export function buildMcuPinDefs(spec: McuBoardSpec): PinDef[] {
  return spec.pins.map((p) => ({
    id: p.id,
    name: p.name,
    x: p.side === 'left' ? -(spec.boxHalfW + 1) : spec.boxHalfW + 1,
    y: p.y,
    type: p.caps.includes('power')
      ? 'power'
      : p.caps.includes('ground')
        ? 'ground'
        : 'bidirectional',
  }));
}

export function resolveMcuPinId(
  spec: McuBoardSpec,
  rawPin: string | number | boolean
): string | null {
  const clean = String(rawPin).trim().toUpperCase().replace(/^"|"$/g, '');
  if (!clean) return null;
  if (clean === 'LED_BUILTIN') return spec.ledPin;

  for (const pin of spec.pins) {
    if (pin.id.toUpperCase() === clean) return pin.id;
    if (pin.num !== undefined && String(pin.num) === clean) return pin.id;
    for (const al of pin.aliases) {
      if (al.toUpperCase() === clean) return pin.id;
    }
  }
  return null;
}
