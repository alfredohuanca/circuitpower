/**
 * Runtime determinístico del PLC Modular en el Web Worker.
 * Lee señales eléctricas reales (DI 24V, AI 4-20 mA, AI 0-10V), ejecuta el ciclo de scan
 * (Ladder KOP, SCL o Puente Online STEP 7/TIA Portal) y actualiza la imagen de salidas (DO/AO).
 */

import { maToSiemensCounts, voltsToSiemensCounts } from './analog';
import { executeLadder, parseLadderNetworks } from './ladder';
import { normalizePlcAddress } from './layout';
import { buildSymbolMap, createPlcMemory } from './memory';
import { compileScl, DEFAULT_SCL_PROGRAM, executeScl, type SclStmt } from './sclParser';
import type {
  PlcExecutionMode,
  PlcIOChannel,
  PlcRuntimeState,
  PlcTag,
} from './types';

export interface PlcStepInput {
  channels: PlcIOChannel[];
  vSup: number;
  vMinSupply: number;
  rShunt: number;
  inputVoltages: Record<string, number>;
  dt: number;
  scanTimeMs: number;
  execMode: PlcExecutionMode;
  cpuRunParam: boolean;
  sclCode: string;
  ladderJson: string;
  tagsJson: string;
  extOutputsJson?: string;
  bridgeConnected?: boolean;
  bridgeRun?: boolean;
  forcedBoolJson?: string;
  forcedNumJson?: string;
}

export function createInitialPlcState(): PlcRuntimeState {
  return {
    powered: false,
    cpuRun: true,
    sf: false,
    bf: false,
    wireBreak: false,
    scanAccumMs: 0,
    scanCount: 0,
    lastSclSource: '',
    compiledAst: [],
    compileError: '',
    mem: createPlcMemory(),
    diLatched: {},
    ladderLive: { energizedContacts: {}, energizedCoils: {}, energizedBlocks: {} },
    lastExecMode: 'web_ladder',
    lastScanDebug: '',
  };
}

function parseTagsSafe(raw: string): PlcTag[] {
  if (!raw || !raw.trim()) return [];
  try {
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? (arr as PlcTag[]) : [];
  } catch {
    return [];
  }
}

function parseJsonRecord<T>(raw?: string): Record<string, T> {
  if (!raw || !raw.trim()) return {};
  try {
    const obj = JSON.parse(raw);
    return obj && typeof obj === 'object' ? (obj as Record<string, T>) : {};
  } catch {
    return {};
  }
}

export function stepPlcModular(state: PlcRuntimeState, inp: PlcStepInput): void {
  const powered = inp.vSup >= inp.vMinSupply;
  state.powered = powered;
  state.lastExecMode = inp.execMode;

  const forcedBool = parseJsonRecord<boolean>(inp.forcedBoolJson);
  const forcedNum = parseJsonRecord<number>(inp.forcedNumJson);
  state.mem.forcedBool = forcedBool;
  state.mem.forcedNum = forcedNum;

  const rShunt = Math.max(10, inp.rShunt);
  let wireBreakDetected = false;

  // 1. Actualizar imagen de proceso de entradas (I / IW) desde voltajes eléctricos reales
  for (const ch of inp.channels) {
    if (ch.side !== 'in') continue;
    const addr = normalizePlcAddress(ch.address);
    const vIn = inp.inputVoltages[ch.id] ?? 0;

    if (ch.kind === 'di_24v') {
      const prev = Boolean(state.diLatched[ch.id]);
      const next = powered ? (prev ? vIn >= 5.0 : vIn >= 15.0) : false;
      state.diLatched[ch.id] = next;
      state.mem.I[addr] = addr in forcedBool ? Boolean(forcedBool[addr]) : next;
    } else if (ch.kind === 'ai_4_20ma') {
      const iMa = powered ? (vIn / rShunt) * 1000 : 0;
      const scaled = maToSiemensCounts(iMa);
      if (powered && scaled.wireBreak) wireBreakDetected = true;
      state.mem.IW[addr] = addr in forcedNum ? Math.round(forcedNum[addr]) : scaled.counts;
    } else if (ch.kind === 'ai_0_10v') {
      const scaled = voltsToSiemensCounts(powered ? vIn : 0);
      state.mem.IW[addr] = addr in forcedNum ? Math.round(forcedNum[addr]) : scaled.counts;
    }
  }

  state.wireBreak = wireBreakDetected;

  if (!powered) {
    state.cpuRun = false;
    state.sf = false;
    state.bf = false;
    for (const k of Object.keys(state.mem.Q)) state.mem.Q[k] = false;
    for (const k of Object.keys(state.mem.QW)) state.mem.QW[k] = 0;
    return;
  }

  // Modo RUN/STOP de la CPU
  const bridgeOnline = inp.execMode === 'online_bridge';
  state.cpuRun = bridgeOnline
    ? Boolean(inp.cpuRunParam) && (inp.bridgeRun !== undefined ? Boolean(inp.bridgeRun) : true)
    : Boolean(inp.cpuRunParam);

  state.bf = bridgeOnline && !inp.bridgeConnected;

  if (!state.cpuRun) {
    state.sf = wireBreakDetected || Boolean(state.compileError);
    for (const k of Object.keys(state.mem.Q)) state.mem.Q[k] = false;
    for (const k of Object.keys(state.mem.QW)) state.mem.QW[k] = 0;
    return;
  }

  // 2. Ciclo de scan determinístico (ejecuta en el primer scan o al cumplir scanTimeMs)
  const dtMs = inp.dt * 1000;
  state.scanAccumMs += dtMs;
  const scanPeriodMs = Math.max(1, inp.scanTimeMs);

  if (state.scanCount === 0 || state.scanAccumMs >= scanPeriodMs) {
    const effectiveScanDtMs = state.scanCount === 0 ? scanPeriodMs : state.scanAccumMs;
    state.scanAccumMs = 0;
    state.scanCount++;

    const tags = parseTagsSafe(inp.tagsJson);
    const channelTags: PlcTag[] = inp.channels
      .filter((c) => Boolean(c.symbol && c.symbol.trim()))
      .map((c) => ({
        symbol: c.symbol!.trim(),
        address: c.address,
        dataType: c.kind === 'di_24v' || c.kind === 'do_24v' ? 'BOOL' : 'INT',
      }));
    const symbolMap = buildSymbolMap([...channelTags, ...tags]);

    if (inp.execMode === 'online_bridge') {
      state.compileError = '';
      if (inp.extOutputsJson) {
        try {
          const parsed = JSON.parse(inp.extOutputsJson) as {
            Q?: Record<string, boolean>;
            QW?: Record<string, number>;
          };
          if (parsed.Q) {
            for (const [k, v] of Object.entries(parsed.Q)) {
              state.mem.Q[normalizePlcAddress(k)] = Boolean(v);
            }
          }
          if (parsed.QW) {
            for (const [k, v] of Object.entries(parsed.QW)) {
              state.mem.QW[normalizePlcAddress(k)] = Number(v) || 0;
            }
          }
        } catch {
          // Ignorar payload incompleto
        }
      }
    } else if (inp.execMode === 'web_scl') {
      const src = inp.sclCode.trim() ? inp.sclCode : DEFAULT_SCL_PROGRAM;
      if (src !== state.lastSclSource) {
        const res = compileScl(src);
        state.lastSclSource = src;
        state.compiledAst = res.ast;
        state.compileError = res.errors[0] ?? '';
      }
      if (!state.compileError) {
        executeScl(state.compiledAst as SclStmt[], state.mem, effectiveScanDtMs, symbolMap);
      }
    } else {
      state.compileError = '';
      const nets = parseLadderNetworks(inp.ladderJson);
      state.ladderLive = executeLadder(nets, state.mem, effectiveScanDtMs, symbolMap);
    }
  }

  // 3. Aplicar forzados manuales en salidas (Watch Table)
  for (const ch of inp.channels) {
    if (ch.side !== 'out') continue;
    const addr = normalizePlcAddress(ch.address);
    if (ch.kind === 'do_24v' && addr in forcedBool) {
      state.mem.Q[addr] = Boolean(forcedBool[addr]);
    } else if ((ch.kind === 'ao_0_10v' || ch.kind === 'ao_4_20ma') && addr in forcedNum) {
      state.mem.QW[addr] = Math.round(forcedNum[addr]);
    }
  }

  state.sf = wireBreakDetected || Boolean(state.compileError);
}

export function buildPlcVisualSnapshot(
  state: PlcRuntimeState,
  channels: PlcIOChannel[],
  execMode: PlcExecutionMode,
  bridgeConnected: boolean
): Record<string, number | boolean | string> {
  const ioSummary: Record<string, number | boolean> = {};
  for (const ch of channels) {
    const addr = normalizePlcAddress(ch.address);
    if (ch.side === 'in') {
      ioSummary[addr] =
        ch.kind === 'di_24v' ? Boolean(state.mem.I[addr]) : Number(state.mem.IW[addr] ?? 0);
    } else {
      ioSummary[addr] =
        ch.kind === 'do_24v' ? Boolean(state.mem.Q[addr]) : Number(state.mem.QW[addr] ?? 0);
    }
  }

  return {
    powered: state.powered,
    cpuRun: state.cpuRun,
    sf: state.sf,
    bf: state.bf,
    wireBreak: state.wireBreak,
    execMode,
    bridgeConnected,
    scanCount: state.scanCount,
    compileError: state.compileError,
    ioSnapshotJson: JSON.stringify(ioSummary),
    memSnapshotJson: JSON.stringify({
      I: state.mem.I,
      Q: state.mem.Q,
      M: state.mem.M,
      IW: state.mem.IW,
      QW: state.mem.QW,
      MW: state.mem.MW,
      MD: state.mem.MD,
      timers: state.mem.timers,
      counters: state.mem.counters,
    }),
    ladderLiveJson: JSON.stringify(state.ladderLive),
  };
}
