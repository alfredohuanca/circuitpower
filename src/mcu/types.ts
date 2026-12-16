/**
 * Tipos del ecosistema de Microcontroladores y Placas de Desarrollo de CircuitMay
 * (Arduino, ESP32/ESP8266, STM32, Raspberry Pi Pico RP2040, AVR, PIC y 8051).
 * Libre de dependencias DOM, React o Node para ejecutarse limpio dentro del Web Worker.
 */

export type McuFamily = 'arduino' | 'esp' | 'stm32' | 'rp2040' | 'avr' | 'pic' | 'mcs51';

export type McuPinCapability = 'power' | 'ground' | 'digital' | 'analog' | 'pwm' | 'dac';

export interface McuPinConfig {
  id: string;
  name: string;
  aliases: string[];
  side: 'left' | 'right';
  y: number;
  caps: McuPinCapability[];
  num?: number;
}

export interface McuBoardSpec {
  id: string;
  name: string;
  shortTitle: string;
  family: McuFamily;
  subcategory: string;
  manufacturer: string;
  chip: string;
  clockLabel: string;
  vLogic: 3.3 | 5.0;
  vMinSupply: number;
  adcBits: 10 | 12;
  ledPin: string;
  pkg: string;
  description: string;
  aliases: string[];
  boxHalfW: number;
  boxHalfH: number;
  pins: McuPinConfig[];
  defaultSketch?: string;
}

export type McuPinMode = 'INPUT' | 'INPUT_PULLUP' | 'OUTPUT' | 'PWM' | 'DAC';

export interface McuRuntimeState {
  powered: boolean;
  vLogic: number;
  pinModes: Record<string, McuPinMode>;
  pinOutDigital: Record<string, boolean>;
  pinOutPwm: Record<string, number>;
  pinOutDac: Record<string, number>;
  pinInVolt: Record<string, number>;
  pinInDigital: Record<string, boolean>;
  pinInAdc: Record<string, number>;
  serialLog: string[];
  serialPartial: string;
  simTimeMs: number;
  waitUntilMs: number;
  setupDone: boolean;
  loopCount: number;
  loopStmtIdx: number;
  lastSource: string;
  compileError: string;
  compiledProgram: unknown;
  globals: Record<string, number | boolean | string>;
  pwmFreqHz: number;
  lastResetNonce: number;
}
