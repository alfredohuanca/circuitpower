/**
 * Modelos físicos para sensores, actuadores y controladores industriales (Etapa 1/2).
 * Implementación propia con continuidad C1 para convergencia robusta en Newton-Raphson.
 */

import type { ControllerIOChannel } from '../core/controllerLayout';

export interface LoopTransmitterResult {
  /** Conductancia equivalente dI/dV (S) */
  gEq: number;
  /** Corriente equivalente Norton Ieq = I(v) - gEq * v (A) */
  iEq: number;
  /** Corriente real regulada en el lazo desde Pin 1 (L+) hacia Pin 2 (OUT) (A) */
  current: number;
  /** Corriente objetivo según la magnitud medida (A) */
  iTarget: number;
  /** Magnitud normalizada en el rango [0, 1] */
  norm: number;
  /** True si no hay suficiente voltaje de cumplimiento o polaridad invertida */
  saturated: boolean;
}

/**
 * Evaluador de transmisor industrial de 2 hilos en lazo de corriente 4–20 mA (loop-powered).
 */
export function evalLoopTransmitter420(
  vLoop: number,
  value: number,
  minVal = -50,
  maxVal = 150,
  iMin = 0.004,
  iMax = 0.02,
  vDrop = 8.0
): LoopTransmitterResult {
  const span = Math.abs(maxVal - minVal) < 1e-9 ? 1 : maxVal - minVal;
  const norm = Math.max(0, Math.min(1, (value - minVal) / span));
  const iTarget = Math.max(0, iMin + norm * (iMax - iMin));

  const gLeak = 1e-8;
  const safeVDrop = Math.max(0.5, vDrop);
  const vStart = safeVDrop * 0.5; // Umbral UVLO (~4 V para vDrop=8 V): apagado ante un óhmetro de 2,5 V

  let current = 0;
  let gEq = gLeak;
  let saturated = false;

  if (vLoop <= vStart) {
    current = gLeak * vLoop;
    gEq = gLeak;
    saturated = true;
  } else if (vLoop < safeVDrop) {
    const spanV = safeVDrop - vStart;
    const u = (vLoop - vStart) / spanV;
    // Transición suave Hermite C1 (derivada nula en vStart y vDrop)
    const s = 3 * u * u - 2 * u * u * u;
    const dsDv = (6 * u * (1 - u)) / spanV;
    current = iTarget * s + gLeak * vLoop;
    gEq = iTarget * dsDv + gLeak;
    saturated = true;
  } else {
    current = iTarget + gLeak * vLoop;
    gEq = gLeak;
    saturated = false;
  }

  return {
    gEq,
    iEq: current - gEq * vLoop,
    current,
    iTarget,
    norm,
    saturated,
  };
}

export interface AnalogVoltageSensorResult {
  gOut: number;
  iEq: number;
  vOut: number;
  norm: number;
  powered: boolean;
}

/**
 * Evaluador de sensor analógico ratiométrico / de voltaje 3 hilos (0,2–4,8 V o 0,5–4,5 V).
 */
export function evalAnalogVoltageSensor(
  vSupply: number,
  value: number,
  minVal = 0,
  maxVal = 250,
  vMinOut = 0.2,
  vMaxOut = 4.8,
  rOut = 100
): AnalogVoltageSensorResult {
  const span = Math.abs(maxVal - minVal) < 1e-9 ? 1 : maxVal - minVal;
  const norm = Math.max(0, Math.min(1, (value - minVal) / span));
  const safeROut = Math.max(1, rOut);
  const gOut = 1.0 / safeROut;
  const powered = vSupply >= 4.0;
  const vOut = powered ? vMinOut + norm * (vMaxOut - vMinOut) : 0;

  return {
    gOut,
    iEq: gOut * vOut,
    vOut,
    norm,
    powered,
  };
}

export interface FuelLevel010VResult {
  gOut: number;
  iEq: number;
  vOut: number;
  powered: boolean;
  fullContactClosed: boolean;
}

/**
 * Evaluador para sensor de nivel de combustible 0–10 VDC de 4 hilos:
 * - Pin 1: +24 VDC, Pin 2: 0 VDC
 * - Pin 3: 0–10 VDC (+1 V vacío .. +10 V lleno, 0 V sin alimentación / rotura)
 * - Pin 4: contacto a 0 V cuando alcanza umbral de llenado
 */
export function evalFuelLevel010V(
  vSupply: number,
  levelPct: number,
  vEmpty = 1.0,
  vFull = 10.0,
  vMinSupply = 12.0,
  fullThreshold = 95,
  rOut = 100
): FuelLevel010VResult {
  const norm = Math.max(0, Math.min(1, levelPct / 100));
  const safeROut = Math.max(1, rOut);
  const gOut = 1.0 / safeROut;
  const powered = vSupply >= vMinSupply;
  const vOut = powered ? vEmpty + norm * (vFull - vEmpty) : 0;
  const fullContactClosed = powered && levelPct >= fullThreshold;

  return {
    gOut,
    iEq: gOut * vOut,
    vOut,
    powered,
    fullContactClosed,
  };
}

export type DigitalSensor3WOutputType = 'pnp_pushpull' | 'pnp_open' | 'npn_open';

export interface DigitalSensor3WResult {
  powered: boolean;
  rToPos: number;
  rToNeg: number;
  outputHigh: boolean;
}

/**
 * Evaluador para sensores digitales industriales de 3 hilos a 24 VDC
 * (inductivos PNP y sensores de nivel PNP/NPN).
 */
export function evalDigitalSensor3W(
  vSupply: number,
  active: boolean,
  outputType: DigitalSensor3WOutputType,
  vMinSupply = 10.0
): DigitalSensor3WResult {
  const powered = vSupply >= vMinSupply;
  const outputHigh = powered && active;

  if (outputType === 'pnp_pushpull') {
    return outputHigh
      ? { powered, rToPos: 10, rToNeg: 1e6, outputHigh }
      : { powered, rToPos: 1e7, rToNeg: 1e4, outputHigh };
  }
  if (outputType === 'pnp_open') {
    return outputHigh
      ? { powered, rToPos: 10, rToNeg: 1e8, outputHigh }
      : { powered, rToPos: 1e8, rToNeg: 1e8, outputHigh };
  }
  // npn_open: conmuta salida a masa (0 V) cuando activo, circuito abierto en reposo
  return outputHigh
    ? { powered, rToPos: 1e8, rToNeg: 10, outputHigh }
    : { powered, rToPos: 1e8, rToNeg: 1e8, outputHigh };
}

/**
 * Evalúa interruptores binarios de proceso de 2 hilos con histéresis
 * (presostatos NA/NC y termostatos).
 */
export function evalThresholdSwitch2W(
  prevClosed: boolean,
  initialized: boolean,
  value: number,
  closeAt: number,
  openAt: number,
  normallyClosed: boolean
): boolean {
  const hi = Math.max(closeAt, openAt);
  const lo = Math.min(closeAt, openAt);
  if (!normallyClosed) {
    if (!initialized) return value >= hi;
    return prevClosed ? value > lo : value >= hi;
  }
  if (!initialized) return value < hi;
  return prevClosed ? value < hi : value <= lo;
}

export interface DcDcConverterResult {
  active: boolean;
  vTarget: number;
  gOut: number;
  iEq: number;
}

/**
 * Evaluador para conversor de tensión DC-DC regulado 24 V -> 12 V.
 */
export function evalDcDcConverter(
  vIn: number,
  vOutTarget = 12,
  vMinIn = 18,
  rOut = 0.02
): DcDcConverterResult {
  const active = vIn >= vMinIn;
  const vTarget = active ? vOutTarget : Math.max(0, vIn * 0.5);
  const gOut = 1.0 / Math.max(1e-3, rOut);
  return {
    active,
    vTarget,
    gOut,
    iEq: gOut * vTarget,
  };
}

export type ControllerControlSource = string;

export interface PwmInChannelState {
  prevHigh: boolean;
  highTime: number;
  cycleTime: number;
  timeSinceEdge: number;
  duty: number;
  freq: number;
}

export interface FreqInChannelState {
  prevHigh: boolean;
  timeSinceEdge: number;
  hz: number;
}

export interface PropOutChannelState {
  targetMa: number;
  measMa: number;
  duty: number;
  intErr: number;
}

export interface IndustrialControllerState {
  powered: boolean;
  vSupply: number;
  // Resumen de primer canal por tipo (compatibilidad telemetría y pruebas)
  aiMa: number;
  aiV: number;
  inPwmDuty: number;
  inPwmFreq: number;
  inFreqHz: number;
  activeCmd: number;
  fault: string;
  doActive: boolean;
  propTargetMa: number;
  propMeasMa: number;
  propDuty: number;
  // Estado completo por canal dinámico (key = channel.id)
  inputValues: Record<string, number>;
  inputCmds: Record<string, number>;
  inputFaults: Record<string, string>;
  pwmInStates: Record<string, PwmInChannelState>;
  freqInStates: Record<string, FreqInChannelState>;
  diStates: Record<string, boolean>;
  doStates: Record<string, boolean>;
  propStates: Record<string, PropOutChannelState>;
}

export function createInitialControllerState(): IndustrialControllerState {
  return {
    powered: false,
    vSupply: 0,
    aiMa: 0,
    aiV: 0,
    inPwmDuty: 0,
    inPwmFreq: 0,
    inFreqHz: 0,
    activeCmd: 0,
    fault: 'SIN ALIM.',
    doActive: false,
    propTargetMa: 0,
    propMeasMa: 0,
    propDuty: 0,
    inputValues: {},
    inputCmds: {},
    inputFaults: {},
    pwmInStates: {},
    freqInStates: {},
    diStates: {},
    doStates: {},
    propStates: {},
  };
}

export interface IndustrialControllerStepParams {
  channels: ControllerIOChannel[];
  vSup: number;
  inputVoltages: Record<string, number>;
  propLoadCurrents: Record<string, number>;
  t: number;
  dt: number;
  controlSource: ControllerControlSource;
  manualCmd: number;
  vMinSupply: number;
  rShunt: number;
  vInMin: number;
  vInMax: number;
  pwmMin: number;
  pwmMax: number;
  freqMax: number;
  onThreshold: number;
  offThreshold: number;
  pwmFreq: number;
  iMinProp: number;
  iMaxProp: number;
  ditherFreq: number;
  ditherAmp: number;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

/**
 * Avanza un paso de tiempo dt del controlador industrial/móvil multi-canal.
 */
export function stepIndustrialController(
  state: IndustrialControllerState,
  cfg: IndustrialControllerStepParams
): void {
  const {
    channels,
    vSup,
    inputVoltages,
    propLoadCurrents,
    t,
    dt,
    controlSource,
    manualCmd,
    vMinSupply,
    rShunt,
    vInMin,
    vInMax,
    pwmMin,
    pwmMax,
    freqMax,
    onThreshold,
    offThreshold,
    pwmFreq,
    iMinProp,
    iMaxProp,
    ditherFreq,
    ditherAmp,
  } = cfg;

  state.vSupply = vSup;
  state.powered = state.powered ? vSup >= vMinSupply - 1.0 : vSup >= vMinSupply;

  const safeShunt = Math.max(10, rShunt);
  const inputs = channels.filter((c) => c.side === 'in');
  const outputs = channels.filter((c) => c.side === 'out');

  let firstMa: number | undefined;
  let firstV: number | undefined;
  let firstPwmDuty: number | undefined;
  let firstPwmFreq: number | undefined;
  let firstFreqHz: number | undefined;

  // 1. Evaluar todos los canales de entrada
  for (const ch of inputs) {
    const vIn = inputVoltages[ch.id] ?? 0;
    if (ch.kind === 'ai_ma') {
      const ma = (vIn / safeShunt) * 1000;
      state.inputValues[ch.id] = ma;
      state.inputCmds[ch.id] = clamp01((ma - 4.0) / 16.0);
      state.inputFaults[ch.id] = ma < 3.2 || ma > 21.5 ? 'FALLA 4-20mA' : '';
      if (firstMa === undefined) firstMa = ma;
    } else if (ch.kind === 'ai_v') {
      state.inputValues[ch.id] = vIn;
      state.inputCmds[ch.id] = clamp01((vIn - vInMin) / Math.max(1e-3, vInMax - vInMin));
      state.inputFaults[ch.id] = vIn < 0.15 || vIn > 4.85 ? 'FALLA 0.2-4.8V' : '';
      if (firstV === undefined) firstV = vIn;
    } else if (ch.kind === 'in_pwm') {
      let ps = state.pwmInStates[ch.id];
      if (!ps) {
        ps = { prevHigh: false, highTime: 0, cycleTime: 0, timeSinceEdge: 0, duty: 0, freq: 0 };
        state.pwmInStates[ch.id] = ps;
      }
      const pwmHigh = ps.prevHigh ? vIn >= 1.5 : vIn > 2.5;
      ps.cycleTime += dt;
      if (pwmHigh) ps.highTime += dt;
      ps.timeSinceEdge += dt;
      if (pwmHigh && !ps.prevHigh) {
        if (ps.cycleTime > 2 * dt) {
          ps.duty = clamp01(ps.highTime / ps.cycleTime);
          ps.freq = 1.0 / ps.cycleTime;
        }
        ps.highTime = 0;
        ps.cycleTime = 0;
        ps.timeSinceEdge = 0;
      } else if (!pwmHigh && ps.prevHigh) {
        ps.timeSinceEdge = 0;
      } else if (ps.timeSinceEdge > 0.05) {
        ps.duty = pwmHigh ? 1 : 0;
        ps.freq = 0;
      }
      ps.prevHigh = pwmHigh;
      state.inputValues[ch.id] = ps.duty;
      state.inputCmds[ch.id] = clamp01((ps.duty - pwmMin) / Math.max(0.01, pwmMax - pwmMin));
      state.inputFaults[ch.id] = '';
      if (firstPwmDuty === undefined) {
        firstPwmDuty = ps.duty;
        firstPwmFreq = ps.freq;
      }
    } else if (ch.kind === 'in_freq') {
      let fs = state.freqInStates[ch.id];
      if (!fs) {
        fs = { prevHigh: false, timeSinceEdge: 0, hz: 0 };
        state.freqInStates[ch.id] = fs;
      }
      const freqHigh = fs.prevHigh ? vIn >= 1.5 : vIn > 2.5;
      fs.timeSinceEdge += dt;
      if (freqHigh && !fs.prevHigh) {
        if (fs.timeSinceEdge > dt) {
          const rawF = 1.0 / fs.timeSinceEdge;
          fs.hz = fs.hz > 0 ? 0.6 * fs.hz + 0.4 * rawF : rawF;
        }
        fs.timeSinceEdge = 0;
      } else if (fs.timeSinceEdge > 0.25) {
        fs.hz = 0;
      }
      fs.prevHigh = freqHigh;
      state.inputValues[ch.id] = fs.hz;
      state.inputCmds[ch.id] = clamp01(fs.hz / Math.max(1, freqMax));
      state.inputFaults[ch.id] = '';
      if (firstFreqHz === undefined) firstFreqHz = fs.hz;
    } else if (ch.kind === 'di') {
      const prev = state.diStates[ch.id] ?? false;
      const next = prev ? vIn >= 6.0 : vIn >= 12.0;
      state.diStates[ch.id] = next;
      state.inputValues[ch.id] = next ? 1 : 0;
      state.inputCmds[ch.id] = next ? 1 : 0;
      state.inputFaults[ch.id] = '';
    }
  }

  state.aiMa = firstMa ?? 0;
  state.aiV = firstV ?? 0;
  state.inPwmDuty = firstPwmDuty ?? 0;
  state.inPwmFreq = firstPwmFreq ?? 0;
  state.inFreqHz = firstFreqHz ?? 0;

  // 2. Sin alimentación => estado seguro inmediato en todas las salidas
  if (!state.powered) {
    state.fault = 'SIN ALIM.';
    state.activeCmd = 0;
    state.doActive = false;
    state.propTargetMa = 0;
    state.propMeasMa = 0;
    state.propDuty = 0;
    for (const ch of outputs) {
      if (ch.kind === 'do_onoff') state.doStates[ch.id] = false;
      if (ch.kind === 'pwm_prop') {
        state.propStates[ch.id] = { targetMa: 0, measMa: 0, duty: 0, intErr: 0 };
      }
    }
    return;
  }

  // 3. Resolver comando global según controlSource
  const resolveSource = (src: string): { cmd: number; fault: string } => {
    if (src === 'manual') return { cmd: clamp01(manualCmd), fault: '' };
    const byId = inputs.find((c) => c.id === src);
    if (byId) {
      const f = state.inputFaults[byId.id] ?? '';
      return { cmd: f ? 0 : (state.inputCmds[byId.id] ?? 0), fault: f };
    }
    const byKind = inputs.find((c) => c.kind === src);
    if (byKind) {
      const f = state.inputFaults[byKind.id] ?? '';
      return { cmd: f ? 0 : (state.inputCmds[byKind.id] ?? 0), fault: f };
    }
    return { cmd: 0, fault: '' };
  };

  const globalRes = resolveSource(controlSource);
  state.fault = globalRes.fault;
  state.activeCmd = globalRes.cmd;

  const safePwmFreq = Math.max(20, pwmFreq);
  const alpha = Math.min(1, dt / (1.0 / safePwmFreq));

  let firstDo: boolean | undefined;
  let firstProp: PropOutChannelState | undefined;

  // 4. Evaluar cada canal de salida independientemente
  for (const ch of outputs) {
    const outSrc =
      ch.sourceId && ch.sourceId !== 'global' ? resolveSource(ch.sourceId) : globalRes;

    if (ch.kind === 'do_onoff') {
      let cur = state.doStates[ch.id] ?? false;
      if (outSrc.fault) {
        cur = false;
      } else if (cur) {
        if (outSrc.cmd < offThreshold) cur = false;
      } else if (outSrc.cmd >= onThreshold) {
        cur = true;
      }
      state.doStates[ch.id] = cur;
      if (firstDo === undefined) firstDo = cur;
    } else if (ch.kind === 'pwm_prop') {
      let ps = state.propStates[ch.id];
      if (!ps) {
        ps = { targetMa: 0, measMa: 0, duty: 0, intErr: 0 };
        state.propStates[ch.id] = ps;
      }
      const iLoad = propLoadCurrents[ch.id] ?? 0;
      ps.measMa = (1 - alpha) * ps.measMa + alpha * (iLoad * 1000);

      if (outSrc.fault || outSrc.cmd <= 0.01) {
        ps.targetMa = 0;
        ps.duty = 0;
        ps.intErr = 0;
      } else {
        const iBase = iMinProp + outSrc.cmd * Math.max(0, iMaxProp - iMinProp);
        const iDither = ditherAmp * Math.sin(2 * Math.PI * ditherFreq * t);
        const iTarget = Math.max(0, iBase + iDither);
        ps.targetMa = iTarget * 1000;

        if (Math.abs(iLoad) < 1e-4 && ps.duty > 0.15) {
          ps.duty = Math.max(0.05, Math.min(0.95, iTarget / Math.max(0.1, iMaxProp)));
          ps.intErr = 0;
        } else {
          const err = iTarget - ps.measMa / 1000;
          ps.intErr = Math.max(-0.5, Math.min(0.5, ps.intErr + err * dt * 18.0));
          const dutyFF = Math.max(0, Math.min(0.95, (iTarget * 15.0) / Math.max(10, vSup)));
          ps.duty = Math.max(0.02, Math.min(0.98, dutyFF + err * 1.2 + ps.intErr));
        }
      }
      if (firstProp === undefined) firstProp = ps;
    }
  }

  state.doActive = firstDo ?? false;
  state.propTargetMa = firstProp?.targetMa ?? 0;
  state.propMeasMa = firstProp?.measMa ?? 0;
  state.propDuty = firstProp?.duty ?? 0;
}
