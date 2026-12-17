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

/** Sensor de nivel de combustible 0–10 V (4 pines: 1=+24V, 2=0V, 3=0-10V, 4=LLENO) */
export const PINS_SENSOR_FUEL_4W: PinDef[] = [
  { id: '1', name: '1 (+24V)', x: 0, y: -2, type: 'power' },
  { id: '2', name: '2 (0V)', x: -2, y: 2, type: 'ground' },
  { id: '3', name: '3 (0-10V)', x: 0, y: 2, type: 'output' },
  { id: '4', name: '4 (FULL)', x: 2, y: 2, type: 'output' },
];

/** Sensor inductivo / nivel PNP 3 hilos en conector M12 (1=+24V, 3=0V, 4=OUT) */
export const PINS_PROX_3W: PinDef[] = [
  { id: '1', name: '1 (+24V)', x: -1, y: -2, type: 'power' },
  { id: '3', name: '3 (0V)', x: 1, y: -2, type: 'ground' },
  { id: '4', name: '4 (OUT)', x: 0, y: 2, type: 'output' },
];

/** Sensor de nivel capacitivo/flotador 3 pines (+, -, S) */
export const PINS_LEVEL_BEDIA_3W: PinDef[] = [
  { id: '1', name: '+', x: -1, y: -2, type: 'power' },
  { id: '2', name: '-', x: 1, y: -2, type: 'ground' },
  { id: '3', name: 'S', x: 0, y: 2, type: 'output' },
];

/** Interruptor industrial 2 hilos vertical (presostato, termostato, contaminación, asiento) */
export const PINS_SW_2V: PinDef[] = [
  { id: '1', name: '1', x: 0, y: -2, type: 'passive' },
  { id: '2', name: '2', x: 0, y: 2, type: 'passive' },
];

/** Interruptor basculante de cabina 1 polo con doble LED (2-3, 7-8, 10-9) */
export const PINS_ROCKER_1P: PinDef[] = [
  { id: '1', name: '2', x: -1, y: -3, type: 'passive' },
  { id: '2', name: '3', x: -1, y: 3, type: 'passive' },
  { id: '3', name: '7(+L1)', x: 1, y: -3, type: 'passive' },
  { id: '4', name: '8(-L1)', x: 1, y: 3, type: 'passive' },
  { id: '5', name: '10(+L2)', x: 3, y: -3, type: 'passive' },
  { id: '6', name: '9(-L2)', x: 3, y: 3, type: 'passive' },
];

/** Interruptor basculante de cabina 2 lados con retorno por muelle y doble LED (1-2-3, 7-8, 10-9) */
export const PINS_ROCKER_2W: PinDef[] = [
  { id: '1', name: '1', x: -2, y: -3, type: 'passive' },
  { id: '2', name: '2', x: -1, y: 3, type: 'passive' },
  { id: '3', name: '3', x: 0, y: -3, type: 'passive' },
  { id: '4', name: '7(+L1)', x: 2, y: -3, type: 'passive' },
  { id: '5', name: '8(-L1)', x: 2, y: 3, type: 'passive' },
  { id: '6', name: '10(+L2)', x: 4, y: -3, type: 'passive' },
  { id: '7', name: '9(-L2)', x: 4, y: 3, type: 'passive' },
];

/** Interruptor basculante de cabina 2 polos con doble LED (2-3, 5-6, 7-8, 10-9) */
export const PINS_ROCKER_2P: PinDef[] = [
  { id: '1', name: '2', x: -3, y: -3, type: 'passive' },
  { id: '2', name: '3', x: -3, y: 3, type: 'passive' },
  { id: '3', name: '5', x: -1, y: -3, type: 'passive' },
  { id: '4', name: '6', x: -1, y: 3, type: 'passive' },
  { id: '5', name: '7(+L1)', x: 1, y: -3, type: 'passive' },
  { id: '6', name: '8(-L1)', x: 1, y: 3, type: 'passive' },
  { id: '7', name: '10(+L2)', x: 3, y: -3, type: 'passive' },
  { id: '8', name: '9(-L2)', x: 3, y: 3, type: 'passive' },
];

/** Interruptor basculante limpiaparabrisas DPDT 2 polos / 2 lados + doble LED */
export const PINS_ROCKER_WIPER: PinDef[] = [
  { id: '1', name: '1', x: -4, y: -3, type: 'passive' },
  { id: '2', name: '2', x: -3, y: 3, type: 'passive' },
  { id: '3', name: '3', x: -2, y: -3, type: 'passive' },
  { id: '4', name: '4', x: -1, y: -3, type: 'passive' },
  { id: '5', name: '5', x: 0, y: 3, type: 'passive' },
  { id: '6', name: '6', x: 1, y: -3, type: 'passive' },
  { id: '7', name: '7(+L1)', x: 2, y: -3, type: 'passive' },
  { id: '8', name: '8(-L1)', x: 2, y: 3, type: 'passive' },
  { id: '9', name: '10(+L2)', x: 4, y: -3, type: 'passive' },
  { id: '10', name: '9(-L2)', x: 4, y: 3, type: 'passive' },
];

/** Relé simple IEC 24 V (A1/A2, 11 COM, 14 NO, 12 NC) */
export const PINS_RELAY_IEC_SPDT: PinDef[] = [
  { id: '1', name: 'A1', x: -2, y: -1, type: 'passive' },
  { id: '2', name: 'A2', x: -2, y: 1, type: 'passive' },
  { id: '3', name: '11', x: 2, y: 0, type: 'passive' },
  { id: '4', name: '14', x: 2, y: -2, type: 'passive' },
  { id: '5', name: '12', x: 2, y: 2, type: 'passive' },
];

/** Relé doble contacto DPDT IEC 24 V (A1/A2, 11/14/12, 21/24/22) */
export const PINS_RELAY_IEC_DPDT: PinDef[] = [
  { id: '1', name: 'A1', x: -3, y: -1, type: 'passive' },
  { id: '2', name: 'A2', x: -3, y: 1, type: 'passive' },
  { id: '3', name: '11', x: 1, y: 0, type: 'passive' },
  { id: '4', name: '14', x: 1, y: -2, type: 'passive' },
  { id: '5', name: '12', x: 1, y: 2, type: 'passive' },
  { id: '6', name: '21', x: 3, y: 0, type: 'passive' },
  { id: '7', name: '24', x: 3, y: -2, type: 'passive' },
  { id: '8', name: '22', x: 3, y: 2, type: 'passive' },
];

/** Relé de potencia SPST-NO IEC 24 V (A1/A2, Contacto 1-2) */
export const PINS_RELAY_IEC_SPST: PinDef[] = [
  { id: '1', name: 'A1', x: -2, y: -1, type: 'passive' },
  { id: '2', name: 'A2', x: -2, y: 1, type: 'passive' },
  { id: '3', name: '1', x: 2, y: -1, type: 'passive' },
  { id: '4', name: '2', x: 2, y: 1, type: 'passive' },
];

/** Módulo doble diodo de potencia (4 terminales) */
export const PINS_DIODE_DUAL: PinDef[] = [
  { id: '1', name: 'A1', x: -2, y: -1, type: 'passive' },
  { id: '2', name: 'K1', x: 2, y: -1, type: 'passive' },
  { id: '3', name: 'A2', x: -2, y: 1, type: 'passive' },
  { id: '4', name: 'K2', x: 2, y: 1, type: 'passive' },
];

/** Conversor DC-DC 24 V -> 12 V (4 pines) */
export const PINS_DCDC_4: PinDef[] = [
  { id: '1', name: '24V+', x: -2, y: -1, type: 'power' },
  { id: '2', name: '24V-', x: -2, y: 1, type: 'ground' },
  { id: '3', name: '12V+', x: 2, y: -1, type: 'output' },
  { id: '4', name: '12V-', x: 2, y: 1, type: 'ground' },
];

/** Válvula solenoide hidráulica (2 terminales verticales) */
export const PINS_VALVE_2V: PinDef[] = [
  { id: '1', name: '+', x: 0, y: -2, type: 'passive' },
  { id: '2', name: '-', x: 0, y: 2, type: 'passive' },
];

/** Vatímetro de 4 terminales (I+/I- en serie, V+/V- en paralelo) */
export const PINS_WATTMETER_4: PinDef[] = [
  { id: '1', name: 'I+', x: -2, y: -1, type: 'passive' },
  { id: '2', name: 'I-', x: 2, y: -1, type: 'passive' },
  { id: '3', name: 'V+', x: -2, y: 1, type: 'input' },
  { id: '4', name: 'V-', x: 2, y: 1, type: 'input' },
];

/** Osciloscopio virtual 2 canales (CH A, CH B, GND) */
export const PINS_SCOPE_2CH: PinDef[] = [
  { id: '1', name: 'A', x: -2, y: -1, type: 'input' },
  { id: '2', name: 'B', x: -2, y: 0, type: 'input' },
  { id: '3', name: 'GND', x: -2, y: 1, type: 'ground' },
];

/** Analizador lógico 4 canales (D0..D3) */
export const PINS_LOGIC_ANALYZER_4: PinDef[] = [
  { id: '1', name: 'D0', x: -2, y: -2, type: 'input' },
  { id: '2', name: 'D1', x: -2, y: -1, type: 'input' },
  { id: '3', name: 'D2', x: -2, y: 1, type: 'input' },
  { id: '4', name: 'D3', x: -2, y: 2, type: 'input' },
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

export const PARAMS_MOSFET = (
  vth = 2.0,
  ron = 0.05,
  hasBodyDiode = true,
  diodeVf = 0.9
): ParamDef[] => [
  { key: 'vth', label: 'Voltaje umbral Vgs(th)', type: 'number', defaultValue: vth, unit: 'V' },
  { key: 'ron', label: 'Resistencia Rds(on)', type: 'number', defaultValue: ron, unit: 'Ω' },
  { key: 'hasBodyDiode', label: 'Diodo parásito de cuerpo', type: 'boolean', defaultValue: hasBodyDiode },
  { key: 'diodeVf', label: 'Vf diodo de cuerpo', type: 'number', defaultValue: diodeVf, unit: 'V', advanced: true },
  { key: 'beta', label: 'Transconductancia Kp', type: 'number', defaultValue: 5, unit: 'A/V²', advanced: true },
];

export const PARAMS_IGBT = (
  vth = 5.0,
  vcesat = 1.7,
  ron = 0.04,
  hasDiode = false,
  diodeVf = 1.8
): ParamDef[] => [
  { key: 'vth', label: 'Umbral Vge(th)', type: 'number', defaultValue: vth, unit: 'V' },
  { key: 'vcesat', label: 'Vce(sat)', type: 'number', defaultValue: vcesat, unit: 'V' },
  { key: 'ron', label: 'Resistencia conducción', type: 'number', defaultValue: ron, unit: 'Ω' },
  { key: 'hasDiode', label: 'Diodo antiparalelo', type: 'boolean', defaultValue: hasDiode },
  { key: 'diodeVf', label: 'Vf diodo antiparalelo', type: 'number', defaultValue: diodeVf, unit: 'V', advanced: true },
  { key: 'tSwitch', label: 'Tiempo de conmutación', type: 'number', defaultValue: 1e-7, unit: 's', advanced: true },
];

export const PARAMS_DIGITAL = (vHigh = 5): ParamDef[] => [
  { key: 'vHigh', label: 'Nivel lógico ALTO', type: 'number', defaultValue: vHigh, unit: 'V', advanced: true },
  { key: 'tpd', label: 'Retardo propagación', type: 'number', defaultValue: 10e-9, unit: 's', advanced: true },
];

export const PARAMS_SENSOR_4_20MA = (
  label: string,
  unit: string,
  defVal: number,
  minVal: number,
  maxVal: number,
  step = 1
): ParamDef[] => [
  { key: 'value', label, type: 'number', defaultValue: defVal, unit, min: minVal, max: maxVal, step },
  { key: 'minVal', label: 'Rango mínimo', type: 'number', defaultValue: minVal, unit },
  { key: 'maxVal', label: 'Rango máximo', type: 'number', defaultValue: maxVal, unit },
  { key: 'iMin', label: 'Corriente mínima', type: 'number', defaultValue: 0.004, unit: 'A', advanced: true },
  { key: 'iMax', label: 'Corriente máxima', type: 'number', defaultValue: 0.02, unit: 'A', advanced: true },
  { key: 'vDrop', label: 'Tensión mínima lazo', type: 'number', defaultValue: 8.0, unit: 'V', advanced: true },
];

export const PARAMS_SENSOR_TEMP_4_20MA = (
  defTemp = 20,
  minVal = -50,
  maxVal = 150
): ParamDef[] => PARAMS_SENSOR_4_20MA('Temperatura medida', '°C', defTemp, minVal, maxVal, 1);

export const PARAMS_SENSOR_FUEL_0_10V = (defLevel = 50): ParamDef[] => [
  { key: 'value', label: 'Nivel combustible', type: 'number', defaultValue: defLevel, unit: '%', min: 0, max: 100, step: 1 },
  { key: 'vEmpty', label: 'Tensión depósito vacío', type: 'number', defaultValue: 1.0, unit: 'V' },
  { key: 'vFull', label: 'Tensión depósito lleno', type: 'number', defaultValue: 10.0, unit: 'V' },
  { key: 'fullThreshold', label: 'Umbral contacto lleno (Pin 4)', type: 'number', defaultValue: 95, unit: '%', advanced: true },
  { key: 'vMinSupply', label: 'Alimentación mínima (+24V)', type: 'number', defaultValue: 12.0, unit: 'V', advanced: true },
  { key: 'rOut', label: 'Impedancia salida', type: 'number', defaultValue: 100, unit: 'Ω', advanced: true },
];

export const PARAMS_PROX_3W = (defActive = false): ParamDef[] => [
  { key: 'active', label: 'Estado activo / detectado', type: 'boolean', defaultValue: defActive },
  { key: 'vMinSupply', label: 'Alimentación mínima', type: 'number', defaultValue: 10.0, unit: 'V', advanced: true },
];

export const PARAMS_SW_THRESHOLD_2W = (
  label: string,
  unit: string,
  defVal: number,
  minVal: number,
  maxVal: number,
  closeAt: number,
  openAt: number,
  step = 1
): ParamDef[] => [
  { key: 'value', label, type: 'number', defaultValue: defVal, unit, min: minVal, max: maxVal, step },
  { key: 'closeAt', label: 'Umbral cierre / cambio A', type: 'number', defaultValue: closeAt, unit },
  { key: 'openAt', label: 'Umbral apertura / cambio B', type: 'number', defaultValue: openAt, unit },
  { key: 'rOn', label: 'Resistencia contacto cerrado', type: 'number', defaultValue: 0.05, unit: 'Ω', advanced: true },
];

export const PARAMS_SW_BINARY_2W = (defClosed = false): ParamDef[] => [
  { key: 'closed', label: 'Contacto cerrado / activado', type: 'boolean', defaultValue: defClosed },
  { key: 'rOn', label: 'Resistencia contacto cerrado', type: 'number', defaultValue: 0.05, unit: 'Ω', advanced: true },
];

export const PARAMS_ROCKER_SWITCH = (isTwoWay = false): ParamDef[] => [
  {
    key: 'pos',
    label: 'Posición del interruptor',
    type: 'select',
    defaultValue: '0',
    options: isTwoWay
      ? [
          { value: '0', label: 'Centro / Reposo (0)' },
          { value: '1', label: 'Lado derecho (+1)' },
          { value: '-1', label: 'Lado izquierdo (-1)' },
        ]
      : [
          { value: '0', label: 'Desactivado (0)' },
          { value: '1', label: 'Activado (+1)' },
        ],
  },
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
  { key: 'iMin', label: 'Corriente umbral (0 %)', type: 'number', defaultValue: iMin, unit: 'A', min: 0 },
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

export const PINS_PLC_MODULAR: PinDef[] = [
  { id: 'pwr_p', name: 'L+(+24V)', x: 0, y: -9, type: 'power' },
  { id: 'pwr_m', name: 'M(0V)', x: 0, y: 9, type: 'ground' },
  { id: 'in_di0', name: 'I0.0 (DI0)', x: -6, y: -5, type: 'input' },
  { id: 'in_di1', name: 'I0.1 (DI1)', x: -6, y: -3, type: 'input' },
  { id: 'in_di2', name: 'I0.2 (DI2)', x: -6, y: -1, type: 'input' },
  { id: 'in_di3', name: 'I0.3 (DI3)', x: -6, y: 1, type: 'input' },
  { id: 'in_ai0', name: 'IW256 (AI 4-20)', x: -6, y: 3, type: 'input' },
  { id: 'in_ai1', name: 'IW258 (AI 0-10V)', x: -6, y: 5, type: 'input' },
  { id: 'out_do0', name: 'Q0.0 (DO0)', x: 6, y: -4, type: 'output' },
  { id: 'out_do1', name: 'Q0.1 (DO1)', x: 6, y: -2, type: 'output' },
  { id: 'out_do2', name: 'Q0.2 (DO2)', x: 6, y: 0, type: 'output' },
  { id: 'out_do3', name: 'Q0.3 (DO3)', x: 6, y: 2, type: 'output' },
  { id: 'out_ao0', name: 'QW256 (AO 0-10V)', x: 6, y: 4, type: 'output' },
];

export interface PlcModularDefaults {
  plcProfile?: 's7_400' | 's7_300' | 's7_1200' | 's7_1500' | 'et200';
  rack?: number;
  slot?: number;
  bridgePort?: number;
  scanTimeMs?: number;
}

export const PARAMS_PLC_MODULAR = (opts: PlcModularDefaults = {}): ParamDef[] => [
  {
    key: 'execMode',
    label: 'Modo de ejecución PLC',
    type: 'select',
    defaultValue: 'web_ladder',
    options: [
      { value: 'web_ladder', label: 'Interno Web: Ladder (KOP/LAD)' },
      { value: 'web_scl', label: 'Interno Web: Texto SCL (IEC 61131-3)' },
      { value: 'online_bridge', label: 'Online Externo: STEP 7 / TIA Portal (Puente)' },
    ],
  },
  { key: 'cpuRun', label: 'Interruptor CPU en RUN', type: 'boolean', defaultValue: true },
  { key: 'scanTimeMs', label: 'Ciclo de scan OB1', type: 'number', defaultValue: opts.scanTimeMs ?? 10, unit: 'ms', min: 1, max: 500 },
  { key: 'vMinSupply', label: 'Tensión mín. alimentación', type: 'number', defaultValue: 18, unit: 'V', min: 8, max: 30, advanced: true },
  { key: 'rShunt', label: 'Shunt interno AI 4–20 mA', type: 'number', defaultValue: 250, unit: 'Ω', min: 50, max: 500, advanced: true },
  {
    key: 'bridgeDriver',
    label: 'Protocolo puente Online',
    type: 'select',
    defaultValue: 'mock_s7',
    advanced: true,
    options: [
      { value: 'mock_s7', label: 'Simulador S7 de prueba (sin STEP 7)' },
      { value: 's7comm', label: 'S7comm ISO-on-TCP (S7-400 / PLCSIM / NetToPLCsim)' },
      { value: 'modbus_tcp', label: 'Modbus TCP (MB_SERVER)' },
      { value: 'opcua', label: 'OPC UA (S7-1200/1500 / PLCSIM Adv)' },
    ],
  },
  { key: 'bridgeUrl', label: 'URL WebSocket puente', type: 'string', defaultValue: 'ws://127.0.0.1:8765', advanced: true },
  { key: 'bridgeHost', label: 'IP PLC / PLCSIM', type: 'string', defaultValue: '127.0.0.1', advanced: true },
  { key: 'bridgePort', label: 'Puerto PLC (102 S7 / 502 MB)', type: 'number', defaultValue: opts.bridgePort ?? 102, advanced: true },
  { key: 'bridgeRack', label: 'Rack S7', type: 'number', defaultValue: opts.rack ?? 0, min: 0, max: 7, advanced: true },
  { key: 'bridgeSlot', label: 'Slot CPU S7', type: 'number', defaultValue: opts.slot ?? 2, min: 0, max: 31, advanced: true },
];

export const PARAMS_MCU_BOARD = (vLogic = 5.0, pwmFreqHz = 500): ParamDef[] => [
  { key: 'usbPowered', label: 'Alimentación USB interna', type: 'boolean', defaultValue: true },
  { key: 'pwmFreqHz', label: 'Frecuencia PWM hardware', type: 'number', defaultValue: pwmFreqHz, unit: 'Hz', min: 50, max: 20000 },
  { key: 'vLogicInfo', label: 'Nivel lógico nominal', type: 'string', defaultValue: `${vLogic} V`, advanced: true },
];
