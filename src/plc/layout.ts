/**
 * Layout dinámico de tarjetas/pines E/S para los PLCs Modulares (perfiles S7-400/300/1200/1500/ET200).
 * Pin 0: L+ (+24V) arriba; Pin 1: M (0V) abajo; entradas a la izquierda (x=-6); salidas a la derecha (x=+6).
 */

import type { PinDef } from '../core/types';
import type { PlcIOChannel, PlcIOKind, PlcInputKind, PlcOutputKind } from './types';

export const PLC_INPUT_KIND_LABELS: Record<PlcInputKind, string> = {
  di_24v: 'DI 24 VDC (Entrada digital)',
  ai_4_20ma: 'AI 4–20 mA (Lazo corriente)',
  ai_0_10v: 'AI 0–10 VDC (Voltaje analógico)',
};

export const PLC_OUTPUT_KIND_LABELS: Record<PlcOutputKind, string> = {
  do_24v: 'DO 24 VDC (Salida digital PNP)',
  ao_0_10v: 'AO 0–10 VDC (Salida analógica)',
  ao_4_20ma: 'AO 4–20 mA (Salida corriente)',
};

export interface PlcLayout {
  channels: PlcIOChannel[];
  inputs: PlcIOChannel[];
  outputs: PlcIOChannel[];
  pins: PinDef[];
  powerY: number;
  boxHalfH: number;
}

const VALID_IN_KINDS = new Set<string>(['di_24v', 'ai_4_20ma', 'ai_0_10v']);
const VALID_OUT_KINDS = new Set<string>(['do_24v', 'ao_0_10v', 'ao_4_20ma']);

export function normalizePlcAddress(addr: string): string {
  let clean = addr.trim().replace(/^%/, '').toUpperCase();
  if (clean.startsWith('PIW')) clean = `IW${clean.slice(3)}`;
  else if (clean.startsWith('PQW')) clean = `QW${clean.slice(3)}`;
  else if (clean.startsWith('PEW')) clean = `IW${clean.slice(3)}`;
  else if (clean.startsWith('PAW')) clean = `QW${clean.slice(3)}`;
  else if (clean.startsWith('E') && /^E\d/.test(clean)) clean = `I${clean.slice(1)}`;
  else if (clean.startsWith('A') && /^A\d/.test(clean)) clean = `Q${clean.slice(1)}`;
  return clean;
}

export function getDefaultPlcChannels(profile?: string): PlcIOChannel[] {
  const aiStart = profile === 's7_400' || profile === 's7_300' ? 256 : 64;
  const aoStart = profile === 's7_400' || profile === 's7_300' ? 256 : 80;

  if (profile === 's7_300') {
    return [
      { id: 'in_di0', side: 'in', kind: 'di_24v', address: 'I0.0', label: 'DI0', symbol: 'Marcha' },
      { id: 'in_di1', side: 'in', kind: 'di_24v', address: 'I0.1', label: 'DI1', symbol: 'Paro' },
      { id: 'in_di2', side: 'in', kind: 'di_24v', address: 'I0.2', label: 'DI2' },
      { id: 'in_di3', side: 'in', kind: 'di_24v', address: 'I0.3', label: 'DI3' },
      { id: 'in_ai0', side: 'in', kind: 'ai_4_20ma', address: `IW${aiStart}`, label: 'AI 4-20' },
      { id: 'out_do0', side: 'out', kind: 'do_24v', address: 'Q0.0', label: 'DO0', symbol: 'Motor' },
      { id: 'out_do1', side: 'out', kind: 'do_24v', address: 'Q0.1', label: 'DO1', symbol: 'Alarma' },
      { id: 'out_do2', side: 'out', kind: 'do_24v', address: 'Q0.2', label: 'DO2' },
      { id: 'out_do3', side: 'out', kind: 'do_24v', address: 'Q0.3', label: 'DO3' },
      { id: 'out_ao0', side: 'out', kind: 'ao_0_10v', address: `QW${aoStart}`, label: 'AO 0-10V' },
    ];
  }

  if (profile === 's7_1200') {
    return [
      { id: 'in_di0', side: 'in', kind: 'di_24v', address: 'I0.0', label: 'DI0', symbol: 'Marcha' },
      { id: 'in_di1', side: 'in', kind: 'di_24v', address: 'I0.1', label: 'DI1', symbol: 'Paro' },
      { id: 'in_di2', side: 'in', kind: 'di_24v', address: 'I0.2', label: 'DI2' },
      { id: 'in_di3', side: 'in', kind: 'di_24v', address: 'I0.3', label: 'DI3' },
      { id: 'in_ai0', side: 'in', kind: 'ai_0_10v', address: 'IW64', label: 'AI 0-10V' },
      { id: 'in_ai1', side: 'in', kind: 'ai_4_20ma', address: 'IW66', label: 'AI 4-20' },
      { id: 'out_do0', side: 'out', kind: 'do_24v', address: 'Q0.0', label: 'DO0', symbol: 'Motor' },
      { id: 'out_do1', side: 'out', kind: 'do_24v', address: 'Q0.1', label: 'DO1', symbol: 'Alarma' },
      { id: 'out_do2', side: 'out', kind: 'do_24v', address: 'Q0.2', label: 'DO2' },
      { id: 'out_do3', side: 'out', kind: 'do_24v', address: 'Q0.3', label: 'DO3' },
      { id: 'out_ao0', side: 'out', kind: 'ao_0_10v', address: 'QW80', label: 'AO 0-10V' },
    ];
  }

  if (profile === 's7_1500') {
    return [
      { id: 'in_di0', side: 'in', kind: 'di_24v', address: 'I0.0', label: 'DI0', symbol: 'Marcha' },
      { id: 'in_di1', side: 'in', kind: 'di_24v', address: 'I0.1', label: 'DI1', symbol: 'Paro' },
      { id: 'in_di2', side: 'in', kind: 'di_24v', address: 'I0.2', label: 'DI2' },
      { id: 'in_di3', side: 'in', kind: 'di_24v', address: 'I0.3', label: 'DI3' },
      { id: 'in_ai0', side: 'in', kind: 'ai_4_20ma', address: 'IW64', label: 'AI 4-20', symbol: 'Presion' },
      { id: 'in_ai1', side: 'in', kind: 'ai_0_10v', address: 'IW66', label: 'AI 0-10V' },
      { id: 'out_do0', side: 'out', kind: 'do_24v', address: 'Q0.0', label: 'DO0', symbol: 'Bomba' },
      { id: 'out_do1', side: 'out', kind: 'do_24v', address: 'Q0.1', label: 'DO1', symbol: 'Alarma' },
      { id: 'out_do2', side: 'out', kind: 'do_24v', address: 'Q0.2', label: 'DO2' },
      { id: 'out_do3', side: 'out', kind: 'do_24v', address: 'Q0.3', label: 'DO3' },
      { id: 'out_ao0', side: 'out', kind: 'ao_0_10v', address: 'QW80', label: 'AO 0-10V' },
      { id: 'out_ao1', side: 'out', kind: 'ao_4_20ma', address: 'QW82', label: 'AO 4-20' },
    ];
  }

  if (profile === 'et200') {
    return [
      { id: 'in_di0', side: 'in', kind: 'di_24v', address: 'I0.0', label: 'DI0' },
      { id: 'in_di1', side: 'in', kind: 'di_24v', address: 'I0.1', label: 'DI1' },
      { id: 'in_di2', side: 'in', kind: 'di_24v', address: 'I0.2', label: 'DI2' },
      { id: 'in_di3', side: 'in', kind: 'di_24v', address: 'I0.3', label: 'DI3' },
      { id: 'in_ai0', side: 'in', kind: 'ai_4_20ma', address: 'IW64', label: 'AI 4-20' },
      { id: 'out_do0', side: 'out', kind: 'do_24v', address: 'Q0.0', label: 'DO0' },
      { id: 'out_do1', side: 'out', kind: 'do_24v', address: 'Q0.1', label: 'DO1' },
      { id: 'out_do2', side: 'out', kind: 'do_24v', address: 'Q0.2', label: 'DO2' },
      { id: 'out_do3', side: 'out', kind: 'do_24v', address: 'Q0.3', label: 'DO3' },
    ];
  }

  // Perfil por defecto: s7_400 (direcciones periféricas clásicas STEP 7 IW256/QW256)
  return [
    { id: 'in_di0', side: 'in', kind: 'di_24v', address: 'I0.0', label: 'DI0', symbol: 'Marcha' },
    { id: 'in_di1', side: 'in', kind: 'di_24v', address: 'I0.1', label: 'DI1', symbol: 'Paro' },
    { id: 'in_di2', side: 'in', kind: 'di_24v', address: 'I0.2', label: 'DI2' },
    { id: 'in_di3', side: 'in', kind: 'di_24v', address: 'I0.3', label: 'DI3' },
    { id: 'in_ai0', side: 'in', kind: 'ai_4_20ma', address: `IW${aiStart}`, label: 'AI 4-20', symbol: 'Presion' },
    { id: 'in_ai1', side: 'in', kind: 'ai_0_10v', address: `IW${aiStart + 2}`, label: 'AI 0-10V' },
    { id: 'out_do0', side: 'out', kind: 'do_24v', address: 'Q0.0', label: 'DO0', symbol: 'Motor' },
    { id: 'out_do1', side: 'out', kind: 'do_24v', address: 'Q0.1', label: 'DO1', symbol: 'Alarma' },
    { id: 'out_do2', side: 'out', kind: 'do_24v', address: 'Q0.2', label: 'DO2' },
    { id: 'out_do3', side: 'out', kind: 'do_24v', address: 'Q0.3', label: 'DO3' },
    { id: 'out_ao0', side: 'out', kind: 'ao_0_10v', address: `QW${aoStart}`, label: 'AO 0-10V' },
  ];
}

export function parsePlcChannels(
  params?: Record<string, number | string | boolean>,
  fixedParams?: Record<string, number | string | boolean>
): PlcIOChannel[] {
  const profile = String(fixedParams?.plcProfile ?? params?.plcProfile ?? 's7_400');
  const raw = params?.plcIoConfig;
  if (typeof raw !== 'string' || !raw.trim()) {
    return getDefaultPlcChannels(profile);
  }
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return getDefaultPlcChannels(profile);
    }
    const valid: PlcIOChannel[] = [];
    for (let i = 0; i < parsed.length; i++) {
      const item = parsed[i];
      if (!item || typeof item !== 'object') continue;
      const side = item.side === 'out' ? 'out' : 'in';
      const kind = String(item.kind ?? '');
      if (side === 'in' && !VALID_IN_KINDS.has(kind)) continue;
      if (side === 'out' && !VALID_OUT_KINDS.has(kind)) continue;
      const addr = normalizePlcAddress(String(item.address ?? (side === 'in' ? `I0.${i}` : `Q0.${i}`)));
      valid.push({
        id: String(item.id || `ch_${i + 1}`),
        side,
        kind: kind as PlcIOKind,
        address: addr,
        label: String(item.label || addr).slice(0, 12),
        symbol: item.symbol ? String(item.symbol).slice(0, 24) : undefined,
      });
    }
    return valid.length > 0 ? valid : getDefaultPlcChannels(profile);
  } catch {
    return getDefaultPlcChannels(profile);
  }
}

export function serializePlcChannels(channels: PlcIOChannel[]): string {
  return JSON.stringify(channels);
}

export function nextDefaultPlcAddress(
  kind: PlcIOKind,
  existing: PlcIOChannel[],
  profile?: string
): { address: string; label: string } {
  const used = new Set(existing.map((c) => normalizePlcAddress(c.address)));
  if (kind === 'di_24v' || kind === 'do_24v') {
    const prefix = kind === 'di_24v' ? 'I' : 'Q';
    for (let byteIdx = 0; byteIdx < 8; byteIdx++) {
      for (let bitIdx = 0; bitIdx < 8; bitIdx++) {
        const candidate = `${prefix}${byteIdx}.${bitIdx}`;
        if (!used.has(candidate)) {
          return { address: candidate, label: `${kind === 'di_24v' ? 'DI' : 'DO'}${byteIdx}.${bitIdx}` };
        }
      }
    }
  }
  const isClassic = profile === 's7_400' || profile === 's7_300';
  const baseWord = kind.startsWith('ai') ? (isClassic ? 256 : 64) : isClassic ? 256 : 80;
  const wordPrefix = kind.startsWith('ai') ? 'IW' : 'QW';
  for (let offset = 0; offset < 64; offset += 2) {
    const candidate = `${wordPrefix}${baseWord + offset}`;
    if (!used.has(candidate)) {
      const lbl =
        kind === 'ai_4_20ma'
          ? 'AI 4-20'
          : kind === 'ai_0_10v'
            ? 'AI 0-10V'
            : kind === 'ao_4_20ma'
              ? 'AO 4-20'
              : 'AO 0-10V';
      return { address: candidate, label: lbl };
    }
  }
  return { address: `${wordPrefix}${baseWord}`, label: kind.toUpperCase() };
}

/**
 * Calcula posiciones enteras de rejilla para todos los pines del PLC modular.
 */
export function getPlcLayout(
  params?: Record<string, number | string | boolean>,
  fixedParams?: Record<string, number | string | boolean>
): PlcLayout {
  const channels = parsePlcChannels(params, fixedParams);
  const inputs = channels.filter((c) => c.side === 'in');
  const outputs = channels.filter((c) => c.side === 'out');

  const maxCount = Math.max(inputs.length, outputs.length, 3);
  const boxHalfH = Math.max(4.5, maxCount + 1.6);
  const powerY = Math.ceil(boxHalfH + 1);

  const pins: PinDef[] = [
    { id: 'pwr_p', name: 'L+(+24V)', x: 0, y: -powerY, type: 'power' },
    { id: 'pwr_m', name: 'M(0V)', x: 0, y: powerY, type: 'ground' },
  ];

  const inputYs = inputs.map((_, i) => -(inputs.length - 1) + i * 2);
  const outputYs = outputs.map((_, i) => -(outputs.length - 1) + i * 2);

  inputs.forEach((ch, idx) => {
    pins.push({
      id: ch.id,
      name: `${ch.address} (${ch.label})`,
      x: -6,
      y: inputYs[idx],
      type: 'input',
    });
  });

  outputs.forEach((ch, idx) => {
    pins.push({
      id: ch.id,
      name: `${ch.address} (${ch.label})`,
      x: 6,
      y: outputYs[idx],
      type: 'output',
    });
  });

  return { channels, inputs, outputs, pins, powerY, boxHalfH };
}
