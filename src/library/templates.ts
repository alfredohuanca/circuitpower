/**
 * Plantillas de pines y parámetros compartidos por la biblioteca de componentes.
 * Todas las coordenadas de pines están en unidades enteras de rejilla (1 u = 20 px).
 */

import type { ParamDef, PinDef } from '../core/types';

export const PINS_2H: PinDef[] = [
  { id: '1', name: '1', x: -2, y: 0, type: 'passive' },
  { id: '2', name: '2', x: 2, y: 0, type: 'passive' },
];

export const PINS_2H_POLAR: PinDef[] = [
  { id: '1', name: 'A', x: -2, y: 0, type: 'passive' },
  { id: '2', name: 'K', x: 2, y: 0, type: 'passive' },
];

export const PINS_2V_SRC: PinDef[] = [
  { id: '1', name: '+', x: 0, y: -2, type: 'power' },
  { id: '2', name: '-', x: 0, y: 2, type: 'power' },
];

export const PINS_3PHASE_SRC: PinDef[] = [
  { id: '1', name: 'L1', x: 2, y: -2, type: 'power' },
  { id: '2', name: 'L2', x: 2, y: 0, type: 'power' },
  { id: '3', name: 'L3', x: 2, y: 2, type: 'power' },
  { id: '4', name: 'N', x: -2, y: 0, type: 'ground' },
];

export const PINS_POT: PinDef[] = [
  { id: '1', name: '1', x: -2, y: 0, type: 'passive' },
  { id: '2', name: '2', x: 2, y: 0, type: 'passive' },
  { id: '3', name: 'W', x: 0, y: -2, type: 'passive' },
];

export const PINS_SPDT: PinDef[] = [
  { id: '1', name: 'COM', x: -2, y: 0, type: 'passive' },
  { id: '2', name: 'NO', x: 2, y: -1, type: 'passive' },
  { id: '3', name: 'NC', x: 2, y: 1, type: 'passive' },
];

export const PINS_4_QUAD: PinDef[] = [
  { id: '1', name: 'P1', x: -2, y: -1, type: 'passive' },
  { id: '2', name: 'P2', x: -2, y: 1, type: 'passive' },
  { id: '3', name: 'S1', x: 2, y: -1, type: 'passive' },
  { id: '4', name: 'S2', x: 2, y: 1, type: 'passive' },
];

export const PINS_BRIDGE_RECT: PinDef[] = [
  { id: '1', name: 'AC1', x: -2, y: -1, type: 'passive' },
  { id: '2', name: 'AC2', x: -2, y: 1, type: 'passive' },
  { id: '3', name: '+', x: 2, y: -1, type: 'output' },
  { id: '4', name: '-', x: 2, y: 1, type: 'output' },
];

export const PINS_3_TRANSISTOR: PinDef[] = [
  { id: '1', name: 'B/G', x: -2, y: 0, type: 'input' },
  { id: '2', name: 'C/D', x: 1, y: -2, type: 'passive' },
  { id: '3', name: 'E/S', x: 1, y: 2, type: 'passive' },
];

export const PINS_IGBT_HB: PinDef[] = [
  { id: '1', name: 'DC+', x: 0, y: -3, type: 'power' },
  { id: '2', name: 'DC-', x: 0, y: 3, type: 'power' },
  { id: '3', name: 'OUT', x: 3, y: 0, type: 'output' },
  { id: '4', name: 'GH', x: -3, y: -2, type: 'input' },
  { id: '5', name: 'GL', x: -3, y: 2, type: 'input' },
];

export const PINS_IGBT_3PH: PinDef[] = [
  { id: '1', name: 'DC+', x: 0, y: -4, type: 'power' },
  { id: '2', name: 'DC-', x: 0, y: 4, type: 'power' },
  { id: '3', name: 'U', x: 4, y: -2, type: 'output' },
  { id: '4', name: 'V', x: 4, y: 0, type: 'output' },
  { id: '5', name: 'W', x: 4, y: 2, type: 'output' },
  { id: '6', name: 'GH_U', x: -4, y: -3, type: 'input' },
  { id: '7', name: 'GL_U', x: -4, y: -2, type: 'input' },
  { id: '8', name: 'GH_V', x: -4, y: -1, type: 'input' },
  { id: '9', name: 'GL_V', x: -4, y: 0, type: 'input' },
  { id: '10', name: 'GH_W', x: -4, y: 1, type: 'input' },
  { id: '11', name: 'GL_W', x: -4, y: 2, type: 'input' },
];

export const PINS_OPAMP: PinDef[] = [
  { id: '1', name: '+', x: -2, y: -1, type: 'input' },
  { id: '2', name: '-', x: -2, y: 1, type: 'input' },
  { id: '3', name: 'OUT', x: 2, y: 0, type: 'output' },
];

export const PINS_REGULATOR: PinDef[] = [
  { id: '1', name: 'IN', x: -2, y: 0, type: 'input' },
  { id: '2', name: 'OUT', x: 2, y: 0, type: 'output' },
  { id: '3', name: 'GND', x: 0, y: 2, type: 'ground' },
];

export const PINS_555: PinDef[] = [
  { id: '1', name: 'TRIG', x: -2, y: -1, type: 'input' },
  { id: '2', name: 'THR', x: -2, y: 1, type: 'input' },
  { id: '3', name: 'OUT', x: 2, y: 0, type: 'output' },
  { id: '4', name: 'VCC', x: 0, y: -2, type: 'power' },
  { id: '5', name: 'GND', x: 0, y: 2, type: 'ground' },
];

export const PINS_RELAY: PinDef[] = [
  { id: '1', name: 'A1', x: -2, y: -1, type: 'passive' },
  { id: '2', name: 'A2', x: -2, y: 1, type: 'passive' },
  { id: '3', name: 'COM', x: 2, y: 0, type: 'passive' },
  { id: '4', name: 'NO', x: 2, y: -2, type: 'passive' },
  { id: '5', name: 'NC', x: 2, y: 2, type: 'passive' },
];

export const PINS_CONTACTOR: PinDef[] = [
  { id: '1', name: 'A1', x: -3, y: -2, type: 'passive' },
  { id: '2', name: 'A2', x: -3, y: 2, type: 'passive' },
  { id: '3', name: 'L1', x: -1, y: -2, type: 'passive' },
  { id: '4', name: 'T1', x: -1, y: 2, type: 'passive' },
  { id: '5', name: 'L2', x: 1, y: -2, type: 'passive' },
  { id: '6', name: 'T2', x: 1, y: 2, type: 'passive' },
  { id: '7', name: 'L3', x: 3, y: -2, type: 'passive' },
  { id: '8', name: 'T3', x: 3, y: 2, type: 'passive' },
];

export const PINS_GATE_2: PinDef[] = [
  { id: '1', name: 'A', x: -2, y: -1, type: 'input' },
  { id: '2', name: 'B', x: -2, y: 1, type: 'input' },
  { id: '3', name: 'Y', x: 2, y: 0, type: 'output' },
];

export const PINS_GATE_1: PinDef[] = [
  { id: '1', name: 'A', x: -2, y: 0, type: 'input' },
  { id: '2', name: 'Y', x: 2, y: 0, type: 'output' },
];

export const PINS_FF_D: PinDef[] = [
  { id: '1', name: 'D', x: -2, y: -1, type: 'input' },
  { id: '2', name: 'CLK', x: -2, y: 1, type: 'input' },
  { id: '3', name: 'Q', x: 2, y: -1, type: 'output' },
  { id: '4', name: 'Q#', x: 2, y: 1, type: 'output' },
];

export const PINS_FF_JK: PinDef[] = [
  { id: '1', name: 'J', x: -2, y: -1, type: 'input' },
  { id: '2', name: 'CLK', x: -2, y: 0, type: 'input' },
  { id: '3', name: 'K', x: -2, y: 1, type: 'input' },
  { id: '4', name: 'Q', x: 2, y: -1, type: 'output' },
  { id: '5', name: 'Q#', x: 2, y: 1, type: 'output' },
];

export const PINS_COUNTER_4: PinDef[] = [
  { id: '1', name: 'CLK', x: -2, y: -1, type: 'input' },
  { id: '2', name: 'RST', x: -2, y: 1, type: 'input' },
  { id: '3', name: 'Q0', x: 2, y: -2, type: 'output' },
  { id: '4', name: 'Q1', x: 2, y: -1, type: 'output' },
  { id: '5', name: 'Q2', x: 2, y: 1, type: 'output' },
  { id: '6', name: 'Q3', x: 2, y: 2, type: 'output' },
];

export const PINS_7SEG: PinDef[] = [
  { id: '1', name: 'D0', x: -2, y: -2, type: 'input' },
  { id: '2', name: 'D1', x: -2, y: -1, type: 'input' },
  { id: '3', name: 'D2', x: -2, y: 1, type: 'input' },
  { id: '4', name: 'D3', x: -2, y: 2, type: 'input' },
];

export const PINS_1_PIN: PinDef[] = [{ id: '1', name: '1', x: 0, y: 0, type: 'passive' }];
export const PINS_LOGIC_IN: PinDef[] = [{ id: '1', name: 'OUT', x: 1, y: 0, type: 'output' }];
export const PINS_LOGIC_PROBE: PinDef[] = [{ id: '1', name: 'IN', x: -1, y: 0, type: 'input' }];
/** Transmisor industrial de 2 hilos (M12, esquema IEC tipo -3B10): Pin 1 = L+ (+24VDC), Pin 2 = OUT (4–20 mA) */
export const PINS_SENSOR_2W: PinDef[] = [
  { id: '1', name: '1 (L+)', x: 1, y: 2, type: 'power' },
  { id: '2', name: '2 (OUT)', x: -1, y: 2, type: 'output' },
];

/** Transmisor analógico de 3 hilos (0,2–4,8 V): V+, OUT, GND */
export const PINS_SENSOR_3W: PinDef[] = [
  { id: '1', name: 'V+', x: 0, y: -2, type: 'power' },
  { id: '2', name: 'OUT', x: 2, y: 0, type: 'output' },
  { id: '3', name: 'GND', x: 0, y: 2, type: 'ground' },
];

/** Válvula solenoide hidráulica (2 terminales verticales) */
export const PINS_VALVE_2V: PinDef[] = [
  { id: '1', name: '+', x: 0, y: -2, type: 'passive' },
  { id: '2', name: '-', x: 0, y: 2, type: 'passive' },
];

/** Controlador industrial/móvil multipropósito (9 canales representativos IEC) */
export const PINS_INDUSTRIAL_CTRL: PinDef[] = [
  { id: '1', name: 'V+', x: 0, y: -5, type: 'power' },
  { id: '2', name: 'GND', x: 0, y: 5, type: 'ground' },
  { id: '3', name: 'AI_mA', x: -5, y: -3, type: 'input' },
  { id: '4', name: 'AI_V', x: -5, y: -1, type: 'input' },
  { id: '5', name: 'IN_PWM', x: -5, y: 1, type: 'input' },
  { id: '6', name: 'IN_FRQ', x: -5, y: 3, type: 'input' },
  { id: '7', name: 'VREF', x: 5, y: -3, type: 'power' },
  { id: '8', name: 'DO_ON', x: 5, y: 0, type: 'output' },
  { id: '9', name: 'PWM_P', x: 5, y: 3, type: 'output' },
];

export const PARAMS_RESISTOR = (defR = 1000): ParamDef[] => [
  { key: 'resistance', label: 'Resistencia', type: 'number', defaultValue: defR, unit: 'Ω', min: 1e-4 },
];

export const PARAMS_CAPACITOR = (defC = 1e-6): ParamDef[] => [
  { key: 'capacitance', label: 'Capacitancia', type: 'number', defaultValue: defC, unit: 'F', min: 1e-15 },
  { key: 'initialVoltage', label: 'Voltaje inicial', type: 'number', defaultValue: 0, unit: 'V', advanced: true },
];

export const PARAMS_INDUCTOR = (defL = 1e-3): ParamDef[] => [
  { key: 'inductance', label: 'Inductancia', type: 'number', defaultValue: defL, unit: 'H', min: 1e-12 },
  { key: 'seriesR', label: 'Resistencia serie (DCR)', type: 'number', defaultValue: 0.01, unit: 'Ω', advanced: true },
];

export const PARAMS_VSRC_DC = (defV = 5): ParamDef[] => [
  { key: 'voltage', label: 'Voltaje DC', type: 'number', defaultValue: defV, unit: 'V' },
];

export const PARAMS_VSRC_AC = (amp = 10, freq = 60, wave = 'sine'): ParamDef[] => [
  { key: 'amplitude', label: 'Amplitud pico', type: 'number', defaultValue: amp, unit: 'V' },
  { key: 'frequency', label: 'Frecuencia', type: 'number', defaultValue: freq, unit: 'Hz', min: 0.01 },
  { key: 'offset', label: 'Offset DC', type: 'number', defaultValue: 0, unit: 'V' },
  { key: 'phase', label: 'Fase inicial', type: 'number', defaultValue: 0, unit: '°', advanced: true },
  {
    key: 'waveform',
    label: 'Forma de onda',
    type: 'select',
    defaultValue: wave,
    options: [
      { value: 'sine', label: 'Senoidal' },
      { value: 'square', label: 'Cuadrada' },
      { value: 'triangle', label: 'Triangular' },
      { value: 'sawtooth', label: 'Diente de sierra' },
      { value: 'pulse', label: 'Pulso' },
      { value: 'noise', label: 'Ruido' },
    ],
  },
];

export const PARAMS_PWM = (freq = 5000, duty = 0.5, vHigh = 15): ParamDef[] => [
  { key: 'frequency', label: 'Frecuencia PWM', type: 'number', defaultValue: freq, unit: 'Hz', min: 1 },
  { key: 'duty', label: 'Ciclo de trabajo (0–1)', type: 'number', defaultValue: duty, min: 0.01, max: 0.99, step: 0.05 },
  { key: 'vHigh', label: 'Nivel alto', type: 'number', defaultValue: vHigh, unit: 'V' },
  { key: 'vLow', label: 'Nivel bajo', type: 'number', defaultValue: 0, unit: 'V' },
  { key: 'phase', label: 'Fase / Retardo (°)', type: 'number', defaultValue: 0, unit: '°' },
  { key: 'deadTime', label: 'Tiempo muerto', type: 'number', defaultValue: 0, unit: 's', advanced: true },
];

export const PARAMS_DIODE = (vf = 0.7, rs = 0.1): ParamDef[] => [
  { key: 'vf', label: 'Voltaje directo (Vf)', type: 'number', defaultValue: vf, unit: 'V' },
  { key: 'rs', label: 'Resistencia serie (Rs)', type: 'number', defaultValue: rs, unit: 'Ω', advanced: true },
];

export const PARAMS_ZENER = (vz = 5.1): ParamDef[] => [
  { key: 'vz', label: 'Voltaje Zener (Vz)', type: 'number', defaultValue: vz, unit: 'V', min: 1 },
  { key: 'vf', label: 'Voltaje directo (Vf)', type: 'number', defaultValue: 0.7, unit: 'V', advanced: true },
];

export const PARAMS_BJT = (beta = 100): ParamDef[] => [
  { key: 'beta', label: 'Ganancia hFE (β)', type: 'number', defaultValue: beta, min: 5, max: 2000 },
  { key: 'vbeOn', label: 'Vbe umbral', type: 'number', defaultValue: 0.7, unit: 'V', advanced: true },
];

export const PARAMS_MOSFET = (vth = 2.0, ron = 0.05): ParamDef[] => [
  { key: 'vth', label: 'Voltaje umbral Vgs(th)', type: 'number', defaultValue: vth, unit: 'V' },
  { key: 'ron', label: 'Resistencia Rds(on)', type: 'number', defaultValue: ron, unit: 'Ω' },
  { key: 'beta', label: 'Transconductancia Kp', type: 'number', defaultValue: 5, unit: 'A/V²', advanced: true },
];

export const PARAMS_IGBT = (vth = 5.0, vcesat = 1.7, ron = 0.04): ParamDef[] => [
  { key: 'vth', label: 'Umbral Vge(th)', type: 'number', defaultValue: vth, unit: 'V' },
  { key: 'vcesat', label: 'Vce(sat)', type: 'number', defaultValue: vcesat, unit: 'V' },
  { key: 'ron', label: 'Resistencia conducción', type: 'number', defaultValue: ron, unit: 'Ω' },
  { key: 'tSwitch', label: 'Tiempo de conmutación', type: 'number', defaultValue: 1e-7, unit: 's', advanced: true },
];

export const PARAMS_DIGITAL = (vHigh = 5): ParamDef[] => [
  { key: 'vHigh', label: 'Nivel lógico ALTO', type: 'number', defaultValue: vHigh, unit: 'V', advanced: true },
  { key: 'tpd', label: 'Retardo propagación', type: 'number', defaultValue: 10e-9, unit: 's', advanced: true },
];

export const PARAMS_SENSOR_TEMP_4_20MA = (
  defTemp = 20,
  minVal = -50,
  maxVal = 150
): ParamDef[] => [
  { key: 'value', label: 'Temperatura medida', type: 'number', defaultValue: defTemp, unit: '°C', min: minVal, max: maxVal, step: 1 },
  { key: 'minVal', label: 'Rango mínimo', type: 'number', defaultValue: minVal, unit: '°C' },
  { key: 'maxVal', label: 'Rango máximo', type: 'number', defaultValue: maxVal, unit: '°C' },
  { key: 'iMin', label: 'Corriente mínima', type: 'number', defaultValue: 0.004, unit: 'A', advanced: true },
  { key: 'iMax', label: 'Corriente máxima', type: 'number', defaultValue: 0.02, unit: 'A', advanced: true },
  { key: 'vDrop', label: 'Tensión mínima lazo', type: 'number', defaultValue: 8.0, unit: 'V', advanced: true },
];

export const PARAMS_SENSOR_VOLT = (
  defVal = 125,
  minVal = 0,
  maxVal = 250,
  vMinOut = 0.2,
  vMaxOut = 4.8
): ParamDef[] => [
  { key: 'value', label: 'Presión medida', type: 'number', defaultValue: defVal, unit: 'bar', min: minVal, max: maxVal, step: 1 },
  { key: 'minVal', label: 'Rango mínimo', type: 'number', defaultValue: minVal, unit: 'bar' },
  { key: 'maxVal', label: 'Rango máximo', type: 'number', defaultValue: maxVal, unit: 'bar' },
  { key: 'vMinOut', label: 'Voltaje mínimo', type: 'number', defaultValue: vMinOut, unit: 'V' },
  { key: 'vMaxOut', label: 'Voltaje máximo', type: 'number', defaultValue: vMaxOut, unit: 'V' },
  { key: 'rOut', label: 'Impedancia salida', type: 'number', defaultValue: 100, unit: 'Ω', advanced: true },
];

export const PARAMS_VALVE_PROP = (
  r = 14,
  l = 0.035,
  iMin = 0.2,
  iMax = 0.8
): ParamDef[] => [
  { key: 'resistance', label: 'Resistencia bobina', type: 'number', defaultValue: r, unit: 'Ω', min: 1 },
  { key: 'inductance', label: 'Inductancia bobina', type: 'number', defaultValue: l, unit: 'H', min: 1e-4 },
  { key: 'iMin', label: 'Corriente umbral (0 %)', type: 'number', defaultValue: iMin, unit: 'A', min: 0.02 },
  { key: 'iMax', label: 'Corriente máxima (100 %)', type: 'number', defaultValue: iMax, unit: 'A', min: 0.1 },
];

export const PARAMS_VALVE_ONOFF = (
  r = 24,
  l = 0.04,
  vPickup = 14,
  vDrop = 6
): ParamDef[] => [
  { key: 'resistance', label: 'Resistencia bobina', type: 'number', defaultValue: r, unit: 'Ω', min: 1 },
  { key: 'inductance', label: 'Inductancia bobina', type: 'number', defaultValue: l, unit: 'H', min: 1e-4 },
  { key: 'vPickup', label: 'Tensión activación', type: 'number', defaultValue: vPickup, unit: 'V', min: 1 },
  { key: 'vDrop', label: 'Tensión desactivación', type: 'number', defaultValue: vDrop, unit: 'V', min: 0.5 },
];

export interface IndustrialCtrlDefaults {
  controlSource?: 'ai_ma' | 'ai_v' | 'in_pwm' | 'in_freq' | 'manual';
  vRef?: number;
  pwmFreq?: number;
  iMinProp?: number;
  iMaxProp?: number;
  ditherFreq?: number;
  ditherAmp?: number;
  vInMin?: number;
  vInMax?: number;
  pwmMin?: number;
  pwmMax?: number;
  freqMax?: number;
  vMinSupply?: number;
}

export const PARAMS_INDUSTRIAL_CTRL = (opts: IndustrialCtrlDefaults = {}): ParamDef[] => [
  {
    key: 'controlSource',
    label: 'Fuente de mando',
    type: 'select',
    defaultValue: opts.controlSource ?? 'ai_ma',
    options: [
      { value: 'ai_ma', label: 'Entrada 4–20 mA (AI_mA)' },
      { value: 'ai_v', label: 'Voltaje 0,2–4,8 V (AI_V)' },
      { value: 'in_pwm', label: 'Entrada PWM (IN_PWM)' },
      { value: 'in_freq', label: 'Entrada Frecuencia (IN_FRQ)' },
      { value: 'manual', label: 'Consigna manual' },
    ],
  },
  { key: 'manualCmd', label: 'Consigna manual (0–1)', type: 'number', defaultValue: 0.5, min: 0, max: 1, step: 0.05 },
  { key: 'vRef', label: 'Salida VREF sensores', type: 'number', defaultValue: opts.vRef ?? 5.0, unit: 'V', min: 3, max: 12 },
  { key: 'pwmFreq', label: 'Frecuencia PWM salida', type: 'number', defaultValue: opts.pwmFreq ?? 150, unit: 'Hz', min: 50, max: 500 },
  { key: 'iMinProp', label: 'Corriente mín. PWM_P', type: 'number', defaultValue: opts.iMinProp ?? 0.2, unit: 'A', min: 0.05 },
  { key: 'iMaxProp', label: 'Corriente máx. PWM_P', type: 'number', defaultValue: opts.iMaxProp ?? 1.2, unit: 'A', min: 0.2 },
  { key: 'onThreshold', label: 'Umbral ON salida DO', type: 'number', defaultValue: 0.5, min: 0.05, max: 0.95, step: 0.05 },
  { key: 'offThreshold', label: 'Umbral OFF salida DO', type: 'number', defaultValue: 0.4, min: 0.01, max: 0.9, step: 0.05 },
  { key: 'freqMax', label: 'Frecuencia máx. (100 %)', type: 'number', defaultValue: opts.freqMax ?? 1000, unit: 'Hz', min: 10 },
  { key: 'ditherFreq', label: 'Frecuencia dither', type: 'number', defaultValue: opts.ditherFreq ?? 100, unit: 'Hz', advanced: true },
  { key: 'ditherAmp', label: 'Amplitud dither', type: 'number', defaultValue: opts.ditherAmp ?? 0.035, unit: 'A', advanced: true },
  { key: 'vInMin', label: 'Voltaje mín. AI_V', type: 'number', defaultValue: opts.vInMin ?? 0.2, unit: 'V', advanced: true },
  { key: 'vInMax', label: 'Voltaje máx. AI_V', type: 'number', defaultValue: opts.vInMax ?? 4.8, unit: 'V', advanced: true },
  { key: 'pwmMin', label: 'Duty mín. IN_PWM', type: 'number', defaultValue: opts.pwmMin ?? 0.05, advanced: true },
  { key: 'pwmMax', label: 'Duty máx. IN_PWM', type: 'number', defaultValue: opts.pwmMax ?? 0.95, advanced: true },
  { key: 'vMinSupply', label: 'Tensión mín. alimentación', type: 'number', defaultValue: opts.vMinSupply ?? 9.0, unit: 'V', advanced: true },
  { key: 'rShunt', label: 'Shunt interno 4–20 mA', type: 'number', defaultValue: 250, unit: 'Ω', advanced: true },
];
