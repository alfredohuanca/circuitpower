/**
 * Gestión uniforme de memoria PLC (I, Q, M, IW, QW, MW, MD, DB, T, C) y bloques IEC 61131-3.
 */

import { normalizePlcAddress } from './layout';
import type { PlcCounterState, PlcMemory, PlcTag, PlcTimerState } from './types';

export function createPlcMemory(): PlcMemory {
  return {
    I: {},
    Q: {},
    M: {},
    IW: {},
    QW: {},
    MW: {},
    MD: {},
    DBB: {},
    DBN: {},
    timers: {},
    counters: {},
    edges: {},
    forcedBool: {},
    forcedNum: {},
  };
}

export function buildSymbolMap(tags: PlcTag[]): Record<string, string> {
  const map: Record<string, string> = {};
  for (const tag of tags) {
    const key = tag.symbol.trim().toUpperCase();
    if (key && tag.address.trim()) {
      map[key] = normalizePlcAddress(tag.address);
    }
  }
  return map;
}

export function resolveSymbolOrAddress(
  raw: string,
  symbolMap?: Record<string, string>
): string {
  const cleaned = raw.trim().replace(/^"|"$/g, '');
  const upper = cleaned.toUpperCase();
  if (symbolMap && symbolMap[upper]) {
    return symbolMap[upper];
  }
  return normalizePlcAddress(cleaned);
}

export function isBitAddress(addr: string): boolean {
  const a = normalizePlcAddress(addr);
  return (
    /^I\d+\.\d+$/.test(a) ||
    /^Q\d+\.\d+$/.test(a) ||
    /^M\d+\.\d+$/.test(a) ||
    /^DB\d+\.DBX\d+\.\d+$/.test(a)
  );
}

export function isWordOrRealAddress(addr: string): boolean {
  const a = normalizePlcAddress(addr);
  return (
    /^IW\d+$/.test(a) ||
    /^QW\d+$/.test(a) ||
    /^MW\d+$/.test(a) ||
    /^MD\d+$/.test(a) ||
    /^DB\d+\.DB[WD]\d+$/.test(a)
  );
}

export function readPlcValue(
  mem: PlcMemory,
  rawAddr: string,
  symbolMap?: Record<string, string>
): number | boolean {
  const resolved = resolveSymbolOrAddress(rawAddr, symbolMap);

  // Miembros de temporizador/contador: T1.Q, T1.ET, C1.Q, C1.CV
  const dotMatch = /^([TC]\w*)\.(Q|ET|CV)$/i.exec(resolved);
  if (dotMatch) {
    const name = dotMatch[1].toUpperCase();
    const member = dotMatch[2].toUpperCase();
    if (name.startsWith('T')) {
      const t = mem.timers[name];
      if (!t) return member === 'Q' ? false : 0;
      return member === 'Q' ? t.q : t.etMs;
    }
    const c = mem.counters[name];
    if (!c) return member === 'Q' ? false : 0;
    return member === 'Q' ? c.q : c.cv;
  }

  if (/^I\d+\.\d+$/.test(resolved)) return Boolean(mem.I[resolved]);
  if (/^Q\d+\.\d+$/.test(resolved)) return Boolean(mem.Q[resolved]);
  if (/^M\d+\.\d+$/.test(resolved)) return Boolean(mem.M[resolved]);
  if (/^DB\d+\.DBX\d+\.\d+$/.test(resolved)) return Boolean(mem.DBB[resolved]);
  if (/^IW\d+$/.test(resolved)) return mem.IW[resolved] ?? 0;
  if (/^QW\d+$/.test(resolved)) return mem.QW[resolved] ?? 0;
  if (/^MW\d+$/.test(resolved)) return mem.MW[resolved] ?? 0;
  if (/^MD\d+$/.test(resolved)) return mem.MD[resolved] ?? 0;
  if (/^DB\d+\.DB[WD]\d+$/.test(resolved)) return mem.DBN[resolved] ?? 0;
  if (/^T\d+$/.test(resolved)) return Boolean(mem.timers[resolved]?.q);
  if (/^C\d+$/.test(resolved)) return Boolean(mem.counters[resolved]?.q);

  // Variable local simbólica sin dirección física: guardar en DBN/M
  if (resolved in mem.M) return mem.M[resolved];
  if (resolved in mem.MD) return mem.MD[resolved];
  return 0;
}

export function readPlcBool(
  mem: PlcMemory,
  rawAddr: string,
  symbolMap?: Record<string, string>
): boolean {
  const v = readPlcValue(mem, rawAddr, symbolMap);
  return typeof v === 'boolean' ? v : v !== 0;
}

export function readPlcNum(
  mem: PlcMemory,
  rawAddr: string,
  symbolMap?: Record<string, string>
): number {
  const v = readPlcValue(mem, rawAddr, symbolMap);
  return typeof v === 'boolean' ? (v ? 1 : 0) : v;
}

export function writePlcValue(
  mem: PlcMemory,
  rawAddr: string,
  value: number | boolean,
  symbolMap?: Record<string, string>
): void {
  const resolved = resolveSymbolOrAddress(rawAddr, symbolMap);
  const asBool = typeof value === 'boolean' ? value : value !== 0;
  const asNum = typeof value === 'boolean' ? (value ? 1 : 0) : value;

  if (/^Q\d+\.\d+$/.test(resolved)) {
    mem.Q[resolved] = asBool;
    return;
  }
  if (/^M\d+\.\d+$/.test(resolved)) {
    mem.M[resolved] = asBool;
    return;
  }
  if (/^DB\d+\.DBX\d+\.\d+$/.test(resolved)) {
    mem.DBB[resolved] = asBool;
    return;
  }
  if (/^QW\d+$/.test(resolved)) {
    mem.QW[resolved] = Math.round(asNum);
    return;
  }
  if (/^MW\d+$/.test(resolved)) {
    mem.MW[resolved] = Math.round(asNum);
    return;
  }
  if (/^MD\d+$/.test(resolved)) {
    mem.MD[resolved] = asNum;
    return;
  }
  if (/^DB\d+\.DBW\d+$/.test(resolved)) {
    mem.DBN[resolved] = Math.round(asNum);
    return;
  }
  if (/^DB\d+\.DBD\d+$/.test(resolved)) {
    mem.DBN[resolved] = asNum;
    return;
  }
  if (/^I\d+\.\d+$/.test(resolved) || /^IW\d+$/.test(resolved)) {
    // Las entradas de proceso son solo lectura desde programa de usuario
    return;
  }

  // Variable local implícita
  if (typeof value === 'boolean') mem.M[resolved] = asBool;
  else mem.MD[resolved] = asNum;
}

export function stepTimerBlock(
  mem: PlcMemory,
  timerName: string,
  kind: 'TON' | 'TOF' | 'TP',
  inSig: boolean,
  ptMs: number,
  dtMs: number
): PlcTimerState {
  const key = timerName.trim().toUpperCase();
  const prev: PlcTimerState = mem.timers[key] ?? {
    inPrev: false,
    etMs: 0,
    q: false,
    running: false,
  };
  const target = Math.max(0, ptMs);
  let { etMs, q, running } = prev;

  if (kind === 'TON') {
    if (!inSig) {
      etMs = 0;
      q = false;
      running = false;
    } else {
      etMs = Math.min(target, etMs + dtMs);
      q = etMs >= target;
      running = !q;
    }
  } else if (kind === 'TOF') {
    if (inSig) {
      etMs = 0;
      q = true;
      running = false;
    } else if (prev.inPrev || running) {
      etMs = Math.min(target, etMs + dtMs);
      q = etMs < target;
      running = q;
    } else {
      q = false;
      running = false;
    }
  } else {
    // TP (pulso)
    if (inSig && !prev.inPrev && !running) {
      etMs = 0;
      q = target > 0;
      running = target > 0;
    } else if (running) {
      etMs = Math.min(target, etMs + dtMs);
      if (etMs >= target) {
        q = false;
        running = false;
      } else {
        q = true;
      }
    } else {
      if (!inSig) etMs = 0;
      q = false;
    }
  }

  const next: PlcTimerState = { inPrev: inSig, etMs, q, running };
  mem.timers[key] = next;
  return next;
}

export function stepCounterBlock(
  mem: PlcMemory,
  counterName: string,
  kind: 'CTU' | 'CTD',
  pulseIn: boolean,
  resetOrLoad: boolean,
  pv: number
): PlcCounterState {
  const key = counterName.trim().toUpperCase();
  const prev: PlcCounterState = mem.counters[key] ?? {
    cuPrev: false,
    cdPrev: false,
    cv: 0,
    q: false,
  };
  let cv = prev.cv;

  if (kind === 'CTU') {
    if (resetOrLoad) {
      cv = 0;
    } else if (pulseIn && !prev.cuPrev) {
      cv = Math.min(32767, cv + 1);
    }
    const next: PlcCounterState = {
      cuPrev: pulseIn,
      cdPrev: prev.cdPrev,
      cv,
      q: cv >= Math.round(pv),
    };
    mem.counters[key] = next;
    return next;
  }

  // CTD
  if (resetOrLoad) {
    cv = Math.round(pv);
  } else if (pulseIn && !prev.cdPrev) {
    cv = Math.max(-32768, cv - 1);
  }
  const next: PlcCounterState = {
    cuPrev: prev.cuPrev,
    cdPrev: pulseIn,
    cv,
    q: cv <= 0,
  };
  mem.counters[key] = next;
  return next;
}

export function detectEdge(
  mem: PlcMemory,
  edgeKey: string,
  sig: boolean,
  rising: boolean
): boolean {
  const prev = Boolean(mem.edges[edgeKey]);
  mem.edges[edgeKey] = sig;
  return rising ? sig && !prev : !sig && prev;
}
