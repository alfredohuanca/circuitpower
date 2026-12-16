/**
 * Configuración y layout dinámico de entradas/salidas (I/O) para controladores industriales/móviles.
 * Permite agregar o quitar canales por instancia sin romper compatibilidad con los 9 pines por defecto.
 */

import type { PinDef } from './types';

export type ControllerInputKind = 'ai_ma' | 'ai_v' | 'in_pwm' | 'in_freq' | 'di';
export type ControllerOutputKind = 'vref' | 'do_onoff' | 'pwm_prop';
export type ControllerIOKind = ControllerInputKind | ControllerOutputKind;

export interface ControllerIOChannel {
  id: string;
  side: 'in' | 'out';
  kind: ControllerIOKind;
  label: string;
  /** Solo para salidas do_onoff / pwm_prop: 'global' (defecto) o ID de una entrada específica */
  sourceId?: string;
}

export interface ControllerLayout {
  channels: ControllerIOChannel[];
  inputs: ControllerIOChannel[];
  outputs: ControllerIOChannel[];
  pins: PinDef[];
  powerY: number;
  boxHalfH: number;
}

export const INPUT_KIND_LABELS: Record<ControllerInputKind, string> = {
  ai_ma: 'Entrada 4–20 mA',
  ai_v: 'Voltaje 0,2–4,8 V',
  in_pwm: 'Entrada PWM',
  in_freq: 'Frecuencia (Hz)',
  di: 'Digital ON/OFF (24 V)',
};

export const OUTPUT_KIND_LABELS: Record<ControllerOutputKind, string> = {
  vref: 'Referencia VREF (sensores)',
  do_onoff: 'Salida ON/OFF (24 V)',
  pwm_prop: 'PWM Proporcional (válvula)',
};

export const DEFAULT_CONTROLLER_CHANNELS: ControllerIOChannel[] = [
  { id: 'in_ma_1', side: 'in', kind: 'ai_ma', label: '4-20mA' },
  { id: 'in_v_1', side: 'in', kind: 'ai_v', label: '0.2-4.8V' },
  { id: 'in_pwm_1', side: 'in', kind: 'in_pwm', label: 'IN_PWM' },
  { id: 'in_frq_1', side: 'in', kind: 'in_freq', label: 'IN_FRQ' },
  { id: 'out_vref_1', side: 'out', kind: 'vref', label: 'VREF' },
  { id: 'out_do_1', side: 'out', kind: 'do_onoff', label: 'DO_ON', sourceId: 'global' },
  { id: 'out_pwm_1', side: 'out', kind: 'pwm_prop', label: 'PWM_P', sourceId: 'global' },
];

const VALID_IN_KINDS = new Set<string>(['ai_ma', 'ai_v', 'in_pwm', 'in_freq', 'di']);
const VALID_OUT_KINDS = new Set<string>(['vref', 'do_onoff', 'pwm_prop']);

export function cloneDefaultControllerChannels(): ControllerIOChannel[] {
  return DEFAULT_CONTROLLER_CHANNELS.map((c) => ({ ...c }));
}

export function parseControllerChannels(
  params?: Record<string, number | string | boolean>
): ControllerIOChannel[] {
  const raw = params?.ioConfig;
  if (typeof raw !== 'string' || !raw.trim()) {
    return cloneDefaultControllerChannels();
  }
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return cloneDefaultControllerChannels();
    }
    const valid: ControllerIOChannel[] = [];
    for (let i = 0; i < parsed.length; i++) {
      const item = parsed[i];
      if (!item || typeof item !== 'object') continue;
      const side = item.side === 'out' ? 'out' : 'in';
      const kind = String(item.kind ?? '');
      if (side === 'in' && !VALID_IN_KINDS.has(kind)) continue;
      if (side === 'out' && !VALID_OUT_KINDS.has(kind)) continue;
      valid.push({
        id: String(item.id || `${side}_${i + 1}`),
        side,
        kind: kind as ControllerIOKind,
        label: String(item.label || kind).slice(0, 12),
        sourceId: side === 'out' ? String(item.sourceId || 'global') : undefined,
      });
    }
    return valid.length > 0 ? valid : cloneDefaultControllerChannels();
  } catch {
    return cloneDefaultControllerChannels();
  }
}

export function serializeControllerChannels(channels: ControllerIOChannel[]): string {
  return JSON.stringify(channels);
}

/**
 * Calcula posiciones enteras de rejilla para los pines del controlador:
 * - Pin 0: V+ en (0, -powerY)
 * - Pin 1: GND en (0, +powerY)
 * - Pines 2..2+inputs.length-1: entradas a la izquierda (x = -5)
 * - Pines siguientes: salidas a la derecha (x = +5)
 */
export function getControllerLayout(
  params?: Record<string, number | string | boolean>
): ControllerLayout {
  const channels = parseControllerChannels(params);
  const inputs = channels.filter((c) => c.side === 'in');
  const outputs = channels.filter((c) => c.side === 'out');

  const isDefaultOutputs =
    outputs.length === 3 &&
    outputs[0].kind === 'vref' &&
    outputs[1].kind === 'do_onoff' &&
    outputs[2].kind === 'pwm_prop';

  const inputYs: number[] = inputs.map((_, i) => -(inputs.length - 1) + i * 2);
  const outputYs: number[] = isDefaultOutputs
    ? [-3, 0, 3]
    : outputs.map((_, i) => -(outputs.length - 1) + i * 2);

  let maxAbsY = 3;
  for (const y of inputYs) if (Math.abs(y) > maxAbsY) maxAbsY = Math.abs(y);
  for (const y of outputYs) if (Math.abs(y) > maxAbsY) maxAbsY = Math.abs(y);

  const powerY = Math.max(5, maxAbsY + 2);
  const boxHalfH = powerY - 0.4;

  const pins: PinDef[] = [
    { id: '1', name: 'V+', x: 0, y: -powerY, type: 'power' },
    { id: '2', name: 'GND', x: 0, y: powerY, type: 'ground' },
  ];

  let pinNum = 3;
  inputs.forEach((ch, idx) => {
    pins.push({
      id: String(pinNum++),
      name: ch.label,
      x: -5,
      y: inputYs[idx],
      type: 'input',
    });
  });

  outputs.forEach((ch, idx) => {
    pins.push({
      id: String(pinNum++),
      name: ch.label,
      x: 5,
      y: outputYs[idx],
      type: ch.kind === 'vref' ? 'power' : 'output',
    });
  });

  return {
    channels: [...inputs, ...outputs],
    inputs,
    outputs,
    pins,
    powerY,
    boxHalfH,
  };
}

export function defaultLabelForKind(
  kind: ControllerIOKind,
  existing: ControllerIOChannel[]
): string {
  const baseMap: Record<ControllerIOKind, string> = {
    ai_ma: '4-20mA',
    ai_v: '0.2-4.8V',
    in_pwm: 'IN_PWM',
    in_freq: 'IN_FRQ',
    di: 'DI_24V',
    vref: 'VREF',
    do_onoff: 'DO_ON',
    pwm_prop: 'PWM_P',
  };
  const base = baseMap[kind];
  const count = existing.filter((c) => c.kind === kind).length;
  return count === 0 ? base : `${base}_${count + 1}`;
}
