/**
 * Modelos físicos para sensores, actuadores y controladores industriales (Etapa 1/2).
 * Implementación propia con continuidad C1 para convergencia robusta en Newton-Raphson.
 */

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
 * - Regula I(T) = iMin + clamp((value - minVal)/(maxVal - minVal), 0, 1) * (iMax - iMin)
 *   cuando V(L+) - V(OUT) >= vDrop.
 * - Protección contra inversión de polaridad (V <= 0 => bloquea corriente).
 * - Transición suave C1 en 0 < V < vDrop (región de cumplimiento insuficiente).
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

  let current = 0;
  let gEq = gLeak;
  let saturated = false;

  if (vLoop <= 0) {
    // Polaridad inversa o sin alimentación: bloqueado
    current = gLeak * vLoop;
    gEq = gLeak;
    saturated = true;
  } else if (vLoop < safeVDrop) {
    // Caída de tensión insuficiente para regular los 4–20 mA: rampa cóncava C1
    const u = vLoop / safeVDrop;
    const s = 2 * u - u * u;
    const dsDv = (2 * (1 - u)) / safeVDrop;
    current = iTarget * s + gLeak * vLoop;
    gEq = iTarget * dsDv + gLeak;
    saturated = true;
  } else {
    // Zona de regulación activa (lazo alimentado correctamente)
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
 * Requiere alimentación >= 4,0 V en V+ respecto a GND para entregar tensión regulada.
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

export type ControllerControlSource = 'ai_ma' | 'ai_v' | 'in_pwm' | 'in_freq' | 'manual';

export interface IndustrialControllerState {
  powered: boolean;
  vSupply: number;
  aiMa: number;
  aiV: number;
  inPwmDuty: number;
  inPwmFreq: number;
  inFreqHz: number;
  inPwmPrevHigh: boolean;
  inPwmHighTime: number;
  inPwmCycleTime: number;
  inPwmTimeSinceEdge: number;
  inFreqPrevHigh: boolean;
  inFreqTimeSinceEdge: number;
  activeCmd: number;
  fault: string;
  doActive: boolean;
  propTargetMa: number;
  propMeasMa: number;
  propDuty: number;
  propIntErr: number;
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
    inPwmPrevHigh: false,
    inPwmHighTime: 0,
    inPwmCycleTime: 0,
    inPwmTimeSinceEdge: 0,
    inFreqPrevHigh: false,
    inFreqTimeSinceEdge: 0,
    activeCmd: 0,
    fault: 'SIN ALIM.',
    doActive: false,
    propTargetMa: 0,
    propMeasMa: 0,
    propDuty: 0,
    propIntErr: 0,
  };
}

export interface IndustrialControllerStepParams {
  vSup: number;
  vAiMa: number;
  vAiV: number;
  vInPwm: number;
  vInFreq: number;
  iLoadOut: number;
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
 * Avanza un paso de tiempo dt del controlador industrial/móvil:
 * - Alimentación 8–32 VDC con histéresis.
 * - Adquisición simultánea de 4–20 mA, 0,2–4,8 V, entrada PWM (duty + Hz) y entrada de frecuencia (Hz).
 * - Diagnóstico de rotura/fuera de rango en lazos 4–20 mA y sensores 0,2–4,8 V.
 * - Salida digital ON/OFF con histéresis y salida PWM proporcional con control PI de corriente + dither.
 */
export function stepIndustrialController(
  state: IndustrialControllerState,
  cfg: IndustrialControllerStepParams
): void {
  const {
    vSup,
    vAiMa,
    vAiV,
    vInPwm,
    vInFreq,
    iLoadOut,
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

  // 1. Entrada 4–20 mA (sobre shunt interno)
  const safeShunt = Math.max(10, rShunt);
  const aiMa = (vAiMa / safeShunt) * 1000;
  state.aiMa = aiMa;
  const cmdMa = clamp01((aiMa - 4.0) / 16.0);
  const faultMa = aiMa < 3.2 || aiMa > 21.5;

  // 2. Entrada analógica 0,2–4,8 V (o 0,5–4,5 V)
  state.aiV = vAiV;
  const cmdV = clamp01((vAiV - vInMin) / Math.max(1e-3, vInMax - vInMin));
  const faultV = vAiV < 0.15 || vAiV > 4.85;

  // 3. Entrada PWM (medición de duty cycle y frecuencia con comparador con histéresis)
  const pwmHigh = state.inPwmPrevHigh ? vInPwm >= 1.5 : vInPwm > 2.5;
  state.inPwmCycleTime += dt;
  if (pwmHigh) state.inPwmHighTime += dt;
  state.inPwmTimeSinceEdge += dt;

  if (pwmHigh && !state.inPwmPrevHigh) {
    // Flanco ascendente: calcular periodo y ciclo de trabajo
    if (state.inPwmCycleTime > 2 * dt) {
      state.inPwmDuty = clamp01(state.inPwmHighTime / state.inPwmCycleTime);
      state.inPwmFreq = 1.0 / state.inPwmCycleTime;
    }
    state.inPwmHighTime = 0;
    state.inPwmCycleTime = 0;
    state.inPwmTimeSinceEdge = 0;
  } else if (!pwmHigh && state.inPwmPrevHigh) {
    state.inPwmTimeSinceEdge = 0;
  } else if (state.inPwmTimeSinceEdge > 0.05) {
    state.inPwmDuty = pwmHigh ? 1 : 0;
    state.inPwmFreq = 0;
  }
  state.inPwmPrevHigh = pwmHigh;
  const cmdPwm = clamp01((state.inPwmDuty - pwmMin) / Math.max(0.01, pwmMax - pwmMin));

  // 4. Entrada de frecuencia (Hz)
  const freqHigh = state.inFreqPrevHigh ? vInFreq >= 1.5 : vInFreq > 2.5;
  state.inFreqTimeSinceEdge += dt;
  if (freqHigh && !state.inFreqPrevHigh) {
    if (state.inFreqTimeSinceEdge > dt) {
      const rawF = 1.0 / state.inFreqTimeSinceEdge;
      state.inFreqHz = state.inFreqHz > 0 ? 0.6 * state.inFreqHz + 0.4 * rawF : rawF;
    }
    state.inFreqTimeSinceEdge = 0;
  } else if (state.inFreqTimeSinceEdge > 0.25) {
    state.inFreqHz = 0;
  }
  state.inFreqPrevHigh = freqHigh;
  const cmdFreq = clamp01(state.inFreqHz / Math.max(1, freqMax));

  // 5. Sin alimentación => estado seguro inmediato
  if (!state.powered) {
    state.fault = 'SIN ALIM.';
    state.activeCmd = 0;
    state.doActive = false;
    state.propTargetMa = 0;
    state.propMeasMa = 0;
    state.propDuty = 0;
    state.propIntErr = 0;
    return;
  }

  // 6. Selección de fuente de mando y diagnóstico activo
  let cmd = 0;
  let fault = '';
  switch (controlSource) {
    case 'ai_ma':
      if (faultMa) fault = 'FALLA 4-20mA';
      else cmd = cmdMa;
      break;
    case 'ai_v':
      if (faultV) fault = 'FALLA 0.2-4.8V';
      else cmd = cmdV;
      break;
    case 'in_pwm':
      cmd = cmdPwm;
      break;
    case 'in_freq':
      cmd = cmdFreq;
      break;
    case 'manual':
      cmd = clamp01(manualCmd);
      break;
  }

  state.fault = fault;
  state.activeCmd = fault ? 0 : cmd;

  if (fault) {
    state.doActive = false;
    state.propTargetMa = 0;
    state.propMeasMa = 0;
    state.propDuty = 0;
    state.propIntErr = 0;
    return;
  }

  // 7. Salida ON/OFF con histéresis
  if (state.doActive) {
    if (state.activeCmd < offThreshold) state.doActive = false;
  } else if (state.activeCmd >= onThreshold) {
    state.doActive = true;
  }

  // 8. Salida PWM proporcional con lazo cerrado de corriente + dither superpuesto
  const safePwmFreq = Math.max(20, pwmFreq);
  const alpha = Math.min(1, dt / (1.0 / safePwmFreq));
  state.propMeasMa = (1 - alpha) * state.propMeasMa + alpha * (iLoadOut * 1000);

  if (state.activeCmd <= 0.01) {
    state.propTargetMa = 0;
    state.propDuty = 0;
    state.propIntErr = 0;
    return;
  }

  const iBase = iMinProp + state.activeCmd * Math.max(0, iMaxProp - iMinProp);
  const iDither = ditherAmp * Math.sin(2 * Math.PI * ditherFreq * t);
  const iTarget = Math.max(0, iBase + iDither);
  state.propTargetMa = iTarget * 1000;

  // Si la salida está en circuito abierto (sin bobina conectada), mantener duty limpio proporcional
  if (Math.abs(iLoadOut) < 1e-4 && state.propDuty > 0.15) {
    state.propDuty = Math.max(0.05, Math.min(0.95, iTarget / Math.max(0.1, iMaxProp)));
    state.propIntErr = 0;
    return;
  }

  const err = iTarget - state.propMeasMa / 1000;
  state.propIntErr = Math.max(-0.5, Math.min(0.5, state.propIntErr + err * dt * 18.0));
  const dutyFF = Math.max(0, Math.min(0.95, (iTarget * 15.0) / Math.max(10, vSup)));
  state.propDuty = Math.max(0.02, Math.min(0.98, dutyFF + err * 1.2 + state.propIntErr));
}
