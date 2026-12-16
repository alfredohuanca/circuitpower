/**
 * Runtime determinístico para Microcontroladores y Placas de Desarrollo en CircuitMay.
 * Ejecuta setup() y loop() cooperativamente respetando delay(ms), millis(), pinMode(),
 * digitalRead/Write, analogRead (10/12-bit), analogWrite (PWM), dacWrite y Serial.print*.
 */

import { resolveMcuPinId } from './boards';
import {
  compileMcuSketch,
  getDefaultSketchForBoard,
  type CompiledSketch,
  type McuExpr,
  type McuStmt,
} from './sketchParser';
import type { McuBoardSpec, McuPinMode, McuRuntimeState } from './types';

class DelayYieldSignal {
  constructor(public readonly delayMs: number) {}
}

class ReturnSignal {
  constructor(public readonly value: number | boolean | string) {}
}

class BreakSignal {}
class ContinueSignal {}

const MAX_LOG_LINES = 60;
const MAX_EXEC_OPS = 2500;

export function createInitialMcuState(spec: McuBoardSpec): McuRuntimeState {
  const pinModes: Record<string, McuPinMode> = {};
  const pinOutDigital: Record<string, boolean> = {};
  const pinOutPwm: Record<string, number> = {};
  const pinOutDac: Record<string, number> = {};
  const pinInVolt: Record<string, number> = {};
  const pinInDigital: Record<string, boolean> = {};
  const pinInAdc: Record<string, number> = {};

  for (const p of spec.pins) {
    if (p.caps.includes('power') || p.caps.includes('ground')) continue;
    pinModes[p.id] = 'INPUT';
    pinOutDigital[p.id] = false;
    pinOutPwm[p.id] = 0;
    pinOutDac[p.id] = 0;
    pinInVolt[p.id] = 0;
    pinInDigital[p.id] = false;
    pinInAdc[p.id] = 0;
  }

  return {
    powered: false,
    vLogic: spec.vLogic,
    pinModes,
    pinOutDigital,
    pinOutPwm,
    pinOutDac,
    pinInVolt,
    pinInDigital,
    pinInAdc,
    serialLog: [],
    serialPartial: '',
    simTimeMs: 0,
    waitUntilMs: 0,
    setupDone: false,
    loopCount: 0,
    loopStmtIdx: 0,
    lastSource: '',
    compileError: '',
    compiledProgram: null,
    globals: {},
    pwmFreqHz: 500,
    lastResetNonce: 0,
  };
}

function resetMcuExecution(state: McuRuntimeState, spec: McuBoardSpec): void {
  const fresh = createInitialMcuState(spec);
  state.pinModes = fresh.pinModes;
  state.pinOutDigital = fresh.pinOutDigital;
  state.pinOutPwm = fresh.pinOutPwm;
  state.pinOutDac = fresh.pinOutDac;
  state.serialLog = [];
  state.serialPartial = '';
  state.waitUntilMs = state.simTimeMs;
  state.setupDone = false;
  state.loopCount = 0;
  state.loopStmtIdx = 0;
  state.globals = {};
}

export interface McuStepInput {
  vSup: number;
  usbPowered: boolean;
  pinVoltages: Record<string, number>;
  dt: number;
  pwmFreqHz: number;
  sketchCode: string;
  resetNonce: number;
}

function toNum(v: number | boolean | string): number {
  if (typeof v === 'number') return v;
  if (typeof v === 'boolean') return v ? 1 : 0;
  const parsed = Number(v);
  return Number.isFinite(parsed) ? parsed : 0;
}

function toBool(v: number | boolean | string): boolean {
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v !== 0;
  return v.length > 0 && v !== '0' && v.toUpperCase() !== 'LOW';
}

function appendSerial(state: McuRuntimeState, text: string, newline: boolean): void {
  state.serialPartial += text;
  if (newline || state.serialPartial.includes('\n')) {
    const parts = (state.serialPartial + (newline && !state.serialPartial.endsWith('\n') ? '\n' : '')).split('\n');
    state.serialPartial = parts.pop() ?? '';
    for (const ln of parts) {
      state.serialLog.push(ln);
    }
    if (state.serialLog.length > MAX_LOG_LINES) {
      state.serialLog = state.serialLog.slice(-MAX_LOG_LINES);
    }
  }
}

export function stepMcuBoard(
  state: McuRuntimeState,
  spec: McuBoardSpec,
  inp: McuStepInput
): void {
  if (inp.resetNonce !== state.lastResetNonce) {
    state.lastResetNonce = inp.resetNonce;
    resetMcuExecution(state, spec);
  }

  state.pwmFreqHz = Math.max(20, inp.pwmFreqHz);
  state.simTimeMs += inp.dt * 1000;

  const powered = inp.usbPowered || inp.vSup >= spec.vMinSupply;
  state.powered = powered;

  const adcMax = spec.adcBits === 12 ? 4095 : 1023;
  const vRef = spec.vLogic;
  const vLo = 0.3 * vRef;
  const vHi = 0.6 * vRef;

  for (const pin of spec.pins) {
    if (pin.caps.includes('power') || pin.caps.includes('ground')) continue;
    const vPin = powered ? (inp.pinVoltages[pin.id] ?? 0) : 0;
    state.pinInVolt[pin.id] = vPin;
    const prevDig = Boolean(state.pinInDigital[pin.id]);
    state.pinInDigital[pin.id] = powered ? (prevDig ? vPin >= vLo : vPin >= vHi) : false;
    const norm = Math.max(0, Math.min(1, vPin / vRef));
    state.pinInAdc[pin.id] = Math.round(norm * adcMax);
  }

  if (!powered) {
    state.setupDone = false;
    state.loopStmtIdx = 0;
    return;
  }

  // Compilar con caché si el código cambió (evita .trim() si coincide con la caché)
  let src = inp.sketchCode;
  if (src !== state.lastSource) {
    src = src.trim() ? src : getDefaultSketchForBoard(spec);
    if (src !== state.lastSource) {
      state.lastSource = src;
      const res = compileMcuSketch(src);
      state.compiledProgram = res.program;
      state.compileError = res.errors[0] ?? '';
      resetMcuExecution(state, spec);
    }
  }

  const program = state.compiledProgram as CompiledSketch | null;
  if (!program || state.compileError) return;

  // Salida rápida durante delay() sin instanciar closures del intérprete AST
  if (state.setupDone && state.simTimeMs < state.waitUntilMs) return;

  let opsCount = 0;
  const bumpOp = () => {
    if (++opsCount > MAX_EXEC_OPS) {
      throw new Error('Límite de instrucciones por paso excedido (posible bucle while infinito).');
    }
  };

  const resolveVar = (
    name: string,
    locals: Record<string, number | boolean | string>
  ): number | boolean | string => {
    if (name in locals) return locals[name];
    if (name in state.globals) return state.globals[name];
    const up = name.toUpperCase();
    if (up === 'HIGH') return 1;
    if (up === 'LOW') return 0;
    if (up === 'INPUT' || up === 'INPUT_PULLUP' || up === 'OUTPUT') return up;
    if (up === 'PI') return Math.PI;
    if (up === 'LED_BUILTIN') return spec.ledPin;
    // Si coincide con algún alias de pin de esta placa (D13, A0, GPIO2, PC13, etc.)
    const pinId = resolveMcuPinId(spec, name);
    if (pinId) return pinId;
    return 0;
  };

  const setVar = (
    name: string,
    val: number | boolean | string,
    locals: Record<string, number | boolean | string>
  ) => {
    if (name in locals) locals[name] = val;
    else state.globals[name] = val;
  };

  const evalCall = (
    rawName: string,
    args: McuExpr[],
    locals: Record<string, number | boolean | string>
  ): number | boolean | string => {
    bumpOp();
    const evArgs = args.map((a) => evalExpr(a, locals));
    const name = rawName;
    const low = name.toLowerCase();

    if (name === 'pinMode') {
      const pinId = resolveMcuPinId(spec, evArgs[0] ?? '');
      const modeRaw = String(evArgs[1] ?? 'INPUT').toUpperCase();
      if (pinId) {
        state.pinModes[pinId] =
          modeRaw === 'OUTPUT'
            ? 'OUTPUT'
            : modeRaw === 'INPUT_PULLUP'
              ? 'INPUT_PULLUP'
              : 'INPUT';
      }
      return 0;
    }

    if (name === 'digitalWrite') {
      const pinId = resolveMcuPinId(spec, evArgs[0] ?? '');
      const val = toBool(evArgs[1] ?? 0);
      if (pinId) {
        state.pinModes[pinId] = 'OUTPUT';
        state.pinOutDigital[pinId] = val;
      }
      return 0;
    }

    if (name === 'digitalRead') {
      const pinId = resolveMcuPinId(spec, evArgs[0] ?? '');
      if (!pinId) return 0;
      const mode = state.pinModes[pinId];
      if (mode === 'OUTPUT') return state.pinOutDigital[pinId] ? 1 : 0;
      return state.pinInDigital[pinId] ? 1 : 0;
    }

    if (name === 'analogRead') {
      const pinId = resolveMcuPinId(spec, evArgs[0] ?? '');
      return pinId ? (state.pinInAdc[pinId] ?? 0) : 0;
    }

    if (name === 'analogWrite') {
      const pinId = resolveMcuPinId(spec, evArgs[0] ?? '');
      const duty = Math.max(0, Math.min(255, Math.round(toNum(evArgs[1] ?? 0))));
      if (pinId) {
        const pinCfg = spec.pins.find((p) => p.id === pinId);
        if (pinCfg?.caps.includes('dac') && !pinCfg.caps.includes('pwm')) {
          state.pinModes[pinId] = 'DAC';
          state.pinOutDac[pinId] = duty;
        } else {
          state.pinModes[pinId] = 'PWM';
          state.pinOutPwm[pinId] = duty;
        }
      }
      return 0;
    }

    if (name === 'dacWrite') {
      const pinId = resolveMcuPinId(spec, evArgs[0] ?? '');
      const val = Math.max(0, Math.min(255, Math.round(toNum(evArgs[1] ?? 0))));
      if (pinId) {
        state.pinModes[pinId] = 'DAC';
        state.pinOutDac[pinId] = val;
      }
      return 0;
    }

    if (name === 'delay') {
      const ms = Math.max(0, toNum(evArgs[0] ?? 0));
      if (ms > 0) throw new DelayYieldSignal(ms);
      return 0;
    }

    if (name === 'delayMicroseconds') {
      const ms = Math.max(0, toNum(evArgs[0] ?? 0) / 1000);
      if (ms >= 0.05) throw new DelayYieldSignal(ms);
      return 0;
    }

    if (name === 'millis') return Math.floor(state.simTimeMs);
    if (name === 'micros') return Math.floor(state.simTimeMs * 1000);

    if (name === 'map') {
      const x = toNum(evArgs[0] ?? 0);
      const inMin = toNum(evArgs[1] ?? 0);
      const inMax = toNum(evArgs[2] ?? 1023);
      const outMin = toNum(evArgs[3] ?? 0);
      const outMax = toNum(evArgs[4] ?? 255);
      const span = inMax - inMin;
      return Math.abs(span) < 1e-9
        ? outMin
        : Math.trunc(((x - inMin) * (outMax - outMin)) / span + outMin);
    }

    if (name === 'constrain') {
      return Math.max(
        toNum(evArgs[1] ?? 0),
        Math.min(toNum(evArgs[2] ?? 255), toNum(evArgs[0] ?? 0))
      );
    }

    if (low === 'min') return Math.min(toNum(evArgs[0] ?? 0), toNum(evArgs[1] ?? 0));
    if (low === 'max') return Math.max(toNum(evArgs[0] ?? 0), toNum(evArgs[1] ?? 0));
    if (low === 'abs') return Math.abs(toNum(evArgs[0] ?? 0));
    if (low === 'sin') return Math.sin(toNum(evArgs[0] ?? 0));
    if (low === 'cos') return Math.cos(toNum(evArgs[0] ?? 0));
    if (low === 'sqrt') return Math.sqrt(Math.max(0, toNum(evArgs[0] ?? 0)));
    if (low === 'pow') return Math.pow(toNum(evArgs[0] ?? 0), toNum(evArgs[1] ?? 1));

    if (name === 'Serial.begin') return 0;
    if (name === 'Serial.print') {
      appendSerial(state, evArgs.map((a) => String(a)).join(' '), false);
      return 0;
    }
    if (name === 'Serial.println') {
      appendSerial(state, evArgs.map((a) => String(a)).join(' '), true);
      return 0;
    }

    // Llamada a función definida por el usuario
    const userFn = program.functions[name];
    if (userFn) {
      const fnLocals: Record<string, number | boolean | string> = {};
      userFn.params.forEach((pName, idx) => {
        fnLocals[pName] = evArgs[idx] ?? 0;
      });
      try {
        execBlock(userFn.body, fnLocals);
      } catch (sig) {
        if (sig instanceof ReturnSignal) return sig.value;
        throw sig;
      }
      return 0;
    }

    return 0;
  };

  const evalExpr = (
    expr: McuExpr,
    locals: Record<string, number | boolean | string>
  ): number | boolean | string => {
    bumpOp();
    switch (expr.kind) {
      case 'lit':
        return expr.value;
      case 'var':
        return resolveVar(expr.name, locals);
      case 'unary': {
        const v = evalExpr(expr.expr, locals);
        if (expr.op === '!') return !toBool(v);
        if (expr.op === '-') return -toNum(v);
        if (expr.op === '+') return toNum(v);
        if (expr.op === '~') return ~Math.trunc(toNum(v));
        return v;
      }
      case 'update': {
        const cur = toNum(resolveVar(expr.target, locals));
        const next = expr.op === '++' ? cur + 1 : cur - 1;
        setVar(expr.target, next, locals);
        return expr.prefix ? next : cur;
      }
      case 'assign': {
        const rhs = evalExpr(expr.expr, locals);
        if (expr.op === '=') {
          setVar(expr.target, rhs, locals);
          return rhs;
        }
        const cur = toNum(resolveVar(expr.target, locals));
        const r = toNum(rhs);
        const res =
          expr.op === '+='
            ? cur + r
            : expr.op === '-='
              ? cur - r
              : expr.op === '*='
                ? cur * r
                : Math.abs(r) < 1e-12
                  ? 0
                  : cur / r;
        setVar(expr.target, res, locals);
        return res;
      }
      case 'ternary': {
        return toBool(evalExpr(expr.cond, locals))
          ? evalExpr(expr.thenExpr, locals)
          : evalExpr(expr.elseExpr, locals);
      }
      case 'binary': {
        if (expr.op === '&&') {
          return toBool(evalExpr(expr.left, locals)) && toBool(evalExpr(expr.right, locals));
        }
        if (expr.op === '||') {
          return toBool(evalExpr(expr.left, locals)) || toBool(evalExpr(expr.right, locals));
        }
        const l = evalExpr(expr.left, locals);
        const r = evalExpr(expr.right, locals);
        switch (expr.op) {
          case '+':
            return typeof l === 'string' || typeof r === 'string'
              ? `${l}${r}`
              : toNum(l) + toNum(r);
          case '-':
            return toNum(l) - toNum(r);
          case '*':
            return toNum(l) * toNum(r);
          case '/': {
            const den = toNum(r);
            return Math.abs(den) < 1e-12 ? 0 : toNum(l) / den;
          }
          case '%': {
            const den = Math.trunc(toNum(r));
            return den === 0 ? 0 : Math.trunc(toNum(l)) % den;
          }
          case '==':
            return typeof l === 'string' && typeof r === 'string'
              ? l === r
              : Math.abs(toNum(l) - toNum(r)) < 1e-6;
          case '!=':
            return typeof l === 'string' && typeof r === 'string'
              ? l !== r
              : Math.abs(toNum(l) - toNum(r)) >= 1e-6;
          case '<':
            return toNum(l) < toNum(r);
          case '<=':
            return toNum(l) <= toNum(r);
          case '>':
            return toNum(l) > toNum(r);
          case '>=':
            return toNum(l) >= toNum(r);
          case '&':
            return Math.trunc(toNum(l)) & Math.trunc(toNum(r));
          case '|':
            return Math.trunc(toNum(l)) | Math.trunc(toNum(r));
          case '^':
            return Math.trunc(toNum(l)) ^ Math.trunc(toNum(r));
          case '<<':
            return Math.trunc(toNum(l)) << Math.trunc(toNum(r));
          case '>>':
            return Math.trunc(toNum(l)) >> Math.trunc(toNum(r));
          default:
            return 0;
        }
      }
      case 'call':
        return evalCall(expr.name, expr.args, locals);
    }
  };

  const execStmt = (stmt: McuStmt, locals: Record<string, number | boolean | string>): void => {
    bumpOp();
    switch (stmt.kind) {
      case 'block':
        execBlock(stmt.body, locals);
        break;
      case 'varDecl':
        locals[stmt.name] = stmt.init ? evalExpr(stmt.init, locals) : 0;
        break;
      case 'expr':
        evalExpr(stmt.expr, locals);
        break;
      case 'if':
        if (toBool(evalExpr(stmt.cond, locals))) {
          execStmt(stmt.thenBranch, locals);
        } else if (stmt.elseBranch) {
          execStmt(stmt.elseBranch, locals);
        }
        break;
      case 'while':
        while (toBool(evalExpr(stmt.cond, locals))) {
          try {
            execStmt(stmt.body, locals);
          } catch (sig) {
            if (sig instanceof BreakSignal) break;
            if (sig instanceof ContinueSignal) continue;
            throw sig;
          }
        }
        break;
      case 'for': {
        const forLocals = { ...locals };
        if (stmt.init) execStmt(stmt.init, forLocals);
        while (!stmt.cond || toBool(evalExpr(stmt.cond, forLocals))) {
          try {
            execStmt(stmt.body, forLocals);
          } catch (sig) {
            if (sig instanceof BreakSignal) break;
            if (!(sig instanceof ContinueSignal)) throw sig;
          }
          if (stmt.post) evalExpr(stmt.post, forLocals);
        }
        break;
      }
      case 'return':
        throw new ReturnSignal(stmt.expr ? evalExpr(stmt.expr, locals) : 0);
      case 'break':
        throw new BreakSignal();
      case 'continue':
        throw new ContinueSignal();
    }
  };

  const execBlock = (stmts: McuStmt[], locals: Record<string, number | boolean | string>): void => {
    for (const s of stmts) execStmt(s, locals);
  };

  try {
    if (!state.setupDone) {
      for (const g of program.globals) {
        state.globals[g.name] = g.init ? evalExpr(g.init, {}) : 0;
      }
      const setupFn = program.functions['setup'];
      if (setupFn) {
        try {
          execBlock(setupFn.body, {});
        } catch (sig) {
          if (!(sig instanceof DelayYieldSignal || sig instanceof ReturnSignal)) throw sig;
        }
      }
      state.setupDone = true;
      state.loopStmtIdx = 0;
    }

    if (state.simTimeMs < state.waitUntilMs) return;

    const loopFn = program.functions['loop'];
    if (!loopFn || loopFn.body.length === 0) return;

    const loopLocals: Record<string, number | boolean | string> = {};
    while (state.loopStmtIdx < loopFn.body.length) {
      try {
        execStmt(loopFn.body[state.loopStmtIdx], loopLocals);
        state.loopStmtIdx++;
      } catch (sig) {
        if (sig instanceof DelayYieldSignal) {
          state.waitUntilMs = state.simTimeMs + sig.delayMs;
          state.loopStmtIdx++;
          if (state.loopStmtIdx >= loopFn.body.length) {
            state.loopStmtIdx = 0;
            state.loopCount++;
          }
          return;
        }
        if (sig instanceof ReturnSignal) {
          state.loopStmtIdx = 0;
          state.loopCount++;
          return;
        }
        throw sig;
      }
    }

    state.loopStmtIdx = 0;
    state.loopCount++;
  } catch (err) {
    if (!(err instanceof DelayYieldSignal)) {
      state.compileError = err instanceof Error ? err.message : String(err);
    }
  }
}

export function buildMcuVisualSnapshot(
  state: McuRuntimeState,
  spec: McuBoardSpec
): Record<string, number | boolean | string> {
  const pinSummary: Record<
    string,
    { mode: McuPinMode; out: boolean; pwm: number; dac: number; v: number; adc: number; dig: boolean }
  > = {};

  for (const pin of spec.pins) {
    if (pin.caps.includes('power') || pin.caps.includes('ground')) continue;
    pinSummary[pin.id] = {
      mode: state.pinModes[pin.id] ?? 'INPUT',
      out: Boolean(state.pinOutDigital[pin.id]),
      pwm: state.pinOutPwm[pin.id] ?? 0,
      dac: state.pinOutDac[pin.id] ?? 0,
      v: Number((state.pinInVolt[pin.id] ?? 0).toFixed(2)),
      adc: state.pinInAdc[pin.id] ?? 0,
      dig: Boolean(state.pinInDigital[pin.id]),
    };
  }

  const ledMode = state.pinModes[spec.ledPin];
  const ledOn =
    state.powered &&
    (ledMode === 'PWM'
      ? (state.pinOutPwm[spec.ledPin] ?? 0) > 10
      : Boolean(state.pinOutDigital[spec.ledPin]));

  return {
    powered: state.powered,
    ledOn,
    loopCount: state.loopCount,
    simTimeMs: Math.round(state.simTimeMs),
    compileError: state.compileError,
    pinSummaryJson: JSON.stringify(pinSummary),
    serialLogJson: JSON.stringify(state.serialLog.slice(-24)),
  };
}
