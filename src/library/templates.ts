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
