/**
 * Tipos del ecosistema PLC Modular de CircuitMay (perfiles S7 / IEC 61131-3 + Puente Online).
 * Libre de dependencias de DOM, React o Node para ejecutarse en el Web Worker y en pruebas.
 */

export type PlcInputKind = 'di_24v' | 'ai_4_20ma' | 'ai_0_10v';
export type PlcOutputKind = 'do_24v' | 'ao_0_10v' | 'ao_4_20ma';
export type PlcIOKind = PlcInputKind | PlcOutputKind;

export type PlcExecutionMode = 'web_ladder' | 'web_scl' | 'online_bridge';
export type PlcBridgeDriver = 'mock_s7' | 's7comm' | 'modbus_tcp' | 'opcua';

export interface PlcIOChannel {
  id: string;
  side: 'in' | 'out';
  kind: PlcIOKind;
  address: string;
  label: string;
  symbol?: string;
}

export interface PlcTag {
  symbol: string;
  address: string;
  dataType: 'BOOL' | 'INT' | 'REAL';
}

export interface LadderContact {
  id: string;
  kind: 'NO' | 'NC' | 'P' | 'N';
  address: string;
}

export interface LadderBlock {
  kind:
    | 'NONE'
    | 'TON'
    | 'TOF'
    | 'CTU'
    | 'CMP_GT'
    | 'CMP_LT'
    | 'CMP_GE'
    | 'CMP_LE'
    | 'CMP_EQ'
    | 'SCALE_AI';
  name?: string;
  ptMs?: number;
  pv?: number;
  leftAddr?: string;
  rightVal?: number;
  inAddr?: string;
  outAddr?: string;
  loLim?: number;
  hiLim?: number;
}

export interface LadderCoil {
  kind: 'COIL' | 'SET' | 'RESET';
  address: string;
}

export interface LadderNetwork {
  id: string;
  title: string;
  branches: LadderContact[][];
  block?: LadderBlock;
  coil?: LadderCoil;
}

export interface PlcTimerState {
  inPrev: boolean;
  etMs: number;
  q: boolean;
  running: boolean;
}

export interface PlcCounterState {
  cuPrev: boolean;
  cdPrev: boolean;
  cv: number;
  q: boolean;
}

export interface PlcMemory {
  I: Record<string, boolean>;
  Q: Record<string, boolean>;
  M: Record<string, boolean>;
  IW: Record<string, number>;
  QW: Record<string, number>;
  MW: Record<string, number>;
  MD: Record<string, number>;
  DBB: Record<string, boolean>;
  DBN: Record<string, number>;
  timers: Record<string, PlcTimerState>;
  counters: Record<string, PlcCounterState>;
  edges: Record<string, boolean>;
  forcedBool: Record<string, boolean>;
  forcedNum: Record<string, number>;
}

export interface PlcLadderLiveState {
  energizedContacts: Record<string, boolean>;
  energizedCoils: Record<string, boolean>;
  energizedBlocks: Record<string, boolean>;
}

export interface PlcRuntimeState {
  powered: boolean;
  cpuRun: boolean;
  sf: boolean;
  bf: boolean;
  wireBreak: boolean;
  scanAccumMs: number;
  scanCount: number;
  lastSclSource: string;
  compiledAst: unknown[];
  compileError: string;
  mem: PlcMemory;
  diLatched: Record<string, boolean>;
  ladderLive: PlcLadderLiveState;
  lastExecMode: PlcExecutionMode;
  lastScanDebug: string;
}

export interface PlcBridgeConfig {
  url: string;
  driver: PlcBridgeDriver;
  host: string;
  port: number;
  rack: number;
  slot: number;
}
