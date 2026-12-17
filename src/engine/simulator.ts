/**
 * Motor de simulación de circuitos de CircuitMay (Etapa 1).
 * Análisis Nodal Modificado (MNA) + Integración Trapezoidal / Backward Euler + Newton-Raphson + Digital.
 */

import { getControllerLayout } from '../core/controllerLayout';
import { getMcuBoardSpec } from '../mcu/boards';
import { buildMcuVisualSnapshot, createInitialMcuState, stepMcuBoard } from '../mcu/runtime';
import type { McuBoardSpec, McuRuntimeState } from '../mcu/types';
import { siemensCountsToMa, siemensCountsToVolts } from '../plc/analog';
import { getPlcLayout, normalizePlcAddress, type PlcLayout } from '../plc/layout';
import { buildPlcVisualSnapshot, createInitialPlcState, stepPlcModular } from '../plc/runtime';
import type { PlcExecutionMode, PlcRuntimeState } from '../plc/types';
import { extractNetlist, type NetlistResult } from '../core/netlist';
import type {
  ComponentDefinition,
  ComponentInstance,
  CosimDomainAdapter,
  IntegrationMethod,
  ScopeSample,
  Sheet,
  SimError,
  SimulationConfig,
  SimulationFrame,
} from '../core/types';
import {
  createInitialControllerState,
  evalAnalogVoltageSensor,
  evalDcDcConverter,
  evalDigitalSensor3W,
  evalFuelLevel010V,
  evalLoopTransmitter420,
  evalThresholdSwitch2W,
  stepIndustrialController,
  type ControllerControlSource,
  type DigitalSensor3WOutputType,
  type IndustrialControllerState,
} from '../models/industrial';
import { evalDiode, evalIGBT, evalMosfetChannel } from '../models/semiconductors';
import { factorizeLU, solveLU, type LUFactorization } from './linearSolver';
import { MNASystem } from './mnaMatrix';
import { CompiledWireFlow, compileWireFlow } from './wireFlow';

interface RuntimeState {
  // Capacitores e inductores (memoria de integración)
  vPrev: number;
  iPrev: number;
  // Inductores acoplados (transformador)
  iPrev2: number;
  vPrev2: number;
  // Motor DC
  omega: number; // rad/s
  iaPrev: number;
  vaPrev: number;
  // Digital / temporizadores / tiristores
  prevClk: boolean;
  qState: boolean;
  count: number;
  latched: boolean;
  // Relé / contactor
  relayClosed: boolean;
  // Fusible quemado
  blown: boolean;
  // Válvulas, interruptores de proceso y controladores industriales
  spoolPos: number;
  iFilt: number;
  swClosed: boolean;
  swInit: boolean;
  ctrl?: IndustrialControllerState;
  plc?: PlcRuntimeState;
  mcu?: McuRuntimeState;
  mcuStepAccumSec?: number;
  // Instrumentos virtuales (True-RMS, frecuencímetro, vatímetro)
  rmsSq: number;
  pAvg: number;
  freqHz: number;
  duty: number;
  mPrevHigh: boolean;
  mHighTime: number;
  mCycleTime: number;
  mTimeSinceEdge: number;
}

interface CompiledElement {
  comp: ComponentInstance;
  def: ComponentDefinition;
  nodes: number[];
  /** Cachés de especificación para evitar búsquedas/allocations por paso */
  mcuSpec?: McuBoardSpec;
  mcuPinVoltBuf?: Record<string, number>;
  plcLayout?: PlcLayout;
  /** Índice de fila de fuente de voltaje en MNA (-1 si no usa) */
  vIdx: number;
  /** Índices extra para dispositivos con múltiples fuentes (ej. trifásica, transformador, 4-bit counter) */
  extraVIdx: number[];
  state: RuntimeState;
}

const NONLINEAR_MODEL_TYPES = new Set([
  'diode',
  'zener',
  'led',
  'bridge_rectifier',
  'bjt_npn',
  'bjt_pnp',
  'mosfet_n',
  'mosfet_p',
  'jfet_n',
  'igbt',
  'igbt_half_bridge',
  'igbt_3phase_bridge',
  'scr',
  'triac',
  'diac',
  'opamp',
  'comparator',
  'sensor_4_20ma',
  'sensor_volt',
  'sensor_fuel_0_10v',
  'sensor_prox_3w',
  'rocker_switch',
  'diode_dual',
  'dcdc_converter',
  'industrial_controller',
]);

export class CircuitSimulator {
  private sheet: Sheet | null = null;
  private getDef: ((id: string) => ComponentDefinition | undefined) | null = null;
  private netlist: NetlistResult | null = null;
  private elements: CompiledElement[] = [];
  private mna: MNASystem | null = null;
  private nodeRemap: Int32Array = new Int32Array(0);
  private hasNonlinear = false;
  private compiledWireFlow: CompiledWireFlow | null = null;
  private luCache: LUFactorization | null = null;
  private lastMatrixA: Float64Array = new Float64Array(0);
  private xGuessBuf: Float64Array = new Float64Array(0);
  private solBuf: Float64Array = new Float64Array(0);
  private lastSolution: Float64Array<ArrayBufferLike> = new Float64Array(0);
  private time = 0;
  private stepCount = 0;
  private errors: SimError[] = [];
  private config: SimulationConfig = {
    dt: 20e-6,
    stepsPerFrame: 25,
    integration: 'trapezoidal',
    maxNewtonIterations: 25,
  };
  private cosimAdapters: CosimDomainAdapter[] = [];
  private trackedScopeIds: Set<string> = new Set();

  /** Gancho arquitectónico para registrar dominios de co-simulación (Etapas 2–6) */
  registerCosimAdapter(adapter: CosimDomainAdapter): void {
    this.cosimAdapters.push(adapter);
  }

  setConfig(patch: Partial<SimulationConfig>): void {
    this.config = { ...this.config, ...patch };
  }

  setTrackedScopes(componentIds: string[]): void {
    this.trackedScopeIds = new Set(componentIds);
  }

  getTime(): number {
    return this.time;
  }

  /**
   * Compila una hoja del esquema en el sistema MNA.
   */
  loadCircuit(
    sheet: Sheet,
    getDef: (id: string) => ComponentDefinition | undefined,
    preserveTime = false
  ): SimError[] {
    this.sheet = sheet;
    this.getDef = getDef;
    this.errors = [];
    if (!preserveTime) {
      this.time = 0;
      this.stepCount = 0;
    }

    const netlist = extractNetlist(sheet, getDef);
    this.netlist = netlist;

    if (sheet.components.length === 0) {
      this.elements = [];
      this.mna = null;
      this.compiledWireFlow = null;
      this.luCache = null;
      this.nodeRemap = new Int32Array(0);
      return [];
    }

    if (!netlist.hasGround) {
      this.errors.push({
        code: 'NO_GROUND',
        message: 'Falta referencia a tierra (GND) en el circuito.',
      });
      this.elements = [];
      this.mna = null;
      this.compiledWireFlow = null;
      this.luCache = null;
      this.nodeRemap = new Int32Array(0);
      return this.errors;
    }

    // Poda de pines sueltos de MCU/PLC para evitar matrices MNA enormes O(N^3)
    const connectedNodes = new Set<number>();
    for (const nid of Object.values(netlist.wireNodes)) connectedNodes.add(nid);
    for (const nid of Object.values(netlist.namedNets)) connectedNodes.add(nid);
    for (const [nidStr, cnt] of Object.entries(netlist.nodePinCounts)) {
      if (cnt > 1) connectedNodes.add(Number(nidStr));
    }

    const keepOrigNodes = new Set<number>();
    for (const comp of sheet.components) {
      const def = getDef(comp.definitionId);
      if (!def || def.modelType === 'placeholder') continue;
      const origNodes = netlist.componentPinNodes[comp.id] ?? [];
      if (def.modelType === 'mcu_board' || def.modelType === 'plc_modular') {
        for (let i = 0; i < origNodes.length; i++) {
          const nid = origNodes[i];
          if (nid > 0 && (i < 2 || connectedNodes.has(nid))) {
            keepOrigNodes.add(nid);
          }
        }
      } else {
        for (const nid of origNodes) {
          if (nid > 0) keepOrigNodes.add(nid);
        }
      }
    }

    const remap = new Int32Array(netlist.nodeCount + 1);
    remap[0] = 0;
    let compactNodeCount = 0;
    for (let orig = 1; orig <= netlist.nodeCount; orig++) {
      if (keepOrigNodes.has(orig)) {
        remap[orig] = ++compactNodeCount;
      } else {
        remap[orig] = -1;
      }
    }
    this.nodeRemap = remap;

    // Asignar índices de fuentes de voltaje (branch currents)
    let vsrcCount = 0;
    const compiled: CompiledElement[] = [];
    let anyNonlinear = false;

    for (const comp of sheet.components) {
      const def = getDef(comp.definitionId);
      if (!def || def.modelType === 'placeholder') continue;
      const origNodes = netlist.componentPinNodes[comp.id] ?? [];
      const nodes = origNodes.map((nid) => (nid > 0 ? remap[nid] : nid));
      if (NONLINEAR_MODEL_TYPES.has(def.modelType)) anyNonlinear = true;
      let vIdx = -1;
      const extraVIdx: number[] = [];

      switch (def.modelType) {
        case 'vsource_dc':
        case 'vsource_ac':
        case 'vsource_pwm':
        case 'vcc':
        case 'vcvs':
        case 'ccvs':
        case 'opamp':
        case 'comparator':
        case 'regulator':
        case 'timer555':
        case 'clock':
        case 'logic_input':
        case 'gate_and':
        case 'gate_or':
        case 'gate_not':
        case 'gate_nand':
        case 'gate_nor':
        case 'gate_xor':
        case 'gate_xnor':
        case 'gate_buffer':
          vIdx = vsrcCount++;
          break;
        case 'vsource_3phase':
          vIdx = vsrcCount++;
          extraVIdx.push(vsrcCount++, vsrcCount++);
          break;
        case 'ff_d':
        case 'ff_jk':
          vIdx = vsrcCount++; // Q
          extraVIdx.push(vsrcCount++); // Q#
          break;
        case 'counter_4bit':
          vIdx = vsrcCount++; // Q0
          extraVIdx.push(vsrcCount++, vsrcCount++, vsrcCount++); // Q1, Q2, Q3
          break;
        case 'transformer':
          vIdx = vsrcCount++; // Relación ideal V_s = ratio * V_p
          break;
        default:
          break;
      }

      const mcuSpec = def.modelType === 'mcu_board' ? getMcuBoardSpec(def.id) : undefined;
      const plcLayout =
        def.modelType === 'plc_modular' ? getPlcLayout(comp.params, def.fixedParams) : undefined;
      const initV = Number(comp.params.initialVoltage ?? 0);
      compiled.push({
        comp,
        def,
        nodes,
        mcuSpec,
        mcuPinVoltBuf: mcuSpec ? {} : undefined,
        plcLayout,
        vIdx,
        extraVIdx,
        state: {
          vPrev: Number.isFinite(initV) ? initV : 0,
          iPrev: 0,
          iPrev2: 0,
          vPrev2: 0,
          omega: 0,
          iaPrev: 0,
          vaPrev: 0,
          prevClk: false,
          qState: false,
          count: 0,
          latched: false,
          relayClosed: false,
          blown: false,
          spoolPos: 0,
          iFilt: 0,
          swClosed: false,
          swInit: false,
          ctrl:
            def.modelType === 'industrial_controller'
              ? createInitialControllerState()
              : undefined,
          plc:
            def.modelType === 'plc_modular'
              ? createInitialPlcState()
              : undefined,
          mcu: mcuSpec ? createInitialMcuState(mcuSpec) : undefined,
          mcuStepAccumSec: 0,
          rmsSq: 0,
          pAvg: 0,
          freqHz: 0,
          duty: 0,
          mPrevHigh: false,
          mHighTime: 0,
          mCycleTime: 0,
          mTimeSinceEdge: 0,
        },
      });
    }

    this.elements = compiled;
    this.hasNonlinear = anyNonlinear;
    this.mna = new MNASystem(compactNodeCount, vsrcCount);
    this.lastSolution = new Float64Array(this.mna.size);
    this.xGuessBuf = new Float64Array(this.mna.size);
    this.solBuf = new Float64Array(this.mna.size);
    this.lastMatrixA = new Float64Array(0);
    this.luCache = null;
    this.compiledWireFlow = compileWireFlow(sheet, getDef);
    for (const adapter of this.cosimAdapters) adapter.reset();

    return this.errors;
  }

  /** Actualiza el estado interactivo en vivo (interruptores, potenciómetros, entradas lógicas, controladores) */
  updateLiveState(componentId: string, patch: Record<string, number | boolean | string>): void {
    for (const el of this.elements) {
      if (el.comp.id === componentId) {
        el.comp.liveState = { ...(el.comp.liveState ?? {}), ...patch };
      }
    }
  }

  /** Reinicia el tiempo y el estado de capacitores/inductores/digitales */
  reset(): void {
    this.time = 0;
    this.stepCount = 0;
    this.errors = [];
    this.lastSolution.fill(0);
    for (const el of this.elements) {
      const initV = Number(el.comp.params.initialVoltage ?? 0);
      el.state = {
        vPrev: Number.isFinite(initV) ? initV : 0,
        iPrev: 0,
        iPrev2: 0,
        vPrev2: 0,
        omega: 0,
        iaPrev: 0,
        vaPrev: 0,
        prevClk: false,
        qState: false,
        count: 0,
        latched: false,
        relayClosed: false,
        blown: false,
        spoolPos: 0,
        iFilt: 0,
        swClosed: false,
        swInit: false,
        ctrl:
          el.def.modelType === 'industrial_controller'
            ? createInitialControllerState()
            : undefined,
        plc:
          el.def.modelType === 'plc_modular'
            ? createInitialPlcState()
            : undefined,
        mcu: el.mcuSpec ? createInitialMcuState(el.mcuSpec) : undefined,
        mcuStepAccumSec: 0,
        rmsSq: 0,
        pAvg: 0,
        freqHz: 0,
        duty: 0,
        mPrevHigh: false,
        mHighTime: 0,
        mCycleTime: 0,
        mTimeSinceEdge: 0,
      };
    }
    for (const adapter of this.cosimAdapters) adapter.reset();
  }

  private getNumParam(el: CompiledElement, key: string, fallback: number): number {
    const raw = el.comp.params[key];
    if (raw !== undefined && Number.isFinite(Number(raw))) return Number(raw);
    const defVal = el.def.params.find((d) => d.key === key)?.defaultValue;
    if (defVal !== undefined && Number.isFinite(Number(defVal))) return Number(defVal);
    return fallback;
  }

  private getBoolParam(el: CompiledElement, key: string, fallback: boolean): boolean {
    const raw = el.comp.params[key];
    if (raw !== undefined) return Boolean(raw);
    const fixed = el.def.fixedParams?.[key];
    if (fixed !== undefined) return Boolean(fixed);
    const defVal = el.def.params.find((d) => d.key === key)?.defaultValue;
    if (defVal !== undefined) return Boolean(defVal);
    return fallback;
  }

  private getNodeV(x: Float64Array, node: number): number {
    if (node <= 0 || node > (this.mna?.nodeCount ?? 0)) return 0;
    return x[node - 1];
  }

  private evalWaveform(el: CompiledElement, t: number): number {
    const p = el.comp.params;
    const amp = Number(p.amplitude ?? 10);
    const freq = Number(p.frequency ?? 60);
    const offset = Number(p.offset ?? 0);
    const phaseRad = (Number(p.phase ?? 0) * Math.PI) / 180;
    const wave = String(p.waveform ?? 'sine');
    const period = 1 / Math.max(1e-6, freq);
    const frac = (((t + phaseRad / (2 * Math.PI * freq)) % period) + period) % period / period;

    switch (wave) {
      case 'square':
        return offset + (frac < 0.5 ? amp : -amp);
      case 'triangle':
        return offset + amp * (frac < 0.25 ? 4 * frac : frac < 0.75 ? 2 - 4 * frac : 4 * frac - 4);
      case 'sawtooth':
        return offset + amp * (2 * frac - 1);
      case 'pulse':
        return offset + (frac < 0.2 ? amp : 0);
      case 'noise':
        return offset + amp * (Math.sin(t * 98765.4321) * Math.cos(t * 12345.6789));
      case 'sine':
      default:
        return offset + amp * Math.sin(2 * Math.PI * freq * t + phaseRad);
    }
  }

  private evalPWM(el: CompiledElement, t: number): number {
    const p = el.comp.params;
    const freq = Math.max(1e-3, Number(p.frequency ?? 5000));
    const duty = Math.max(0, Math.min(1, Number(p.duty ?? 0.5)));
    const vHigh = Number(p.vHigh ?? 15);
    const vLow = Number(p.vLow ?? 0);
    const phaseDeg = Number(p.phase ?? 0);
    const deadTime = Math.max(0, Number(p.deadTime ?? 0));
    const period = 1 / freq;
    const shift = (phaseDeg / 360) * period;
    const tMod = (((t - shift) % period) + period) % period;

    // Aplicar tiempo muerto al inicio del pulso activo
    const activeStart = deadTime;
    const activeEnd = Math.max(activeStart, duty * period - deadTime * 0.5);
    return tMod >= activeStart && tMod < activeEnd ? vHigh : vLow;
  }

  /**
   * Ejecuta un único paso de tiempo dt y actualiza el estado interno.
   */
  step(dt = this.config.dt): boolean {
    if (!this.mna || !this.netlist) return false;
    if (this.errors.length > 0) return false;

    const mna = this.mna;
    const tNext = this.time + dt;
    const isTrap = this.config.integration === 'trapezoidal';
    const hasNonlinear = this.hasNonlinear;

    const maxIter = hasNonlinear ? this.config.maxNewtonIterations : 1;
    if (this.xGuessBuf.length !== mna.size) this.xGuessBuf = new Float64Array(mna.size);
    if (this.solBuf.length !== mna.size) this.solBuf = new Float64Array(mna.size);
    const xGuess = this.xGuessBuf;
    xGuess.set(this.lastSolution);
    let converged = false;

    for (let iter = 0; iter < maxIter; iter++) {
      mna.clear();
      mna.stampGmin(1e-11);

      for (let i = 0; i < this.elements.length; i++) {
        this.stampElement(mna, this.elements[i], xGuess, tNext, dt, isTrap);
      }

      // Reutilizar factorización LU previa cuando la matriz A no cambió (p.ej. circuitos lineales o entre conmutaciones)
      let matrixSame =
        this.luCache !== null &&
        this.luCache.ok &&
        this.luCache.n === mna.size &&
        this.lastMatrixA.length === mna.A.length;
      if (matrixSame) {
        const A = mna.A;
        const prevA = this.lastMatrixA;
        for (let i = 0; i < A.length; i++) {
          if (A[i] !== prevA[i]) {
            matrixSame = false;
            break;
          }
        }
      }

      if (!matrixSame) {
        this.luCache = factorizeLU(mna.A, mna.size, this.luCache);
        if (!this.luCache.ok) {
          const isVLoop = (this.luCache.singularIndex ?? 0) >= mna.nodeCount;
          this.errors = [
            {
              code: isVLoop ? 'VOLTAGE_LOOP' : 'SINGULAR_MATRIX',
              message: isVLoop
                ? 'Lazo de fuentes de voltaje sin resistencia.'
                : 'Matriz singular: verifique nodos flotantes o cortocircuitos.',
            },
          ];
          return false;
        }
        if (this.lastMatrixA.length !== mna.A.length) {
          this.lastMatrixA = new Float64Array(mna.A.length);
        }
        this.lastMatrixA.set(mna.A);
      }

      const solX = solveLU(this.luCache!, mna.b, this.solBuf);

      // Verificar convergencia en nodos
      let maxDiff = 0;
      for (let i = 0; i < mna.nodeCount; i++) {
        const diff = Math.abs(solX[i] - xGuess[i]);
        if (diff > maxDiff) maxDiff = diff;
      }

      // Amortiguamiento suave si la iteración oscila
      if (hasNonlinear && iter > 8 && maxDiff > 1.0) {
        for (let i = 0; i < solX.length; i++) {
          xGuess[i] = 0.5 * xGuess[i] + 0.5 * solX[i];
        }
      } else {
        xGuess.set(solX);
      }

      if (!hasNonlinear || maxDiff < 1e-4) {
        converged = true;
        break;
      }
    }

    if (!converged && hasNonlinear) {
      // Aceptar última iteración si es finita, o reportar fallo si divergió
      let allFinite = true;
      for (let i = 0; i < xGuess.length; i++) {
        if (!Number.isFinite(xGuess[i])) {
          allFinite = false;
          break;
        }
      }
      if (!allFinite) {
        this.errors = [
          {
            code: 'CONVERGENCE_FAILED',
            message: 'Convergencia fallida en Newton-Raphson.',
          },
        ];
        return false;
      }
    }

    // Actualizar estados reactivos, mecánicos y digitales para el siguiente paso
    this.commitStates(xGuess, dt, isTrap);
    this.lastSolution.set(xGuess);
    this.time = tNext;
    this.stepCount++;

    // Co-simulación (gancho Etapas 2–6)
    if (this.cosimAdapters.length > 0) {
      const inputs: Record<string, number> = {};
      for (let i = 1; i <= mna.nodeCount; i++) inputs[`N${i}`] = this.getNodeV(xGuess, i);
      for (const adapter of this.cosimAdapters) adapter.step(this.time, dt, inputs);
    }

    return true;
  }

  private stampElement(
    mna: MNASystem,
    el: CompiledElement,
    x: Float64Array,
    t: number,
    dt: number,
    isTrap: boolean
  ): void {
    const n = el.nodes;
    const p = el.comp.params;
    const live = el.comp.liveState ?? {};
    const type = el.def.modelType;

    switch (type) {
      case 'resistor':
      case 'lamp': {
        if (n.length < 2) return;
        mna.stampResistor(n[0], n[1], Number(p.resistance ?? 1000));
        break;
      }
      case 'potentiometer': {
        if (n.length < 3) return;
        const rTot = Math.max(1, Number(p.resistance ?? 10000));
        const pos = Math.max(
          0.005,
          Math.min(0.995, Number(live.position ?? p.position ?? 0.5))
        );
        mna.stampResistor(n[0], n[2], rTot * pos);
        mna.stampResistor(n[2], n[1], rTot * (1 - pos));
        break;
      }
      case 'capacitor': {
        if (n.length < 2) return;
        const C = Math.max(1e-15, Number(p.capacitance ?? 1e-6));
        if (isTrap) {
          const gEq = (2 * C) / dt;
          const iEq = gEq * el.state.vPrev + el.state.iPrev;
          mna.stampConductance(n[0], n[1], gEq);
          // I_cap = gEq * V - iEq => fuente de corriente de n1 hacia n0 igual a iEq
          mna.stampCurrent(n[1], n[0], iEq);
        } else {
          const gEq = C / dt;
          const iEq = gEq * el.state.vPrev;
          mna.stampConductance(n[0], n[1], gEq);
          mna.stampCurrent(n[1], n[0], iEq);
        }
        break;
      }
      case 'inductor':
      case 'valve_prop':
      case 'valve_onoff': {
        if (n.length < 2) return;
        const isValve = type === 'valve_prop' || type === 'valve_onoff';
        const L = Math.max(1e-12, Number(p.inductance ?? (isValve ? 0.035 : 1e-3)));
        const rSer = Math.max(
          0,
          Number(isValve ? p.resistance ?? 14 : p.seriesR ?? 0.01)
        );
        if (isTrap) {
          const rEq = (2 * L) / dt + rSer;
          const gEq = 1 / rEq;
          // V_L = L di/dt + rSer*i => (V + Vprev)/2 = (L/dt)(I - Iprev) + rSer*(I+Iprev)/2
          const iHist =
            (((2 * L) / dt - rSer) * el.state.iPrev + el.state.vPrev) / rEq;
          mna.stampConductance(n[0], n[1], gEq);
          mna.stampCurrent(n[0], n[1], iHist);
        } else {
          const rEq = L / dt + rSer;
          const gEq = 1 / rEq;
          const iHist = ((L / dt) * el.state.iPrev) / rEq;
          mna.stampConductance(n[0], n[1], gEq);
          mna.stampCurrent(n[0], n[1], iHist);
        }
        break;
      }
      case 'transformer': {
        if (n.length < 4 || el.vIdx < 0) return;
        const ratio = Number(p.ratio ?? 0.1);
        const lp = Math.max(1e-4, Number(p.lp ?? 1));
        // Inductancia magnetizante en primario
        const gMag = dt / (2 * lp);
        mna.stampConductance(n[0], n[1], gMag + 1e-6);
        mna.stampCurrent(n[0], n[1], el.state.iPrev + gMag * el.state.vPrev);
        // Transformador ideal acoplado: V(s1)-V(s2) = ratio*(V(p1)-V(p2)), I_p = -ratio * I_s
        const k = mna.nodeCount + el.vIdx;
        if (n[2] > 0) {
          mna.A[(n[2] - 1) * mna.size + k] += 1;
          mna.A[k * mna.size + (n[2] - 1)] += 1;
        }
        if (n[3] > 0) {
          mna.A[(n[3] - 1) * mna.size + k] -= 1;
          mna.A[k * mna.size + (n[3] - 1)] -= 1;
        }
        if (n[0] > 0) {
          mna.A[(n[0] - 1) * mna.size + k] -= ratio;
          mna.A[k * mna.size + (n[0] - 1)] -= ratio;
        }
        if (n[1] > 0) {
          mna.A[(n[1] - 1) * mna.size + k] += ratio;
          mna.A[k * mna.size + (n[1] - 1)] += ratio;
        }
        break;
      }
      case 'vsource_dc': {
        if (n.length < 2 || el.vIdx < 0) return;
        mna.stampVoltageSource(n[0], n[1], el.vIdx, Number(p.voltage ?? 5));
        break;
      }
      case 'vcc': {
        if (n.length < 1 || el.vIdx < 0) return;
        mna.stampVoltageSource(n[0], 0, el.vIdx, Number(p.voltage ?? 5));
        break;
      }
      case 'vsource_ac': {
        if (n.length < 2 || el.vIdx < 0) return;
        mna.stampVoltageSource(n[0], n[1], el.vIdx, this.evalWaveform(el, t));
        break;
      }
      case 'vsource_pwm': {
        if (n.length < 2 || el.vIdx < 0) return;
        mna.stampVoltageSource(n[0], n[1], el.vIdx, this.evalPWM(el, t));
        break;
      }
      case 'vsource_3phase': {
        if (n.length < 4 || el.vIdx < 0) return;
        const amp = Number(p.amplitude ?? 169.7);
        const freq = Number(p.frequency ?? 60);
        const w = 2 * Math.PI * freq;
        mna.stampVoltageSource(n[0], n[3], el.vIdx, amp * Math.sin(w * t));
        mna.stampVoltageSource(n[1], n[3], el.extraVIdx[0], amp * Math.sin(w * t - (2 * Math.PI) / 3));
        mna.stampVoltageSource(n[2], n[3], el.extraVIdx[1], amp * Math.sin(w * t + (2 * Math.PI) / 3));
        break;
      }
      case 'isource_dc': {
        if (n.length < 2) return;
        mna.stampCurrent(n[0], n[1], Number(p.current ?? 0.01));
        break;
      }
      case 'sensor_4_20ma': {
        // Pines: 0 = Pin 1 (L+ / +24VDC), 1 = Pin 2 (OUT / L-, salida 4–20 mA)
        if (n.length < 2) return;
        const vLoop = this.getNodeV(x, n[0]) - this.getNodeV(x, n[1]);
        const val = Number(live.value ?? this.getNumParam(el, 'value', 20));
        const stamp = evalLoopTransmitter420(
          vLoop,
          val,
          this.getNumParam(el, 'minVal', -50),
          this.getNumParam(el, 'maxVal', 150),
          this.getNumParam(el, 'iMin', 0.004),
          this.getNumParam(el, 'iMax', 0.02),
          this.getNumParam(el, 'vDrop', 8.0)
        );
        mna.stampConductance(n[0], n[1], stamp.gEq);
        mna.stampCurrent(n[0], n[1], stamp.iEq);
        break;
      }
      case 'sensor_volt': {
        // Pines: 0=V+, 1=OUT, 2=GND
        if (n.length < 3) return;
        mna.stampResistor(n[0], n[2], 1000);
        const vSup = this.getNodeV(x, n[0]) - this.getNodeV(x, n[2]);
        const val = Number(live.value ?? p.value ?? 125);
        const res = evalAnalogVoltageSensor(
          vSup,
          val,
          Number(p.minVal ?? 0),
          Number(p.maxVal ?? 250),
          Number(p.vMinOut ?? 0.2),
          Number(p.vMaxOut ?? 4.8),
          Number(p.rOut ?? 100)
        );
        mna.stampConductance(n[1], n[2], res.gOut);
        mna.stampCurrent(n[2], n[1], res.iEq);
        break;
      }
      case 'sensor_fuel_0_10v': {
        // Pines: 0=Pin1 (+24V), 1=Pin2 (0V), 2=Pin3 (0-10V), 3=Pin4 (FULL 0V)
        if (n.length < 4) return;
        mna.stampResistor(n[0], n[1], 1000);
        const vSup = this.getNodeV(x, n[0]) - this.getNodeV(x, n[1]);
        const levelPct = Number(live.value ?? p.value ?? 50);
        const res = evalFuelLevel010V(
          vSup,
          levelPct,
          Number(p.vEmpty ?? 1.0),
          Number(p.vFull ?? 10.0),
          Number(p.vMinSupply ?? 12.0),
          Number(p.fullThreshold ?? 95),
          Number(p.rOut ?? 100)
        );
        mna.stampConductance(n[2], n[1], res.gOut);
        mna.stampCurrent(n[1], n[2], res.iEq);
        mna.stampResistor(n[3], n[1], res.fullContactClosed ? 2.0 : 1e8);
        break;
      }
      case 'sensor_prox_3w': {
        // Pines: 0=+24V, 1=0V, 2=OUT
        if (n.length < 3) return;
        mna.stampResistor(n[0], n[1], 2400);
        const vSup = this.getNodeV(x, n[0]) - this.getNodeV(x, n[1]);
        const active = Boolean(live.active ?? p.active ?? false);
        const outType = String(el.def.fixedParams?.outputType ?? 'pnp_pushpull') as DigitalSensor3WOutputType;
        const res = evalDigitalSensor3W(vSup, active, outType, Number(p.vMinSupply ?? 10));
        mna.stampResistor(n[0], n[2], res.rToPos);
        mna.stampResistor(n[2], n[1], res.rToNeg);
        break;
      }
      case 'sensor_switch_2w': {
        // Pines: 0=Pin1, 1=Pin2
        if (n.length < 2) return;
        const swMode = String(el.def.fixedParams?.switchMode ?? 'binary');
        let closed = false;
        if (swMode === 'threshold') {
          closed = evalThresholdSwitch2W(
            el.state.swClosed,
            el.state.swInit,
            Number(live.value ?? p.value ?? 0),
            Number(p.closeAt ?? 92),
            Number(p.openAt ?? 87),
            Boolean(el.def.fixedParams?.normallyClosed ?? false)
          );
        } else {
          closed = Boolean(live.closed ?? p.closed ?? false);
        }
        mna.stampResistor(n[0], n[1], closed ? Number(p.rOn ?? 0.05) : 1e8);
        break;
      }
      case 'rocker_switch': {
        const variant = String(el.def.fixedParams?.rockerVariant ?? '1p_onoff');
        const pos = Number(live.pos ?? p.pos ?? 0);
        const stampLed = (aIdx: number, kIdx: number) => {
          if (n[aIdx] === undefined || n[kIdx] === undefined) return;
          const vd = this.getNodeV(x, n[aIdx]) - this.getNodeV(x, n[kIdx]);
          const led = evalDiode(vd, 2.0, 1800);
          mna.stampConductance(n[aIdx], n[kIdx], led.gEq);
          mna.stampCurrent(n[aIdx], n[kIdx], led.iEq);
        };
        if (variant === '1p_mom' || variant === '1p_onoff') {
          if (n.length < 6) return;
          mna.stampResistor(n[0], n[1], pos !== 0 ? 0.05 : 1e8);
          stampLed(2, 3);
          stampLed(4, 5);
        } else if (variant === '2w_mom') {
          if (n.length < 7) return;
          mna.stampResistor(n[0], n[1], pos === -1 ? 0.05 : 1e8);
          mna.stampResistor(n[1], n[2], pos === 1 ? 0.05 : 1e8);
          stampLed(3, 4);
          stampLed(5, 6);
        } else if (variant === '2p_onoff') {
          if (n.length < 8) return;
          mna.stampResistor(n[0], n[1], pos !== 0 ? 0.05 : 1e8);
          mna.stampResistor(n[2], n[3], pos !== 0 ? 0.05 : 1e8);
          stampLed(4, 5);
          stampLed(6, 7);
        } else if (variant === 'wiper_dpdt') {
          if (n.length < 10) return;
          mna.stampResistor(n[0], n[1], pos === 1 ? 0.05 : 1e8);
          mna.stampResistor(n[1], n[2], pos === -1 ? 0.05 : 1e8);
          mna.stampResistor(n[3], n[4], pos === 1 ? 0.05 : 1e8);
          mna.stampResistor(n[4], n[5], pos === -1 ? 0.05 : 1e8);
          stampLed(6, 7);
          stampLed(8, 9);
        }
        break;
      }
      case 'dcdc_converter': {
        // Pines: 0=24V+, 1=24V-, 2=12V+, 3=12V-
        if (n.length < 4) return;
        const vIn = this.getNodeV(x, n[0]) - this.getNodeV(x, n[1]);
        const res = evalDcDcConverter(
          vIn,
          this.getNumParam(el, 'vOut', 12),
          this.getNumParam(el, 'vMinIn', 18),
          this.getNumParam(el, 'rOut', 0.02)
        );
        mna.stampResistor(n[0], n[1], 1000);
        if (res.active && el.state.iPrev > 0) {
          const iInLoad = (el.state.iPrev * res.vTarget) / (0.85 * Math.max(12, vIn));
          mna.stampCurrent(n[0], n[1], iInLoad);
        }
        mna.stampConductance(n[2], n[3], res.gOut);
        mna.stampCurrent(n[3], n[2], res.iEq);
        mna.stampResistor(n[1], n[3], 1e5);
        break;
      }
      case 'industrial_controller': {
        // Pines: 0=V+, 1=GND, 2..=entradas dinámicas, siguientes=salidas dinámicas
        if (n.length < 2 || !el.state.ctrl) return;
        const ctrl = el.state.ctrl;
        const layout = getControllerLayout(p);
        mna.stampResistor(n[0], n[1], 240);

        const rShunt = Math.max(10, Number(p.rShunt ?? 250));
        for (let i = 0; i < layout.inputs.length; i++) {
          const pinNode = n[2 + i];
          if (pinNode === undefined) continue;
          const ch = layout.inputs[i];
          if (ch.kind === 'ai_ma') mna.stampResistor(pinNode, n[1], rShunt);
          else if (ch.kind === 'ai_v') mna.stampResistor(pinNode, n[1], 1e5);
          else mna.stampResistor(pinNode, n[1], 1e4);
        }

        const vSupNow = this.getNodeV(x, n[0]) - this.getNodeV(x, n[1]);
        const vMinSup = Number(p.vMinSupply ?? 9.0);
        const vRef = Number(p.vRef ?? 5.0);
        const pwmFreq = Math.max(20, Number(p.pwmFreq ?? 150));
        const phase = (((t * pwmFreq) % 1) + 1) % 1;

        const outBase = 2 + layout.inputs.length;
        for (let i = 0; i < layout.outputs.length; i++) {
          const pinNode = n[outBase + i];
          if (pinNode === undefined) continue;
          const ch = layout.outputs[i];
          if (ch.kind === 'vref') {
            if (vSupNow >= vMinSup) {
              const gRef = 0.1;
              mna.stampConductance(pinNode, n[1], gRef);
              mna.stampCurrent(n[1], pinNode, gRef * vRef);
            } else {
              mna.stampResistor(pinNode, n[1], 1e4);
            }
          } else if (ch.kind === 'do_onoff') {
            const active = ctrl.powered && Boolean(ctrl.doStates[ch.id]);
            if (active) {
              mna.stampResistor(n[0], pinNode, 0.25);
              mna.stampResistor(pinNode, n[1], 1e5);
            } else {
              mna.stampResistor(n[0], pinNode, 1e6);
              mna.stampResistor(pinNode, n[1], 1e4);
            }
          } else if (ch.kind === 'pwm_prop') {
            const duty = ctrl.propStates[ch.id]?.duty ?? 0;
            if (ctrl.powered && duty > 0.005) {
              if (phase < duty) {
                mna.stampResistor(n[0], pinNode, 0.25);
                mna.stampResistor(pinNode, n[1], 1e6);
              } else {
                mna.stampResistor(n[0], pinNode, 1e6);
                mna.stampResistor(pinNode, n[1], 0.3);
              }
            } else {
              mna.stampResistor(n[0], pinNode, 1e6);
              mna.stampResistor(pinNode, n[1], 1e4);
            }
          }
        }
        break;
      }
      case 'plc_modular': {
        if (n.length < 2 || !el.state.plc) return;
        const plc = el.state.plc;
        const layout = el.plcLayout ?? getPlcLayout(p, el.def.fixedParams);
        mna.stampResistor(n[0], n[1], 120);

        const rShunt = Math.max(10, Number(p.rShunt ?? 250));
        for (let i = 0; i < layout.inputs.length; i++) {
          const pinNode = n[2 + i];
          if (pinNode === undefined || pinNode <= 0) continue;
          const ch = layout.inputs[i];
          if (ch.kind === 'ai_4_20ma') mna.stampResistor(pinNode, n[1], rShunt);
          else if (ch.kind === 'ai_0_10v') mna.stampResistor(pinNode, n[1], 1e5);
          else mna.stampResistor(pinNode, n[1], 4700);
        }

        const vSupNow = Math.max(0, this.getNodeV(x, n[0]) - this.getNodeV(x, n[1]));
        const outBase = 2 + layout.inputs.length;
        for (let i = 0; i < layout.outputs.length; i++) {
          const pinNode = n[outBase + i];
          if (pinNode === undefined || pinNode <= 0) continue;
          const ch = layout.outputs[i];
          const addr = normalizePlcAddress(ch.address);
          if (ch.kind === 'do_24v') {
            const active = plc.powered && plc.cpuRun && Boolean(plc.mem.Q[addr]);
            if (active) {
              mna.stampResistor(n[0], pinNode, 0.25);
              mna.stampResistor(pinNode, n[1], 1e5);
            } else {
              mna.stampResistor(n[0], pinNode, 1e6);
              mna.stampResistor(pinNode, n[1], 1e4);
            }
          } else if (ch.kind === 'ao_0_10v') {
            if (plc.powered && plc.cpuRun) {
              const vOut = siemensCountsToVolts(plc.mem.QW[addr] ?? 0);
              const gOut = 0.1;
              mna.stampConductance(pinNode, n[1], gOut);
              mna.stampCurrent(n[1], pinNode, gOut * vOut);
            } else {
              mna.stampResistor(pinNode, n[1], 1e4);
            }
          } else if (ch.kind === 'ao_4_20ma') {
            if (plc.powered && plc.cpuRun) {
              const iTarget = siemensCountsToMa(plc.mem.QW[addr] ?? 0) / 1000;
              const vPin = this.getNodeV(x, pinNode) - this.getNodeV(x, n[1]);
              const vMaxComp = Math.max(2, vSupNow - 2.0);
              if (vPin < vMaxComp) {
                mna.stampCurrent(n[0], pinNode, iTarget);
                mna.stampResistor(pinNode, n[1], 1e5);
              } else {
                mna.stampConductance(pinNode, n[1], 0.05);
                mna.stampCurrent(n[1], pinNode, 0.05 * vMaxComp);
              }
            } else {
              mna.stampResistor(pinNode, n[1], 1e4);
            }
          }
        }
        break;
      }
      case 'mcu_board': {
        if (n.length < 2 || !el.state.mcu) return;
        const spec = el.mcuSpec ?? getMcuBoardSpec(el.def.id);
        if (!spec) return;
        const mcu = el.state.mcu;
        const live = el.comp.liveState ?? {};
        const usbPowered = live.usbPowered !== undefined ? Boolean(live.usbPowered) : Boolean(p.usbPowered ?? true);
        if (usbPowered) {
          const gPwr = 2.0;
          mna.stampConductance(n[0], n[1], gPwr);
          mna.stampCurrent(n[1], n[0], gPwr * spec.vLogic);
        } else {
          mna.stampResistor(n[0], n[1], 100);
        }

        const pwmFreq = Math.max(20, Number(p.pwmFreqHz ?? 500));
        const phase = (((t * pwmFreq) % 1) + 1) % 1;

        for (let idx = 2; idx < spec.pins.length; idx++) {
          const pinNode = n[idx];
          if (pinNode === undefined || pinNode <= 0) continue;
          const pinCfg = spec.pins[idx];
          const mode = mcu.pinModes[pinCfg.id] ?? 'INPUT';
          if (!mcu.powered) {
            mna.stampResistor(pinNode, n[1], 1e5);
            continue;
          }
          if (mode === 'OUTPUT') {
            const outV = mcu.pinOutDigital[pinCfg.id] ? spec.vLogic : 0;
            const gOut = 1 / 25;
            mna.stampConductance(pinNode, n[1], gOut);
            if (outV > 0) mna.stampCurrent(n[1], pinNode, gOut * outV);
          } else if (mode === 'PWM') {
            const duty = (mcu.pinOutPwm[pinCfg.id] ?? 0) / 255;
            const outV = duty >= 0.996 ? spec.vLogic : duty <= 0.004 ? 0 : phase < duty ? spec.vLogic : 0;
            const gOut = 1 / 25;
            mna.stampConductance(pinNode, n[1], gOut);
            if (outV > 0) mna.stampCurrent(n[1], pinNode, gOut * outV);
          } else if (mode === 'DAC') {
            const outV = ((mcu.pinOutDac[pinCfg.id] ?? 0) / 255) * spec.vLogic;
            const gOut = 1 / 50;
            mna.stampConductance(pinNode, n[1], gOut);
            if (outV > 0) mna.stampCurrent(n[1], pinNode, gOut * outV);
          } else if (mode === 'INPUT_PULLUP') {
            const gPull = 1 / 30000;
            mna.stampConductance(pinNode, n[1], gPull + 1e-6);
            mna.stampCurrent(n[1], pinNode, gPull * spec.vLogic);
          } else {
            mna.stampResistor(pinNode, n[1], 1e6);
          }
        }
        break;
      }
      case 'vcvs': {
        if (n.length < 4 || el.vIdx < 0) return;
        mna.stampVCVS(n[2], n[3], n[0], n[1], el.vIdx, Number(p.gain ?? 10));
        break;
      }
      case 'vccs': {
        if (n.length < 4) return;
        mna.stampVCCS(n[2], n[3], n[0], n[1], Number(p.gain ?? 0.01));
        break;
      }
      case 'ccvs': {
        if (n.length < 4 || el.vIdx < 0) return;
        const rSense = 0.01;
        mna.stampResistor(n[0], n[1], rSense);
        mna.stampVCVS(n[2], n[3], n[0], n[1], el.vIdx, Number(p.gain ?? 100) / rSense);
        break;
      }
      case 'cccs': {
        if (n.length < 4) return;
        const rSense = 0.01;
        mna.stampResistor(n[0], n[1], rSense);
        mna.stampVCCS(n[2], n[3], n[0], n[1], Number(p.gain ?? 10) / rSense);
        break;
      }
      case 'diode':
      case 'led':
      case 'zener': {
        if (n.length < 2) return;
        const vd = this.getNodeV(x, n[0]) - this.getNodeV(x, n[1]);
        const stamp = evalDiode(
          vd,
          Number(p.vf ?? 0.7),
          Number(p.rs ?? 0.1),
          type === 'zener' ? Number(p.vz ?? 5.1) : 0
        );
        mna.stampConductance(n[0], n[1], stamp.gEq);
        mna.stampCurrent(n[0], n[1], stamp.iEq);
        break;
      }
      case 'diode_dual': {
        // Pines: 0=A1, 1=K1, 2=A2, 3=K2
        if (n.length < 4) return;
        const vf = Number(p.vf ?? 0.64);
        const rs = Number(p.rs ?? 0.05);
        const d1 = evalDiode(this.getNodeV(x, n[0]) - this.getNodeV(x, n[1]), vf, rs);
        mna.stampConductance(n[0], n[1], d1.gEq);
        mna.stampCurrent(n[0], n[1], d1.iEq);
        const d2 = evalDiode(this.getNodeV(x, n[2]) - this.getNodeV(x, n[3]), vf, rs);
        mna.stampConductance(n[2], n[3], d2.gEq);
        mna.stampCurrent(n[2], n[3], d2.iEq);
        break;
      }
      case 'bridge_rectifier': {
        // Pines: 0=AC1, 1=AC2, 2=DC+, 3=DC-
        if (n.length < 4) return;
        const vf = Number(p.vf ?? 0.7);
        const rs = Number(p.rs ?? 0.05);
        const pairs: [number, number][] = [
          [n[0], n[2]], // AC1 -> DC+
          [n[1], n[2]], // AC2 -> DC+
          [n[3], n[0]], // DC- -> AC1
          [n[3], n[1]], // DC- -> AC2
        ];
        for (const [na, nk] of pairs) {
          const vd = this.getNodeV(x, na) - this.getNodeV(x, nk);
          const s = evalDiode(vd, vf, rs);
          mna.stampConductance(na, nk, s.gEq);
          mna.stampCurrent(na, nk, s.iEq);
        }
        break;
      }
      case 'bjt_npn':
      case 'bjt_pnp': {
        // Pines: 0=Base, 1=Colector, 2=Emisor
        if (n.length < 3) return;
        const isPnp = type === 'bjt_pnp';
        const sign = isPnp ? -1 : 1;
        const beta = Math.max(5, Number(p.beta ?? 100));
        const vbeOn = Number(p.vbeOn ?? 0.7);
        const vbe = sign * (this.getNodeV(x, n[0]) - this.getNodeV(x, n[2]));
        const vce = sign * (this.getNodeV(x, n[1]) - this.getNodeV(x, n[2]));

        // Diodo Base-Emisor
        const be = evalDiode(vbe, vbeOn, 2.0);
        if (!isPnp) {
          mna.stampConductance(n[0], n[2], be.gEq);
          mna.stampCurrent(n[0], n[2], be.iEq);
        } else {
          mna.stampConductance(n[2], n[0], be.gEq);
          mna.stampCurrent(n[2], n[0], be.iEq);
        }

        // Corriente de colector con saturación suave en Vce ~ 0.2V
        const satFactor = Math.tanh(Math.max(0, vce) / 0.15);
        const dSat = (1 - satFactor * satFactor) / 0.15;
        const icTarget = beta * Math.max(0, be.current) * satFactor;
        const gce = Math.max(1e-7, beta * Math.max(0, be.current) * (vce > 0 ? dSat : 0));
        const gm = beta * (be.current > 0 ? be.gEq : 0) * satFactor;

        if (!isPnp) {
          mna.stampConductance(n[1], n[2], gce);
          mna.stampVCCS(n[1], n[2], n[0], n[2], gm);
          mna.stampCurrent(n[1], n[2], icTarget - gce * vce - gm * vbe);
        } else {
          mna.stampConductance(n[2], n[1], gce);
          mna.stampVCCS(n[2], n[1], n[2], n[0], gm);
          mna.stampCurrent(n[2], n[1], icTarget - gce * vce - gm * vbe);
        }
        break;
      }
      case 'mosfet_n':
      case 'mosfet_p':
      case 'jfet_n': {
        // Pines: 0=Gate, 1=Drain, 2=Source
        if (n.length < 3) return;
        const isP = type === 'mosfet_p';
        const vgs = this.getNodeV(x, n[0]) - this.getNodeV(x, n[2]);
        const vds = this.getNodeV(x, n[1]) - this.getNodeV(x, n[2]);
        const vth = this.getNumParam(el, 'vth', 2.0);
        const ron = this.getNumParam(el, 'ron', 0.05);
        const res = evalMosfetChannel(vgs, vds, vth, ron, isP);

        mna.stampConductance(n[0], n[2], 1e-8); // Impedancia alta de gate
        mna.stampConductance(n[1], n[2], res.gds);
        mna.stampVCCS(n[1], n[2], n[0], n[2], res.gm);
        mna.stampCurrent(n[1], n[2], res.iEq);

        // Diodo parásito de cuerpo real en MOSFETs (N-ch: S->D, P-ch: D->S)
        const hasBodyDiode = type !== 'jfet_n' && this.getBoolParam(el, 'hasBodyDiode', false);
        if (hasBodyDiode) {
          const dVf = this.getNumParam(el, 'diodeVf', 0.9);
          const dRs = Math.max(0.03, ron);
          if (isP) {
            const dRes = evalDiode(vds, dVf, dRs);
            mna.stampConductance(n[1], n[2], dRes.gEq);
            mna.stampCurrent(n[1], n[2], dRes.iEq);
          } else {
            const dRes = evalDiode(-vds, dVf, dRs);
            mna.stampConductance(n[2], n[1], dRes.gEq);
            mna.stampCurrent(n[2], n[1], dRes.iEq);
          }
        }
        break;
      }
      case 'igbt': {
        // Pines: 0=Gate, 1=Colector, 2=Emisor
        if (n.length < 3) return;
        const vge = this.getNodeV(x, n[0]) - this.getNodeV(x, n[2]);
        const vce = this.getNodeV(x, n[1]) - this.getNodeV(x, n[2]);
        const ron = this.getNumParam(el, 'ron', 0.03);
        const res = evalIGBT(
          vge,
          vce,
          this.getNumParam(el, 'vth', 5.0),
          this.getNumParam(el, 'vcesat', 1.5),
          ron
        );
        mna.stampConductance(n[0], n[2], 1e-8);
        mna.stampConductance(n[1], n[2], res.gce);
        mna.stampVCCS(n[1], n[2], n[0], n[2], res.gm);
        mna.stampCurrent(n[1], n[2], res.iEq);

        const hasDiode = this.getBoolParam(el, 'hasDiode', false);
        if (hasDiode) {
          const dRes = evalDiode(-vce, this.getNumParam(el, 'diodeVf', 1.8), Math.max(0.02, ron));
          mna.stampConductance(n[2], n[1], dRes.gEq);
          mna.stampCurrent(n[2], n[1], dRes.iEq);
        }
        break;
      }
      case 'igbt_half_bridge': {
        // Pines: 0=DC+, 1=DC-, 2=OUT, 3=GH, 4=GL (entradas aisladas respecto a DC-/GND)
        if (n.length < 5) return;
        const vth = Number(p.vth ?? 5.0);
        const vcesat = Number(p.vcesat ?? 1.5);
        const ron = Number(p.ron ?? 0.03);
        const diodeVf = Number(p.diodeVf ?? 0.9);
        const vRef = this.getNodeV(x, n[1]);
        const vgh = this.getNodeV(x, n[3]) - vRef;
        const vgl = this.getNodeV(x, n[4]) - vRef;

        // IGBT superior (DC+ -> OUT) + Diodo antiparalelo (OUT -> DC+)
        const vceH = this.getNodeV(x, n[0]) - this.getNodeV(x, n[2]);
        const qH = evalIGBT(vgh, vceH, vth, vcesat, ron);
        mna.stampConductance(n[0], n[2], qH.gce);
        mna.stampVCCS(n[0], n[2], n[3], n[1], qH.gm);
        mna.stampCurrent(n[0], n[2], qH.iEq);
        const dH = evalDiode(-vceH, diodeVf, ron);
        mna.stampConductance(n[2], n[0], dH.gEq);
        mna.stampCurrent(n[2], n[0], dH.iEq);

        // IGBT inferior (OUT -> DC-) + Diodo antiparalelo (DC- -> OUT)
        const vceL = this.getNodeV(x, n[2]) - this.getNodeV(x, n[1]);
        const qL = evalIGBT(vgl, vceL, vth, vcesat, ron);
        mna.stampConductance(n[2], n[1], qL.gce);
        mna.stampVCCS(n[2], n[1], n[4], n[1], qL.gm);
        mna.stampCurrent(n[2], n[1], qL.iEq);
        const dL = evalDiode(-vceL, diodeVf, ron);
        mna.stampConductance(n[1], n[2], dL.gEq);
        mna.stampCurrent(n[1], n[2], dL.iEq);

        // Impedancia de compuerta
        mna.stampConductance(n[3], n[1], 1e-6);
        mna.stampConductance(n[4], n[1], 1e-6);
        break;
      }
      case 'igbt_3phase_bridge': {
        // Pines: 0=DC+, 1=DC-, 2=U, 3=V, 4=W, 5=GH_U, 6=GL_U, 7=GH_V, 8=GL_V, 9=GH_W, 10=GL_W
        if (n.length < 11) return;
        const vth = Number(p.vth ?? 5.0);
        const vcesat = Number(p.vcesat ?? 1.5);
        const ron = Number(p.ron ?? 0.03);
        const diodeVf = Number(p.diodeVf ?? 0.9);
        const vRef = this.getNodeV(x, n[1]);
        const legs: [number, number, number][] = [
          [n[2], n[5], n[6]], // U
          [n[3], n[7], n[8]], // V
          [n[4], n[9], n[10]], // W
        ];
        for (const [nOut, nGH, nGL] of legs) {
          const vgh = this.getNodeV(x, nGH) - vRef;
          const vgl = this.getNodeV(x, nGL) - vRef;

          const vceH = this.getNodeV(x, n[0]) - this.getNodeV(x, nOut);
          const qH = evalIGBT(vgh, vceH, vth, vcesat, ron);
          mna.stampConductance(n[0], nOut, qH.gce);
          mna.stampVCCS(n[0], nOut, nGH, n[1], qH.gm);
          mna.stampCurrent(n[0], nOut, qH.iEq);
          const dH = evalDiode(-vceH, diodeVf, ron);
          mna.stampConductance(nOut, n[0], dH.gEq);
          mna.stampCurrent(nOut, n[0], dH.iEq);

          const vceL = this.getNodeV(x, nOut) - this.getNodeV(x, n[1]);
          const qL = evalIGBT(vgl, vceL, vth, vcesat, ron);
          mna.stampConductance(nOut, n[1], qL.gce);
          mna.stampVCCS(nOut, n[1], nGL, n[1], qL.gm);
          mna.stampCurrent(nOut, n[1], qL.iEq);
          const dL = evalDiode(-vceL, diodeVf, ron);
          mna.stampConductance(n[1], nOut, dL.gEq);
          mna.stampCurrent(n[1], nOut, dL.iEq);

          mna.stampConductance(nGH, n[1], 1e-6);
          mna.stampConductance(nGL, n[1], 1e-6);
        }
        break;
      }
      case 'scr':
      case 'triac': {
        if (n.length < 3) return;
        const vg = this.getNodeV(x, n[0]) - this.getNodeV(x, n[2]);
        const vak = this.getNodeV(x, n[1]) - this.getNodeV(x, n[2]);
        const on = el.state.latched || Math.abs(vg) > Number(p.vBreak ?? 1.5);
        const cond = type === 'scr' ? on && vak > 0 : on;
        mna.stampResistor(n[1], n[2], cond ? 0.1 : 1e7);
        mna.stampResistor(n[0], n[2], 1000);
        break;
      }
      case 'diac': {
        if (n.length < 2) return;
        const v = this.getNodeV(x, n[0]) - this.getNodeV(x, n[1]);
        const cond = Math.abs(v) > Number(p.vBreak ?? 32);
        mna.stampResistor(n[0], n[1], cond ? 10 : 1e7);
        break;
      }
      case 'optocoupler': {
        if (n.length < 4) return;
        const vd = this.getNodeV(x, n[0]) - this.getNodeV(x, n[1]);
        const led = evalDiode(vd, 1.2, 5);
        mna.stampConductance(n[0], n[1], led.gEq);
        mna.stampCurrent(n[0], n[1], led.iEq);
        const ctr = Number(p.ctr ?? 1.0);
        const cond = led.current > 0.001 ? Math.min(1, led.current * ctr * 50) : 0;
        mna.stampResistor(n[2], n[3], cond > 0.05 ? 20 / cond : 1e7);
        break;
      }
      case 'opamp': {
        // Pines: 0=+, 1=-, 2=OUT
        if (n.length < 3 || el.vIdx < 0) return;
        const gain = Number(p.gain ?? 1e5);
        const vMax = Number(p.vMax ?? 15);
        const vMin = Number(p.vMin ?? -15);
        const vDiff = this.getNodeV(x, n[0]) - this.getNodeV(x, n[1]);
        const vLin = gain * vDiff;
        if (vLin > vMax) {
          mna.stampVoltageSource(n[2], 0, el.vIdx, vMax);
        } else if (vLin < vMin) {
          mna.stampVoltageSource(n[2], 0, el.vIdx, vMin);
        } else {
          mna.stampVCVS(n[2], 0, n[0], n[1], el.vIdx, gain);
        }
        mna.stampConductance(n[0], n[1], 1e-8);
        break;
      }
      case 'comparator': {
        if (n.length < 3 || el.vIdx < 0) return;
        const vDiff = this.getNodeV(x, n[0]) - this.getNodeV(x, n[1]);
        const vOut = vDiff >= 0 ? Number(p.vHigh ?? 5) : Number(p.vLow ?? 0);
        mna.stampVoltageSource(n[2], 0, el.vIdx, vOut);
        break;
      }
      case 'regulator': {
        // Pines: 0=IN, 1=OUT, 2=GND
        if (n.length < 3 || el.vIdx < 0) return;
        const vIn = this.getNodeV(x, n[0]) - this.getNodeV(x, n[2]);
        const target = Number(p.vOut ?? 5);
        const dropout = Number(p.dropout ?? 1.5);
        const vOut =
          target >= 0
            ? Math.max(0, Math.min(target, vIn - dropout))
            : Math.min(0, Math.max(target, vIn + dropout));
        mna.stampVoltageSource(n[1], n[2], el.vIdx, vOut);
        mna.stampResistor(n[0], n[2], 1000);
        break;
      }
      case 'timer555': {
        // Pines: 0=TRIG, 1=THR, 2=OUT, 3=VCC, 4=GND
        if (n.length < 5 || el.vIdx < 0) return;
        const vcc = Math.max(3, this.getNodeV(x, n[3]) - this.getNodeV(x, n[4]));
        const outV = el.state.qState ? vcc : 0;
        mna.stampVoltageSource(n[2], n[4], el.vIdx, outV);
        mna.stampResistor(n[3], n[4], 15000);
        break;
      }
      case 'switch_spst':
      case 'pushbutton': {
        if (n.length < 2) return;
        const closed = Boolean(live.closed ?? p.closed ?? false);
        mna.stampResistor(n[0], n[1], closed ? Number(p.rOn ?? 0.01) : 1e8);
        break;
      }
      case 'switch_spdt': {
        // 0=COM, 1=NO, 2=NC
        if (n.length < 3) return;
        const pos = Boolean(live.position ?? p.position ?? false);
        mna.stampResistor(n[0], n[1], pos ? 0.01 : 1e8);
        mna.stampResistor(n[0], n[2], pos ? 1e8 : 0.01);
        break;
      }
      case 'relay': {
        // 0=A1, 1=A2, 2=COM, 3=NO, 4=NC
        if (n.length < 5) return;
        mna.stampResistor(n[0], n[1], Number(p.coilR ?? 360));
        mna.stampResistor(n[2], n[3], el.state.relayClosed ? 0.02 : 1e8);
        mna.stampResistor(n[2], n[4], el.state.relayClosed ? 1e8 : 0.02);
        break;
      }
      case 'relay_dpdt': {
        // 0=A1, 1=A2, 2=11, 3=14, 4=12, 5=21, 6=24, 7=22
        if (n.length < 8) return;
        mna.stampResistor(n[0], n[1], Number(p.coilR ?? 600));
        mna.stampResistor(n[2], n[3], el.state.relayClosed ? 0.02 : 1e8);
        mna.stampResistor(n[2], n[4], el.state.relayClosed ? 1e8 : 0.02);
        mna.stampResistor(n[5], n[6], el.state.relayClosed ? 0.02 : 1e8);
        mna.stampResistor(n[5], n[7], el.state.relayClosed ? 1e8 : 0.02);
        break;
      }
      case 'relay_spst': {
        // 0=A1, 1=A2, 2=1, 3=2
        if (n.length < 4) return;
        mna.stampResistor(n[0], n[1], Number(p.coilR ?? 80));
        mna.stampResistor(n[2], n[3], el.state.relayClosed ? Number(p.rOn ?? 0.005) : 1e8);
        break;
      }
      case 'contactor': {
        // 0=A1, 1=A2, 2=L1, 3=T1, 4=L2, 5=T2, 6=L3, 7=T3
        if (n.length < 8) return;
        mna.stampResistor(n[0], n[1], Number(p.coilR ?? 200));
        const rContact = el.state.relayClosed ? 0.01 : 1e8;
        mna.stampResistor(n[2], n[3], rContact);
        mna.stampResistor(n[4], n[5], rContact);
        mna.stampResistor(n[6], n[7], rContact);
        break;
      }
      case 'fuse': {
        if (n.length < 2) return;
        mna.stampResistor(n[0], n[1], el.state.blown ? 1e8 : Number(p.resistance ?? 0.02));
        break;
      }
      case 'motor_dc': {
        // Modelo electromecánico: V = Ra*i + La*di/dt + Ke*omega
        if (n.length < 2) return;
        const ra = Math.max(0.1, Number(p.ra ?? 2.0));
        const la = Math.max(1e-4, Number(p.la ?? 0.005));
        const ke = Number(p.ke ?? 0.05);
        const emf = ke * el.state.omega;
        const rEq = la / dt + ra;
        const gEq = 1 / rEq;
        // i = (V - emf + (La/dt)*iaPrev) / rEq
        const iSrc = ((la / dt) * el.state.iaPrev - emf) / rEq;
        mna.stampConductance(n[0], n[1], gEq);
        mna.stampCurrent(n[0], n[1], iSrc);
        break;
      }
      case 'clock': {
        if (n.length < 1 || el.vIdx < 0) return;
        const freq = Math.max(0.05, Number(p.frequency ?? 2));
        const vHigh = Number(p.vHigh ?? 5);
        const high = Math.floor(t * freq * 2) % 2 === 0;
        mna.stampVoltageSource(n[0], 0, el.vIdx, high ? vHigh : 0);
        break;
      }
      case 'logic_input': {
        if (n.length < 1 || el.vIdx < 0) return;
        const state = Boolean(live.state ?? p.state ?? false);
        const vHigh = Number(p.vHigh ?? 5);
        mna.stampVoltageSource(n[0], 0, el.vIdx, state ? vHigh : 0);
        break;
      }
      case 'gate_and':
      case 'gate_or':
      case 'gate_nand':
      case 'gate_nor':
      case 'gate_xor':
      case 'gate_xnor': {
        if (n.length < 3 || el.vIdx < 0) return;
        const vHigh = Number(p.vHigh ?? 5);
        const th = vHigh * 0.5;
        const a = this.getNodeV(x, n[0]) >= th;
        const b = this.getNodeV(x, n[1]) >= th;
        let y = false;
        if (type === 'gate_and') y = a && b;
        else if (type === 'gate_or') y = a || b;
        else if (type === 'gate_nand') y = !(a && b);
        else if (type === 'gate_nor') y = !(a || b);
        else if (type === 'gate_xor') y = a !== b;
        else if (type === 'gate_xnor') y = a === b;
        mna.stampVoltageSource(n[2], 0, el.vIdx, y ? vHigh : 0);
        break;
      }
      case 'gate_not':
      case 'gate_buffer': {
        if (n.length < 2 || el.vIdx < 0) return;
        const vHigh = Number(p.vHigh ?? 5);
        const a = this.getNodeV(x, n[0]) >= vHigh * 0.5;
        const y = type === 'gate_not' ? !a : a;
        mna.stampVoltageSource(n[1], 0, el.vIdx, y ? vHigh : 0);
        break;
      }
      case 'ff_d':
      case 'ff_jk': {
        if (el.vIdx < 0 || el.extraVIdx.length < 1) return;
        const vHigh = Number(p.vHigh ?? 5);
        const qIdx = type === 'ff_d' ? 2 : 3;
        const qnIdx = type === 'ff_d' ? 3 : 4;
        mna.stampVoltageSource(n[qIdx], 0, el.vIdx, el.state.qState ? vHigh : 0);
        mna.stampVoltageSource(n[qnIdx], 0, el.extraVIdx[0], el.state.qState ? 0 : vHigh);
        break;
      }
      case 'counter_4bit': {
        // 0=CLK, 1=RST, 2=Q0, 3=Q1, 4=Q2, 5=Q3
        if (n.length < 6 || el.vIdx < 0) return;
        const vHigh = Number(p.vHigh ?? 5);
        const c = el.state.count;
        mna.stampVoltageSource(n[2], 0, el.vIdx, (c & 1) ? vHigh : 0);
        mna.stampVoltageSource(n[3], 0, el.extraVIdx[0], (c & 2) ? vHigh : 0);
        mna.stampVoltageSource(n[4], 0, el.extraVIdx[1], (c & 4) ? vHigh : 0);
        mna.stampVoltageSource(n[5], 0, el.extraVIdx[2], (c & 8) ? vHigh : 0);
        break;
      }
      case 'voltmeter':
      case 'voltmeter_ac':
      case 'freq_counter':
        if (n.length >= 2) mna.stampResistor(n[0], n[1], 1e7);
        break;
      case 'ammeter':
      case 'ammeter_ac':
      case 'probe_i':
        if (n.length >= 2) mna.stampResistor(n[0], n[1], 0.001);
        break;
      case 'wattmeter':
        if (n.length >= 4) {
          mna.stampResistor(n[0], n[1], 0.001); // Bobina corriente I+ -> I-
          mna.stampResistor(n[2], n[3], 1e7); // Bobina voltaje V+ -> V-
        } else if (n.length >= 2) {
          mna.stampResistor(n[0], n[1], 1e7);
        }
        break;
      case 'ohmmeter':
        if (n.length >= 2) {
          // Fuente de prueba realista de baja tensión: Voc = 2.5 V, Isc = testCurrent (1 mA -> Rref = 2.5 kΩ)
          const iTest = Math.max(1e-6, Number(p.testCurrent ?? 0.001));
          const rRef = 2.5 / iTest;
          mna.stampResistor(n[0], n[1], rRef);
          mna.stampCurrent(n[1], n[0], iTest);
        }
        break;
      case 'multimeter':
        if (n.length >= 2) {
          const mode = String(p.mode ?? 'v_dc');
          if (mode === 'i_dc' || mode === 'i_ac') {
            mna.stampResistor(n[0], n[1], 0.001);
          } else if (mode === 'ohm') {
            mna.stampResistor(n[0], n[1], 2500);
            mna.stampCurrent(n[1], n[0], 0.001);
          } else {
            mna.stampResistor(n[0], n[1], 1e7);
          }
        }
        break;
      case 'oscilloscope':
        if (n.length >= 3) {
          mna.stampResistor(n[0], n[2], 1e7);
          mna.stampResistor(n[1], n[2], 1e7);
        }
        break;
      case 'logic_analyzer':
        for (let k = 0; k < n.length; k++) {
          mna.stampResistor(n[k], 0, 1e7);
        }
        break;
      default:
        break;
    }
  }

  private commitStates(x: Float64Array, dt: number, isTrap: boolean): void {
    for (const el of this.elements) {
      const n = el.nodes;
      const p = el.comp.params;
      const type = el.def.modelType;

      switch (type) {
        case 'capacitor': {
          if (n.length < 2) break;
          const C = Math.max(1e-15, Number(p.capacitance ?? 1e-6));
          const vNew = this.getNodeV(x, n[0]) - this.getNodeV(x, n[1]);
          const iNew = isTrap
            ? ((2 * C) / dt) * (vNew - el.state.vPrev) - el.state.iPrev
            : (C / dt) * (vNew - el.state.vPrev);
          el.state.vPrev = vNew;
          el.state.iPrev = iNew;
          break;
        }
        case 'inductor':
        case 'valve_prop':
        case 'valve_onoff': {
          if (n.length < 2) break;
          const isValve = type === 'valve_prop' || type === 'valve_onoff';
          const L = Math.max(1e-12, Number(p.inductance ?? (isValve ? 0.035 : 1e-3)));
          const rSer = Math.max(
            0,
            Number(isValve ? p.resistance ?? 14 : p.seriesR ?? 0.01)
          );
          const vNew = this.getNodeV(x, n[0]) - this.getNodeV(x, n[1]);
          const iNew = isTrap
            ? (vNew + el.state.vPrev + ((2 * L) / dt - rSer) * el.state.iPrev) /
              ((2 * L) / dt + rSer)
            : (vNew + (L / dt) * el.state.iPrev) / (L / dt + rSer);
          el.state.vPrev = vNew;
          el.state.iPrev = iNew;

          if (isValve) {
            const alpha = Math.min(1, dt / 0.015);
            el.state.iFilt = el.state.iFilt + (Math.abs(iNew) - el.state.iFilt) * alpha;
            if (type === 'valve_prop') {
              const iMin = Number(p.iMin ?? 0.2);
              const iMax = Number(p.iMax ?? 0.8);
              el.state.spoolPos = Math.max(
                0,
                Math.min(1, (el.state.iFilt - iMin) / Math.max(0.05, iMax - iMin))
              );
            } else {
              const vPickup = Number(p.vPickup ?? 14);
              const vDrop = Number(p.vDrop ?? 6);
              const vCoil = Math.abs(vNew);
              if (vCoil >= vPickup) el.state.relayClosed = true;
              else if (vCoil <= vDrop) el.state.relayClosed = false;
            }
          }
          break;
        }
        case 'industrial_controller': {
          if (n.length < 2 || !el.state.ctrl) break;
          const live = el.comp.liveState ?? {};
          const layout = getControllerLayout(p);
          const v0 = this.getNodeV(x, n[0]);
          const v1 = this.getNodeV(x, n[1]);

          const inputVoltages: Record<string, number> = {};
          for (let i = 0; i < layout.inputs.length; i++) {
            const pinNode = n[2 + i];
            inputVoltages[layout.inputs[i].id] =
              pinNode !== undefined ? this.getNodeV(x, pinNode) - v1 : 0;
          }

          const pwmFreq = Math.max(20, Number(p.pwmFreq ?? 150));
          const tNext = this.time + dt;
          const phase = (((tNext * pwmFreq) % 1) + 1) % 1;

          const propLoadCurrents: Record<string, number> = {};
          const outBase = 2 + layout.inputs.length;
          for (let i = 0; i < layout.outputs.length; i++) {
            const ch = layout.outputs[i];
            if (ch.kind !== 'pwm_prop') continue;
            const pinNode = n[outBase + i];
            const vOut = pinNode !== undefined ? this.getNodeV(x, pinNode) : v1;
            const duty = el.state.ctrl.propStates[ch.id]?.duty ?? 0;
            const propActive = el.state.ctrl.powered && duty > 0.005;
            const highOn = propActive && phase < duty;
            propLoadCurrents[ch.id] = highOn
              ? (v0 - vOut) / 0.25
              : propActive
                ? (v1 - vOut) / 0.3
                : (v1 - vOut) / 1e4;
          }

          stepIndustrialController(el.state.ctrl, {
            channels: layout.channels,
            vSup: v0 - v1,
            inputVoltages,
            propLoadCurrents,
            t: tNext,
            dt,
            controlSource: String(
              live.controlSource ?? p.controlSource ?? 'ai_ma'
            ) as ControllerControlSource,
            manualCmd: Number(live.manualCmd ?? p.manualCmd ?? 0.5),
            vMinSupply: Number(p.vMinSupply ?? 9.0),
            rShunt: Number(p.rShunt ?? 250),
            vInMin: Number(p.vInMin ?? 0.2),
            vInMax: Number(p.vInMax ?? 4.8),
            pwmMin: Number(p.pwmMin ?? 0.05),
            pwmMax: Number(p.pwmMax ?? 0.95),
            freqMax: Number(p.freqMax ?? 1000),
            onThreshold: Number(p.onThreshold ?? 0.5),
            offThreshold: Number(p.offThreshold ?? 0.4),
            pwmFreq,
            iMinProp: Number(p.iMinProp ?? 0.2),
            iMaxProp: Number(p.iMaxProp ?? 1.2),
            ditherFreq: Number(p.ditherFreq ?? 100),
            ditherAmp: Number(p.ditherAmp ?? 0.035),
          });
          break;
        }
        case 'plc_modular': {
          if (n.length < 2 || !el.state.plc) break;
          const live = el.comp.liveState ?? {};
          const layout = el.plcLayout ?? getPlcLayout(p, el.def.fixedParams);
          const v0 = this.getNodeV(x, n[0]);
          const v1 = this.getNodeV(x, n[1]);
          const inputVoltages: Record<string, number> = {};
          for (let i = 0; i < layout.inputs.length; i++) {
            const pinNode = n[2 + i];
            inputVoltages[layout.inputs[i].id] =
              pinNode !== undefined && pinNode > 0 ? this.getNodeV(x, pinNode) - v1 : 0;
          }
          const execMode = String(
            live.execMode ?? p.execMode ?? 'web_ladder'
          ) as PlcExecutionMode;
          const cpuRunParam =
            live.cpuRun !== undefined
              ? Boolean(live.cpuRun)
              : p.cpuRun !== undefined
                ? Boolean(p.cpuRun)
                : true;
          stepPlcModular(el.state.plc, {
            channels: layout.channels,
            vSup: v0 - v1,
            vMinSupply: Number(p.vMinSupply ?? 18.0),
            rShunt: Number(p.rShunt ?? 250),
            inputVoltages,
            dt,
            scanTimeMs: Number(p.scanTimeMs ?? 10),
            execMode,
            cpuRunParam,
            sclCode: String(live.plcScl ?? p.plcScl ?? ''),
            ladderJson: String(live.plcLadder ?? p.plcLadder ?? ''),
            tagsJson: String(live.plcTags ?? p.plcTags ?? ''),
            extOutputsJson:
              typeof live.extOutputsJson === 'string' ? live.extOutputsJson : undefined,
            bridgeConnected: Boolean(live.bridgeConnected ?? false),
            bridgeRun: live.bridgeRun !== undefined ? Boolean(live.bridgeRun) : undefined,
            forcedBoolJson:
              typeof live.forcedBoolJson === 'string' ? live.forcedBoolJson : undefined,
            forcedNumJson:
              typeof live.forcedNumJson === 'string' ? live.forcedNumJson : undefined,
          });
          break;
        }
        case 'mcu_board': {
          if (n.length < 2 || !el.state.mcu) break;
          const spec = el.mcuSpec ?? getMcuBoardSpec(el.def.id);
          if (!spec) break;
          const mcu = el.state.mcu;
          const live = el.comp.liveState ?? {};
          const sketchCode = String(live.mcuSketch ?? p.mcuSketch ?? '');
          const resetNonce = Number(live.mcuResetNonce ?? 0);
          const accumDt = (el.state.mcuStepAccumSec ?? 0) + dt;

          const shouldRunMcu =
            accumDt >= 0.0002 ||
            !mcu.setupDone ||
            resetNonce !== mcu.lastResetNonce ||
            (sketchCode.length > 0 && sketchCode !== mcu.lastSource) ||
            (mcu.waitUntilMs > mcu.simTimeMs && mcu.simTimeMs + accumDt * 1000 >= mcu.waitUntilMs);

          if (!shouldRunMcu) {
            el.state.mcuStepAccumSec = accumDt;
            break;
          }
          el.state.mcuStepAccumSec = 0;

          const v0 = this.getNodeV(x, n[0]);
          const v1 = this.getNodeV(x, n[1]);
          const pinVoltages = el.mcuPinVoltBuf ?? (el.mcuPinVoltBuf = {});
          for (let idx = 2; idx < spec.pins.length; idx++) {
            const pinCfg = spec.pins[idx];
            const pinNode = n[idx];
            if (pinNode !== undefined && pinNode > 0) {
              pinVoltages[pinCfg.id] = this.getNodeV(x, pinNode) - v1;
            } else if (!mcu.powered) {
              pinVoltages[pinCfg.id] = 0;
            } else {
              const mode = mcu.pinModes[pinCfg.id] ?? 'INPUT';
              if (mode === 'OUTPUT') {
                pinVoltages[pinCfg.id] = mcu.pinOutDigital[pinCfg.id] ? spec.vLogic : 0;
              } else if (mode === 'PWM') {
                pinVoltages[pinCfg.id] = ((mcu.pinOutPwm[pinCfg.id] ?? 0) / 255) * spec.vLogic;
              } else if (mode === 'DAC') {
                pinVoltages[pinCfg.id] = ((mcu.pinOutDac[pinCfg.id] ?? 0) / 255) * spec.vLogic;
              } else if (mode === 'INPUT_PULLUP') {
                pinVoltages[pinCfg.id] = spec.vLogic;
              } else {
                pinVoltages[pinCfg.id] = 0;
              }
            }
          }
          const usbPowered =
            live.usbPowered !== undefined ? Boolean(live.usbPowered) : Boolean(p.usbPowered ?? true);
          stepMcuBoard(mcu, spec, {
            vSup: v0 - v1,
            usbPowered,
            pinVoltages,
            dt: accumDt,
            pwmFreqHz: Number(p.pwmFreqHz ?? 500),
            sketchCode,
            resetNonce,
          });
          break;
        }
        case 'transformer': {
          if (n.length < 2) break;
          const lp = Math.max(1e-4, Number(p.lp ?? 1));
          const vNew = this.getNodeV(x, n[0]) - this.getNodeV(x, n[1]);
          el.state.iPrev += ((vNew + el.state.vPrev) * dt) / (2 * lp);
          el.state.vPrev = vNew;
          break;
        }
        case 'motor_dc': {
          if (n.length < 2) break;
          const ra = Math.max(0.1, Number(p.ra ?? 2.0));
          const la = Math.max(1e-4, Number(p.la ?? 0.005));
          const ke = Number(p.ke ?? 0.05);
          const kt = Number(p.kt ?? 0.05);
          const j = Math.max(1e-6, Number(p.j ?? 0.0005));
          const b = Math.max(1e-6, Number(p.b ?? 0.0002));
          const vNew = this.getNodeV(x, n[0]) - this.getNodeV(x, n[1]);
          const emf = ke * el.state.omega;
          const ia = (vNew - emf + (la / dt) * el.state.iaPrev) / (la / dt + ra);
          const torque = kt * ia;
          el.state.omega += ((torque - b * el.state.omega) / j) * dt;
          el.state.iaPrev = ia;
          el.state.vaPrev = vNew;
          break;
        }
        case 'relay':
        case 'relay_dpdt':
        case 'relay_spst':
        case 'contactor': {
          if (n.length < 2) break;
          const vCoil = Math.abs(this.getNodeV(x, n[0]) - this.getNodeV(x, n[1]));
          const vPull = Number(p.vPullIn ?? 14.0);
          if (vCoil >= vPull) el.state.relayClosed = true;
          else if (vCoil < vPull * 0.5) el.state.relayClosed = false;
          break;
        }
        case 'sensor_switch_2w': {
          if (String(el.def.fixedParams?.switchMode ?? 'binary') === 'threshold') {
            const live = el.comp.liveState ?? {};
            el.state.swClosed = evalThresholdSwitch2W(
              el.state.swClosed,
              el.state.swInit,
              Number(live.value ?? p.value ?? 0),
              Number(p.closeAt ?? 92),
              Number(p.openAt ?? 87),
              Boolean(el.def.fixedParams?.normallyClosed ?? false)
            );
            el.state.swInit = true;
          }
          break;
        }
        case 'dcdc_converter': {
          if (n.length < 4) break;
          const vIn = this.getNodeV(x, n[0]) - this.getNodeV(x, n[1]);
          const vOut = this.getNodeV(x, n[2]) - this.getNodeV(x, n[3]);
          const res = evalDcDcConverter(
            vIn,
            this.getNumParam(el, 'vOut', 12),
            this.getNumParam(el, 'vMinIn', 18),
            this.getNumParam(el, 'rOut', 0.02)
          );
          el.state.iPrev = Math.max(0, res.iEq - res.gOut * vOut);
          break;
        }
        case 'fuse': {
          if (n.length < 2) break;
          const v = Math.abs(this.getNodeV(x, n[0]) - this.getNodeV(x, n[1]));
          const r = Number(p.resistance ?? 0.02);
          if (!el.state.blown && v / Math.max(1e-4, r) > Number(p.iRating ?? 5) * 1.5) {
            el.state.blown = true;
          }
          break;
        }
        case 'scr':
        case 'triac': {
          if (n.length < 3) break;
          const vg = this.getNodeV(x, n[0]) - this.getNodeV(x, n[2]);
          const vak = this.getNodeV(x, n[1]) - this.getNodeV(x, n[2]);
          const iHold = Number(p.iHold ?? 0.01);
          if (Math.abs(vg) > Number(p.vBreak ?? 1.5)) el.state.latched = true;
          if (Math.abs(vak) / 0.1 < iHold) el.state.latched = false;
          break;
        }
        case 'timer555': {
          if (n.length < 5) break;
          const vcc = Math.max(3, this.getNodeV(x, n[3]) - this.getNodeV(x, n[4]));
          const vTrig = this.getNodeV(x, n[0]) - this.getNodeV(x, n[4]);
          const vThr = this.getNodeV(x, n[1]) - this.getNodeV(x, n[4]);
          if (vTrig < vcc / 3) el.state.qState = true;
          else if (vThr > (2 * vcc) / 3) el.state.qState = false;
          break;
        }
        case 'ff_d': {
          if (n.length < 2) break;
          const th = Number(p.vHigh ?? 5) * 0.5;
          const clk = this.getNodeV(x, n[1]) >= th;
          if (clk && !el.state.prevClk) {
            el.state.qState = this.getNodeV(x, n[0]) >= th;
          }
          el.state.prevClk = clk;
          break;
        }
        case 'ff_jk': {
          if (n.length < 3) break;
          const th = Number(p.vHigh ?? 5) * 0.5;
          const clk = this.getNodeV(x, n[1]) >= th;
          if (clk && !el.state.prevClk) {
            const j = this.getNodeV(x, n[0]) >= th;
            const k = this.getNodeV(x, n[2]) >= th;
            if (j && !k) el.state.qState = true;
            else if (!j && k) el.state.qState = false;
            else if (j && k) el.state.qState = !el.state.qState;
          }
          el.state.prevClk = clk;
          break;
        }
        case 'counter_4bit': {
          if (n.length < 2) break;
          const th = Number(p.vHigh ?? 5) * 0.5;
          const clk = this.getNodeV(x, n[0]) >= th;
          const rst = this.getNodeV(x, n[1]) >= th;
          const mod = Math.max(2, Math.min(16, Number(p.modulo ?? 16)));
          if (rst) {
            el.state.count = 0;
          } else if (clk && !el.state.prevClk) {
            el.state.count = (el.state.count + 1) % mod;
          }
          el.state.prevClk = clk;
          break;
        }
        case 'voltmeter_ac':
        case 'ammeter_ac':
        case 'multimeter': {
          if (n.length < 2) break;
          const mode = type === 'multimeter' ? String(p.mode ?? 'v_dc') : type;
          const alpha = Math.min(1, dt / 0.035);
          const vDiff = this.getNodeV(x, n[0]) - this.getNodeV(x, n[1]);
          if (mode === 'voltmeter_ac' || mode === 'v_ac') {
            el.state.rmsSq += (vDiff * vDiff - el.state.rmsSq) * alpha;
          } else if (mode === 'ammeter_ac' || mode === 'i_ac') {
            const cur = vDiff / 0.001;
            el.state.rmsSq += (cur * cur - el.state.rmsSq) * alpha;
          }
          break;
        }
        case 'wattmeter': {
          if (n.length < 4) break;
          const iBranch = (this.getNodeV(x, n[0]) - this.getNodeV(x, n[1])) / 0.001;
          const vBranch = this.getNodeV(x, n[2]) - this.getNodeV(x, n[3]);
          const alpha = Math.min(1, dt / 0.03);
          el.state.pAvg += (vBranch * iBranch - el.state.pAvg) * alpha;
          break;
        }
        case 'freq_counter':
        case 'oscilloscope': {
          const vSig =
            type === 'oscilloscope'
              ? n.length >= 3
                ? this.getNodeV(x, n[0]) - this.getNodeV(x, n[2])
                : 0
              : n.length >= 2
                ? this.getNodeV(x, n[0]) - this.getNodeV(x, n[1])
                : 0;
          const th = Number(p.threshold ?? (type === 'oscilloscope' ? 0.5 : 1.5));
          const isHigh = el.state.mPrevHigh ? vSig >= th - 0.15 : vSig > th + 0.15;
          el.state.mCycleTime += dt;
          if (isHigh) el.state.mHighTime += dt;
          el.state.mTimeSinceEdge += dt;
          if (isHigh && !el.state.mPrevHigh) {
            if (el.state.mCycleTime > 2 * dt) {
              const rawF = 1.0 / el.state.mCycleTime;
              el.state.freqHz = el.state.freqHz > 0 ? 0.65 * el.state.freqHz + 0.35 * rawF : rawF;
              el.state.duty = Math.max(0, Math.min(1, el.state.mHighTime / el.state.mCycleTime));
            }
            el.state.mHighTime = 0;
            el.state.mCycleTime = 0;
            el.state.mTimeSinceEdge = 0;
          } else if (!isHigh && el.state.mPrevHigh) {
            el.state.mTimeSinceEdge = 0;
          } else if (el.state.mTimeSinceEdge > 0.25) {
            el.state.freqHz = 0;
            el.state.duty = isHigh ? 1 : 0;
          }
          el.state.mPrevHigh = isHigh;
          break;
        }
        default:
          break;
      }
    }
  }

  /**
   * Avanza múltiples pasos y genera un SimulationFrame completo para la UI y scopes.
   */
  runSteps(
    steps = this.config.stepsPerFrame,
    dt = this.config.dt,
    maxBudgetMs = Infinity
  ): SimulationFrame {
    const scopeSamples: Record<string, ScopeSample[]> = {};
    for (const id of this.trackedScopeIds) scopeSamples[id] = [];

    const hasBudget = Number.isFinite(maxBudgetMs);
    const tStart = hasBudget ? performance.now() : 0;

    for (let s = 0; s < steps; s++) {
      const ok = this.step(dt);
      if (!ok) break;

      // Recolectar muestras de osciloscopio en cada paso (o submuestreado si steps es grande)
      const stride = steps > 100 ? Math.floor(steps / 100) : 1;
      if (s % stride === 0 && this.trackedScopeIds.size > 0) {
        for (const el of this.elements) {
          if (!this.trackedScopeIds.has(el.comp.id)) continue;
          const { v, i } = this.measureElement(el, this.lastSolution);
          scopeSamples[el.comp.id].push({ t: this.time, v, i });
        }
      }

      if (hasBudget && s >= 0 && performance.now() - tStart >= maxBudgetMs) {
        break;
      }
    }

    return this.buildFrame(scopeSamples);
  }

  /** Ejecuta hasta alcanzar targetTime */
  runTo(targetTime: number, dt = this.config.dt): SimulationFrame {
    const maxSteps = 200000;
    let count = 0;
    const scopeSamples: Record<string, ScopeSample[]> = {};
    for (const id of this.trackedScopeIds) scopeSamples[id] = [];

    const totalExpected = Math.max(1, Math.ceil((targetTime - this.time) / dt));
    const stride = Math.max(1, Math.floor(totalExpected / 400));

    while (this.time < targetTime - dt * 0.5 && count < maxSteps) {
      if (!this.step(dt)) break;
      if (count % stride === 0 && this.trackedScopeIds.size > 0) {
        for (const el of this.elements) {
          if (!this.trackedScopeIds.has(el.comp.id)) continue;
          const { v, i } = this.measureElement(el, this.lastSolution);
          scopeSamples[el.comp.id].push({ t: this.time, v, i });
        }
      }
      count++;
    }
    return this.buildFrame(scopeSamples);
  }

  private measureElement(el: CompiledElement, x: Float64Array): { v: number; i: number; p: number } {
    const n = el.nodes;
    const prm = el.comp.params;
    const live = el.comp.liveState ?? {};
    const type = el.def.modelType;

    const v0 = n.length >= 1 ? this.getNodeV(x, n[0]) : 0;
    const v1 = n.length >= 2 ? this.getNodeV(x, n[1]) : 0;
    let v = n.length >= 2 ? v0 - v1 : v0;
    let i = 0;

    switch (type) {
      case 'resistor':
      case 'lamp':
        i = v / Math.max(1e-6, Number(prm.resistance ?? 1000));
        break;
      case 'potentiometer': {
        const rTot = Math.max(1, Number(prm.resistance ?? 10000));
        const pos = Math.max(0.005, Math.min(0.995, Number(live.position ?? prm.position ?? 0.5)));
        const vw = n.length >= 3 ? this.getNodeV(x, n[2]) : 0;
        v = vw;
        i = (v0 - vw) / (rTot * pos);
        break;
      }
      case 'capacitor':
      case 'inductor':
      case 'valve_prop':
      case 'valve_onoff':
        i = el.state.iPrev;
        break;
      case 'motor_dc':
        i = el.state.iaPrev;
        break;
      case 'vsource_dc':
      case 'vsource_ac':
      case 'vsource_pwm':
      case 'vcc':
        if (el.vIdx >= 0 && this.mna) {
          i = x[this.mna.nodeCount + el.vIdx];
        }
        break;
      case 'isource_dc':
        i = Number(prm.current ?? 0.01);
        break;
      case 'sensor_4_20ma': {
        const val = Number(live.value ?? this.getNumParam(el, 'value', 20));
        i = evalLoopTransmitter420(
          v,
          val,
          this.getNumParam(el, 'minVal', -50),
          this.getNumParam(el, 'maxVal', 150),
          this.getNumParam(el, 'iMin', 0.004),
          this.getNumParam(el, 'iMax', 0.02),
          this.getNumParam(el, 'vDrop', 8.0)
        ).current;
        break;
      }
      case 'sensor_volt': {
        if (n.length >= 3) {
          const v2 = this.getNodeV(x, n[2]);
          const vSup = v0 - v2;
          const vOut = v1 - v2;
          const val = Number(live.value ?? prm.value ?? 125);
          const res = evalAnalogVoltageSensor(
            vSup,
            val,
            Number(prm.minVal ?? 0),
            Number(prm.maxVal ?? 250),
            Number(prm.vMinOut ?? 0.2),
            Number(prm.vMaxOut ?? 4.8),
            Number(prm.rOut ?? 100)
          );
          v = vOut;
          i = res.iEq - res.gOut * vOut;
        }
        break;
      }
      case 'sensor_fuel_0_10v': {
        if (n.length >= 4) {
          const vBase = this.getNodeV(x, n[1]);
          const vSup = v0 - vBase;
          const vOut = this.getNodeV(x, n[2]) - vBase;
          const levelPct = Number(live.value ?? prm.value ?? 50);
          const res = evalFuelLevel010V(
            vSup,
            levelPct,
            Number(prm.vEmpty ?? 1.0),
            Number(prm.vFull ?? 10.0),
            Number(prm.vMinSupply ?? 12.0),
            Number(prm.fullThreshold ?? 95),
            Number(prm.rOut ?? 100)
          );
          v = vOut;
          i = res.iEq - res.gOut * vOut;
        }
        break;
      }
      case 'sensor_prox_3w': {
        if (n.length >= 3) {
          const v2 = this.getNodeV(x, n[2]);
          v = v2 - v1;
          const vSup = v0 - v1;
          const active = Boolean(live.active ?? prm.active ?? false);
          const outType = String(el.def.fixedParams?.outputType ?? 'pnp_pushpull') as DigitalSensor3WOutputType;
          const res = evalDigitalSensor3W(vSup, active, outType, Number(prm.vMinSupply ?? 10));
          i = (v0 - v2) / res.rToPos - (v2 - v1) / res.rToNeg;
        }
        break;
      }
      case 'sensor_switch_2w': {
        const swMode = String(el.def.fixedParams?.switchMode ?? 'binary');
        const closed =
          swMode === 'threshold'
            ? evalThresholdSwitch2W(
                el.state.swClosed,
                el.state.swInit,
                Number(live.value ?? prm.value ?? 0),
                Number(prm.closeAt ?? 92),
                Number(prm.openAt ?? 87),
                Boolean(el.def.fixedParams?.normallyClosed ?? false)
              )
            : Boolean(live.closed ?? prm.closed ?? false);
        i = closed ? v / Math.max(1e-4, Number(prm.rOn ?? 0.05)) : 0;
        break;
      }
      case 'rocker_switch': {
        const variant = String(el.def.fixedParams?.rockerVariant ?? '1p_onoff');
        const pos = Number(live.pos ?? prm.pos ?? 0);
        if (variant === '2w_mom' || variant === 'wiper_dpdt') {
          if (n.length >= 3) {
            const vC = this.getNodeV(x, n[1]);
            if (pos === 1) {
              v = v0 - vC;
              i = v / 0.05;
            } else if (pos === -1) {
              v = vC - this.getNodeV(x, n[2]);
              i = v / 0.05;
            }
          }
        } else if (n.length >= 2) {
          i = pos !== 0 ? v / 0.05 : 0;
        }
        break;
      }
      case 'relay':
      case 'relay_dpdt':
      case 'relay_spst':
      case 'contactor': {
        i = v / Math.max(1, Number(prm.coilR ?? 360));
        break;
      }
      case 'diode_dual': {
        const st1 = evalDiode(v, Number(prm.vf ?? 0.64), Number(prm.rs ?? 0.05));
        i = st1.current;
        break;
      }
      case 'dcdc_converter': {
        if (n.length >= 4) {
          const vIn = v0 - v1;
          const vOut = this.getNodeV(x, n[2]) - this.getNodeV(x, n[3]);
          const res = evalDcDcConverter(
            vIn,
            this.getNumParam(el, 'vOut', 12),
            this.getNumParam(el, 'vMinIn', 18),
            this.getNumParam(el, 'rOut', 0.02)
          );
          v = vOut;
          i = res.iEq - res.gOut * vOut;
        }
        break;
      }
      case 'industrial_controller': {
        if (n.length >= 2 && el.state.ctrl) {
          const layout = getControllerLayout(prm);
          const outBase = 2 + layout.inputs.length;
          const firstPropIdx = layout.outputs.findIndex((o) => o.kind === 'pwm_prop');
          const pinIdx = firstPropIdx >= 0 ? outBase + firstPropIdx : n.length - 1;
          v = (n[pinIdx] !== undefined ? this.getNodeV(x, n[pinIdx]) : 0) - this.getNodeV(x, n[1]);
          i = el.state.ctrl.propMeasMa / 1000;
        }
        break;
      }
      case 'plc_modular': {
        if (n.length >= 2) {
          v = this.getNodeV(x, n[0]) - this.getNodeV(x, n[1]);
          i = v / 120;
        }
        break;
      }
      case 'mcu_board': {
        if (n.length >= 2 && el.state.mcu) {
          v = this.getNodeV(x, n[0]) - this.getNodeV(x, n[1]);
          i = el.state.mcu.powered ? 0.045 : 0;
        }
        break;
      }
      case 'diode':
      case 'led':
      case 'zener': {
        const st = evalDiode(v, Number(prm.vf ?? 0.7), Number(prm.rs ?? 0.1), type === 'zener' ? Number(prm.vz ?? 5.1) : 0);
        i = st.current;
        break;
      }
      case 'mosfet_n':
      case 'mosfet_p':
      case 'jfet_n': {
        if (n.length >= 3) {
          const isP = type === 'mosfet_p';
          const vgs = this.getNodeV(x, n[0]) - this.getNodeV(x, n[2]);
          const vds = this.getNodeV(x, n[1]) - this.getNodeV(x, n[2]);
          const ron = this.getNumParam(el, 'ron', 0.05);
          v = vds;
          i = evalMosfetChannel(vgs, vds, this.getNumParam(el, 'vth', 2), ron, isP).ids;
          if (type !== 'jfet_n' && this.getBoolParam(el, 'hasBodyDiode', false)) {
            const dVf = this.getNumParam(el, 'diodeVf', 0.9);
            const dRs = Math.max(0.03, ron);
            if (isP) i += evalDiode(vds, dVf, dRs).current;
            else i -= evalDiode(-vds, dVf, dRs).current;
          }
        }
        break;
      }
      case 'igbt': {
        if (n.length >= 3) {
          const vge = this.getNodeV(x, n[0]) - this.getNodeV(x, n[2]);
          const vce = this.getNodeV(x, n[1]) - this.getNodeV(x, n[2]);
          const ron = this.getNumParam(el, 'ron', 0.03);
          v = vce;
          i = evalIGBT(
            vge,
            vce,
            this.getNumParam(el, 'vth', 5),
            this.getNumParam(el, 'vcesat', 1.5),
            ron
          ).ice;
          if (this.getBoolParam(el, 'hasDiode', false)) {
            i -= evalDiode(-vce, this.getNumParam(el, 'diodeVf', 1.8), Math.max(0.02, ron)).current;
          }
        }
        break;
      }
      case 'igbt_half_bridge': {
        if (n.length >= 3) {
          v = this.getNodeV(x, n[2]);
          const vceH = this.getNodeV(x, n[0]) - v;
          const vgh = this.getNodeV(x, n[3]) - this.getNodeV(x, n[1]);
          i = evalIGBT(vgh, vceH, Number(prm.vth ?? 5), Number(prm.vcesat ?? 1.5), Number(prm.ron ?? 0.03)).ice;
        }
        break;
      }
      case 'switch_spst':
      case 'pushbutton': {
        const closed = Boolean(live.closed ?? prm.closed ?? false);
        i = closed ? v / Math.max(1e-4, Number(prm.rOn ?? 0.01)) : 0;
        break;
      }
      case 'ammeter':
      case 'ammeter_ac':
      case 'probe_i':
        i = v / 0.001;
        break;
      case 'wattmeter':
        if (n.length >= 4) {
          i = (this.getNodeV(x, n[0]) - this.getNodeV(x, n[1])) / 0.001;
          v = this.getNodeV(x, n[2]) - this.getNodeV(x, n[3]);
        }
        break;
      case 'ohmmeter': {
        const iTest = Math.max(1e-6, Number(prm.testCurrent ?? 0.001));
        const rRef = 2.5 / iTest;
        i = iTest - v / rRef;
        break;
      }
      case 'multimeter': {
        const mode = String(prm.mode ?? 'v_dc');
        if (mode === 'i_dc' || mode === 'i_ac') i = v / 0.001;
        else if (mode === 'ohm') i = 0.001 - v / 2500;
        break;
      }
      case 'oscilloscope':
        if (n.length >= 3) {
          v = this.getNodeV(x, n[0]) - this.getNodeV(x, n[2]);
          i = this.getNodeV(x, n[1]) - this.getNodeV(x, n[2]);
        }
        break;
      case 'fuse':
        i = el.state.blown ? 0 : v / Math.max(1e-4, Number(prm.resistance ?? 0.02));
        break;
      case 'opamp':
      case 'comparator':
      case 'regulator':
      case 'timer555':
        v = n.length >= 3 ? this.getNodeV(x, n[2]) : v0;
        if (el.vIdx >= 0 && this.mna) i = -x[this.mna.nodeCount + el.vIdx];
        break;
      case 'counter_4bit':
        v = n.length >= 3 ? this.getNodeV(x, n[2]) : 0;
        break;
      default:
        break;
    }

    return { v, i, p: v * i };
  }

  buildFrame(scopeSamples: Record<string, ScopeSample[]> = {}): SimulationFrame {
    const nodeVoltages: Record<number, number> = { 0: 0 };
    let maxAbsVoltage = 1.0;

    if (this.mna && this.netlist) {
      for (let orig = 1; orig <= this.netlist.nodeCount; orig++) {
        const compact = this.nodeRemap[orig] ?? 0;
        const v = compact > 0 ? this.getNodeV(this.lastSolution, compact) : 0;
        nodeVoltages[orig] = v;
        if (Math.abs(v) > maxAbsVoltage) maxAbsVoltage = Math.abs(v);
      }
    }

    const pinVoltages: Record<string, number[]> = {};
    const componentCurrents: Record<string, number> = {};
    const pinCurrents: Record<string, number[]> = {};
    const pinInjections: Record<string, number[]> = {};
    const componentPowers: Record<string, number> = {};
    const visualStates: Record<string, Record<string, number | boolean | string>> = {};
    let maxAbsPower = 0.01;

    for (const el of this.elements) {
      const pVs = el.nodes.map((nid) => (nid > 0 ? this.getNodeV(this.lastSolution, nid) : 0));
      pinVoltages[el.comp.id] = pVs;

      const { v, i, p } = this.measureElement(el, this.lastSolution);
      componentCurrents[el.comp.id] = i;
      componentPowers[el.comp.id] = p;
      pinCurrents[el.comp.id] = el.nodes.map((_, idx) => (idx === 0 ? i : -i));
      if (Math.abs(p) > maxAbsPower) maxAbsPower = Math.abs(p);

      // Calcular corrientes exactas inyectadas a la red por cada pin (convención: + sale del pin hacia el cable)
      pinInjections[el.comp.id] = this.computePinInjections(el, this.lastSolution, i);

      // Estados visuales específicos
      const type = el.def.modelType;
      if (type === 'led') {
        visualStates[el.comp.id] = { brightness: Math.max(0, Math.min(1, i / 0.015)) };
      } else if (type === 'lamp') {
        const vNom = Number(el.comp.params.vNominal ?? 12);
        visualStates[el.comp.id] = { brightness: Math.max(0, Math.min(1, Math.abs(v) / vNom)) };
      } else if (type === 'motor_dc') {
        visualStates[el.comp.id] = { rpm: Math.round((el.state.omega * 60) / (2 * Math.PI)) };
      } else if (type === 'seven_seg') {
        const bits = el.nodes.map((nid) => ((nodeVoltages[nid] ?? 0) >= 2.5 ? 1 : 0));
        const val = (bits[0] ?? 0) + ((bits[1] ?? 0) << 1) + ((bits[2] ?? 0) << 2) + ((bits[3] ?? 0) << 3);
        visualStates[el.comp.id] = { value: val };
      } else if (type === 'logic_probe') {
        const th = Number(el.comp.params.threshold ?? 2.5);
        visualStates[el.comp.id] = { logic: (pVs[0] ?? 0) >= th ? 1 : 0 };
      } else if (type === 'relay' || type === 'relay_dpdt' || type === 'relay_spst' || type === 'contactor') {
        visualStates[el.comp.id] = { closed: el.state.relayClosed };
      } else if (type === 'sensor_fuel_0_10v') {
        const levelPct = Number(el.comp.liveState?.value ?? el.comp.params.value ?? 50);
        const vSup = (pVs[0] ?? 0) - (pVs[1] ?? 0);
        const fullThr = Number(el.comp.params.fullThreshold ?? 95);
        const vMinSup = Number(el.comp.params.vMinSupply ?? 12);
        const powered = vSup >= vMinSup;
        visualStates[el.comp.id] = {
          value: levelPct,
          vOut: v,
          powered,
          fullClosed: powered && levelPct >= fullThr,
        };
      } else if (type === 'sensor_prox_3w') {
        const active = Boolean(el.comp.liveState?.active ?? el.comp.params.active ?? false);
        const vSup = (pVs[0] ?? 0) - (pVs[1] ?? 0);
        const vMinSup = Number(el.comp.params.vMinSupply ?? 10);
        const outType = String(el.def.fixedParams?.outputType ?? 'pnp_pushpull');
        visualStates[el.comp.id] = {
          active,
          powered: vSup >= vMinSup,
          vOut: v,
          outputType: outType,
        };
      } else if (type === 'sensor_switch_2w') {
        const val = Number(el.comp.liveState?.value ?? el.comp.params.value ?? 0);
        const swMode = String(el.def.fixedParams?.switchMode ?? 'binary');
        const closed =
          swMode === 'threshold'
            ? evalThresholdSwitch2W(
                el.state.swClosed,
                el.state.swInit,
                val,
                Number(el.comp.params.closeAt ?? 92),
                Number(el.comp.params.openAt ?? 87),
                Boolean(el.def.fixedParams?.normallyClosed ?? false)
              )
            : Boolean(el.comp.liveState?.closed ?? el.comp.params.closed ?? false);
        visualStates[el.comp.id] = { closed, value: val };
      } else if (type === 'rocker_switch') {
        const variant = String(el.def.fixedParams?.rockerVariant ?? '1p_onoff');
        const pos = Number(el.comp.liveState?.pos ?? el.comp.params.pos ?? 0);
        let led1On = false;
        let led2On = false;
        if (variant === '1p_mom' || variant === '1p_onoff') {
          led1On = (pVs[2] ?? 0) - (pVs[3] ?? 0) >= 3.0;
          led2On = (pVs[4] ?? 0) - (pVs[5] ?? 0) >= 3.0;
        } else if (variant === '2w_mom') {
          led1On = (pVs[3] ?? 0) - (pVs[4] ?? 0) >= 3.0;
          led2On = (pVs[5] ?? 0) - (pVs[6] ?? 0) >= 3.0;
        } else if (variant === '2p_onoff') {
          led1On = (pVs[4] ?? 0) - (pVs[5] ?? 0) >= 3.0;
          led2On = (pVs[6] ?? 0) - (pVs[7] ?? 0) >= 3.0;
        } else if (variant === 'wiper_dpdt') {
          led1On = (pVs[6] ?? 0) - (pVs[7] ?? 0) >= 3.0;
          led2On = (pVs[8] ?? 0) - (pVs[9] ?? 0) >= 3.0;
        }
        visualStates[el.comp.id] = { pos, led1On, led2On };
      } else if (type === 'dcdc_converter') {
        const vIn = (pVs[0] ?? 0) - (pVs[1] ?? 0);
        const vOut = (pVs[2] ?? 0) - (pVs[3] ?? 0);
        const active = vIn >= Number(el.comp.params.vMinIn ?? 18);
        visualStates[el.comp.id] = { vIn, vOut, active, iOut: i };
      } else if (type === 'fuse') {
        visualStates[el.comp.id] = { blown: el.state.blown };
      } else if (type === 'counter_4bit') {
        visualStates[el.comp.id] = { count: el.state.count };
      } else if (type === 'sensor_4_20ma') {
        const val = Number(el.comp.liveState?.value ?? this.getNumParam(el, 'value', 20));
        const res = evalLoopTransmitter420(
          v,
          val,
          this.getNumParam(el, 'minVal', -50),
          this.getNumParam(el, 'maxVal', 150),
          this.getNumParam(el, 'iMin', 0.004),
          this.getNumParam(el, 'iMax', 0.02),
          this.getNumParam(el, 'vDrop', 8.0)
        );
        visualStates[el.comp.id] = {
          value: val,
          currentMa: i * 1000,
          saturated: res.saturated,
        };
      } else if (type === 'sensor_volt') {
        const val = Number(el.comp.liveState?.value ?? el.comp.params.value ?? 125);
        const vSup = (pVs[0] ?? 0) - (pVs[2] ?? 0);
        visualStates[el.comp.id] = {
          value: val,
          vOut: v,
          powered: vSup >= 4.0,
        };
      } else if (type === 'valve_prop') {
        visualStates[el.comp.id] = {
          openingPct: Math.round(el.state.spoolPos * 100),
          currentMa: el.state.iFilt * 1000,
        };
      } else if (type === 'valve_onoff') {
        visualStates[el.comp.id] = {
          open: el.state.relayClosed,
          currentMa: el.state.iFilt * 1000,
        };
      } else if (type === 'industrial_controller' && el.state.ctrl) {
        const ctrl = el.state.ctrl;
        const src = String(
          el.comp.liveState?.controlSource ?? el.comp.params.controlSource ?? 'ai_ma'
        );
        const vsObj: Record<string, number | boolean | string> = {
          powered: ctrl.powered,
          vSupply: ctrl.vSupply,
          aiMa: ctrl.aiMa,
          aiV: ctrl.aiV,
          inPwmDuty: ctrl.inPwmDuty,
          inPwmFreq: ctrl.inPwmFreq,
          inFreqHz: ctrl.inFreqHz,
          activeCmd: ctrl.activeCmd,
          controlSource: src,
          doActive: ctrl.doActive,
          propMeasMa: ctrl.propMeasMa,
          propTargetMa: ctrl.propTargetMa,
          propDuty: ctrl.propDuty,
          fault: ctrl.fault,
        };
        for (const [k, val] of Object.entries(ctrl.doStates)) {
          vsObj[`do_${k}`] = val;
        }
        for (const [k, ps] of Object.entries(ctrl.propStates)) {
          vsObj[`pwm_ma_${k}`] = ps.measMa;
          vsObj[`pwm_duty_${k}`] = ps.duty;
        }
        for (const [k, val] of Object.entries(ctrl.inputValues)) {
          vsObj[`in_${k}`] = val;
        }
        visualStates[el.comp.id] = vsObj;
      } else if (type === 'plc_modular' && el.state.plc) {
        const layout = el.plcLayout ?? getPlcLayout(el.comp.params, el.def.fixedParams);
        const live = el.comp.liveState ?? {};
        const execMode = String(
          live.execMode ?? el.comp.params.execMode ?? 'web_ladder'
        ) as PlcExecutionMode;
        visualStates[el.comp.id] = buildPlcVisualSnapshot(
          el.state.plc,
          layout.channels,
          execMode,
          Boolean(live.bridgeConnected ?? false)
        );
      } else if (type === 'mcu_board' && el.state.mcu) {
        const spec = el.mcuSpec ?? getMcuBoardSpec(el.def.id);
        if (spec) {
          visualStates[el.comp.id] = buildMcuVisualSnapshot(el.state.mcu, spec);
        }
      } else if (type === 'voltmeter_ac') {
        visualStates[el.comp.id] = { rms: Math.sqrt(Math.max(0, el.state.rmsSq)) };
      } else if (type === 'ammeter_ac') {
        visualStates[el.comp.id] = { rms: Math.sqrt(Math.max(0, el.state.rmsSq)) };
      } else if (type === 'wattmeter') {
        visualStates[el.comp.id] = { pAvg: el.state.pAvg, v, i };
      } else if (type === 'ohmmeter') {
        const iTest = Math.max(1e-6, Number(el.comp.params.testCurrent ?? 0.001));
        const rRef = 2.5 / iTest;
        const iNet = iTest - v / rRef;
        const rMeas = iNet > 2.5e-7 && v >= -0.05 ? Math.max(0, v / iNet) : Infinity;
        visualStates[el.comp.id] = { ohms: Number.isFinite(rMeas) && rMeas <= 1e7 ? rMeas : -1 };
      } else if (type === 'freq_counter') {
        visualStates[el.comp.id] = {
          freqHz: el.state.freqHz,
          dutyPct: Math.round(el.state.duty * 100),
        };
      } else if (type === 'multimeter') {
        const mode = String(el.comp.params.mode ?? 'v_dc');
        const iNet = 0.001 - v / 2500;
        const rRaw = iNet > 2.5e-7 && v >= -0.05 ? Math.max(0, v / iNet) : -1;
        const rMeas = rRaw >= 0 && rRaw <= 1e7 ? rRaw : -1;
        visualStates[el.comp.id] = {
          mode,
          rms: Math.sqrt(Math.max(0, el.state.rmsSq)),
          ohms: rMeas,
        };
      } else if (type === 'oscilloscope') {
        visualStates[el.comp.id] = {
          vA: v,
          vB: i,
          freqHz: el.state.freqHz,
        };
      } else if (type === 'logic_analyzer') {
        const th = Number(el.comp.params.threshold ?? 2.5);
        const bits = el.nodes.map((nid) => ((nodeVoltages[nid] ?? 0) >= th ? 1 : 0));
        const val = (bits[0] ?? 0) + ((bits[1] ?? 0) << 1) + ((bits[2] ?? 0) << 2) + ((bits[3] ?? 0) << 3);
        visualStates[el.comp.id] = {
          d0: bits[0] ?? 0,
          d1: bits[1] ?? 0,
          d2: bits[2] ?? 0,
          d3: bits[3] ?? 0,
          hex: val.toString(16).toUpperCase(),
        };
      }
    }

    const wireVoltages: Record<string, number> = {};
    const wireCurrents: Record<string, number> = {};
    let wireSegmentCurrents: Record<string, number[]> = {};
    if (this.netlist && this.sheet && this.getDef) {
      wireSegmentCurrents = this.compiledWireFlow
        ? this.compiledWireFlow.solve(pinInjections)
        : {};
      for (const [wireId, nid] of Object.entries(this.netlist.wireNodes)) {
        wireVoltages[wireId] = nodeVoltages[nid] ?? 0;
        const segs = wireSegmentCurrents[wireId] ?? [];
        let best = 0;
        for (const sVal of segs) {
          if (Math.abs(sVal) > Math.abs(best)) best = sVal;
        }
        wireCurrents[wireId] = best;
      }
    }

    return {
      time: this.time,
      dt: this.config.dt,
      stepCount: this.stepCount,
      nodeVoltages,
      pinVoltages,
      componentCurrents,
      pinCurrents,
      componentPowers,
      wireCurrents,
      wireSegmentCurrents,
      wireVoltages,
      maxAbsVoltage,
      maxAbsPower,
      visualStates,
      scopeSamples,
      errors: this.errors,
    };
  }

  /**
   * Devuelve el arreglo de corrientes (A) que ENTRAN al grafo de cables desde cada pin del elemento.
   * Cumple KCL: sum(inyecciones) = 0 para elementos flotantes.
   */
  private computePinInjections(
    el: CompiledElement,
    x: Float64Array,
    primaryCurrent: number
  ): number[] {
    const n = el.nodes;
    const prm = el.comp.params;
    const live = el.comp.liveState ?? {};
    const type = el.def.modelType;
    const out = new Array<number>(n.length).fill(0);

    switch (type) {
      case 'resistor':
      case 'lamp':
      case 'capacitor':
      case 'inductor':
      case 'motor_dc':
      case 'diode':
      case 'led':
      case 'zener':
      case 'switch_spst':
      case 'pushbutton':
      case 'ammeter':
      case 'ammeter_ac':
      case 'probe_i':
      case 'fuse':
      case 'vsource_dc':
      case 'vsource_ac':
      case 'vsource_pwm':
      case 'isource_dc':
      case 'sensor_4_20ma':
      case 'sensor_switch_2w':
      case 'valve_prop':
      case 'valve_onoff': {
        // primaryCurrent fluye de pin 0 -> pin 1 dentro del componente
        // => entra a la red por pin 1 (+i) y sale de la red hacia pin 0 (-i)
        if (n.length >= 2) {
          out[0] = -primaryCurrent;
          out[1] = primaryCurrent;
        }
        break;
      }
      case 'vcc':
        if (n.length >= 1) out[0] = -primaryCurrent;
        break;
      case 'potentiometer': {
        if (n.length >= 3) {
          const rTot = Math.max(1, Number(prm.resistance ?? 10000));
          const pos = Math.max(0.005, Math.min(0.995, Number(live.position ?? prm.position ?? 0.5)));
          const v0 = this.getNodeV(x, n[0]);
          const v1 = this.getNodeV(x, n[1]);
          const vw = this.getNodeV(x, n[2]);
          const i0w = (v0 - vw) / (rTot * pos);
          const iw1 = (vw - v1) / (rTot * (1 - pos));
          out[0] = -i0w;
          out[1] = iw1;
          out[2] = i0w - iw1;
        }
        break;
      }
      case 'bridge_rectifier': {
        if (n.length >= 4) {
          const vf = Number(prm.vf ?? 0.7);
          const rs = Number(prm.rs ?? 0.05);
          const d02 = evalDiode(this.getNodeV(x, n[0]) - this.getNodeV(x, n[2]), vf, rs).current;
          const d12 = evalDiode(this.getNodeV(x, n[1]) - this.getNodeV(x, n[2]), vf, rs).current;
          const d30 = evalDiode(this.getNodeV(x, n[3]) - this.getNodeV(x, n[0]), vf, rs).current;
          const d31 = evalDiode(this.getNodeV(x, n[3]) - this.getNodeV(x, n[1]), vf, rs).current;
          out[0] = d30 - d02;
          out[1] = d31 - d12;
          out[2] = d02 + d12;
          out[3] = -(d30 + d31);
        }
        break;
      }
      case 'mosfet_n':
      case 'mosfet_p':
      case 'jfet_n':
      case 'igbt':
      case 'bjt_npn':
      case 'bjt_pnp': {
        // Pines: 0=G/B, 1=D/C, 2=S/E
        if (n.length >= 3) {
          out[0] = 0;
          out[1] = -primaryCurrent;
          out[2] = primaryCurrent;
        }
        break;
      }
      case 'igbt_half_bridge': {
        // Pines: 0=DC+, 1=DC-, 2=OUT, 3=GH, 4=GL
        if (n.length >= 5) {
          const vth = Number(prm.vth ?? 5.0);
          const vcesat = Number(prm.vcesat ?? 1.5);
          const ron = Number(prm.ron ?? 0.03);
          const diodeVf = Number(prm.diodeVf ?? 0.9);
          const vRef = this.getNodeV(x, n[1]);
          const vgh = this.getNodeV(x, n[3]) - vRef;
          const vgl = this.getNodeV(x, n[4]) - vRef;

          const vceH = this.getNodeV(x, n[0]) - this.getNodeV(x, n[2]);
          const iTop =
            evalIGBT(vgh, vceH, vth, vcesat, ron).ice - evalDiode(-vceH, diodeVf, ron).current;

          const vceL = this.getNodeV(x, n[2]) - this.getNodeV(x, n[1]);
          const iBot =
            evalIGBT(vgl, vceL, vth, vcesat, ron).ice - evalDiode(-vceL, diodeVf, ron).current;

          out[0] = -iTop;
          out[1] = iBot;
          out[2] = iTop - iBot;
        }
        break;
      }
      case 'igbt_3phase_bridge': {
        // Pines: 0=DC+, 1=DC-, 2=U, 3=V, 4=W, 5..10=Gates
        if (n.length >= 11) {
          const vth = Number(prm.vth ?? 5.0);
          const vcesat = Number(prm.vcesat ?? 1.5);
          const ron = Number(prm.ron ?? 0.03);
          const diodeVf = Number(prm.diodeVf ?? 0.9);
          const vRef = this.getNodeV(x, n[1]);
          const legs: [number, number, number][] = [
            [2, 5, 6],
            [3, 7, 8],
            [4, 9, 10],
          ];
          let sumTop = 0;
          let sumBot = 0;
          for (const [pOut, pGH, pGL] of legs) {
            const vgh = this.getNodeV(x, n[pGH]) - vRef;
            const vgl = this.getNodeV(x, n[pGL]) - vRef;
            const vceH = this.getNodeV(x, n[0]) - this.getNodeV(x, n[pOut]);
            const iTop =
              evalIGBT(vgh, vceH, vth, vcesat, ron).ice - evalDiode(-vceH, diodeVf, ron).current;
            const vceL = this.getNodeV(x, n[pOut]) - this.getNodeV(x, n[1]);
            const iBot =
              evalIGBT(vgl, vceL, vth, vcesat, ron).ice - evalDiode(-vceL, diodeVf, ron).current;
            sumTop += iTop;
            sumBot += iBot;
            out[pOut] = iTop - iBot;
          }
          out[0] = -sumTop;
          out[1] = sumBot;
        }
        break;
      }
      case 'opamp':
      case 'comparator':
      case 'regulator':
      case 'timer555':
        if (n.length >= 3) out[2] = primaryCurrent;
        break;
      case 'wattmeter':
        if (n.length >= 4) {
          out[0] = -primaryCurrent;
          out[1] = primaryCurrent;
        }
        break;
      case 'ohmmeter':
        if (n.length >= 2) {
          out[0] = primaryCurrent;
          out[1] = -primaryCurrent;
        }
        break;
      case 'multimeter':
        if (n.length >= 2) {
          const mode = String(prm.mode ?? 'v_dc');
          if (mode === 'i_dc' || mode === 'i_ac') {
            out[0] = -primaryCurrent;
            out[1] = primaryCurrent;
          } else if (mode === 'ohm') {
            out[0] = primaryCurrent;
            out[1] = -primaryCurrent;
          }
        }
        break;
      case 'sensor_fuel_0_10v': {
        // Pines: 0=+24V, 1=0V, 2=OUT, 3=FULL
        if (n.length >= 4) {
          const v0 = this.getNodeV(x, n[0]);
          const v1 = this.getNodeV(x, n[1]);
          const v2 = this.getNodeV(x, n[2]);
          const v3 = this.getNodeV(x, n[3]);
          const iSup = (v0 - v1) / 1000;
          const levelPct = Number(live.value ?? prm.value ?? 50);
          const res = evalFuelLevel010V(
            v0 - v1,
            levelPct,
            Number(prm.vEmpty ?? 1.0),
            Number(prm.vFull ?? 10.0),
            Number(prm.vMinSupply ?? 12.0),
            Number(prm.fullThreshold ?? 95),
            Number(prm.rOut ?? 100)
          );
          const iOutToNet = res.iEq - res.gOut * (v2 - v1);
          const iFullToGnd = (v3 - v1) / (res.fullContactClosed ? 2.0 : 1e8);
          out[0] = -iSup;
          out[2] = iOutToNet;
          out[3] = -iFullToGnd;
          out[1] = iSup - iOutToNet + iFullToGnd;
        }
        break;
      }
      case 'sensor_prox_3w': {
        // Pines: 0=+24V, 1=0V, 2=OUT
        if (n.length >= 3) {
          const v0 = this.getNodeV(x, n[0]);
          const v1 = this.getNodeV(x, n[1]);
          const v2 = this.getNodeV(x, n[2]);
          const active = Boolean(live.active ?? prm.active ?? false);
          const outType = String(el.def.fixedParams?.outputType ?? 'pnp_pushpull') as DigitalSensor3WOutputType;
          const res = evalDigitalSensor3W(v0 - v1, active, outType, Number(prm.vMinSupply ?? 10));
          const iSup = (v0 - v1) / 2400;
          const i02 = (v0 - v2) / res.rToPos;
          const i21 = (v2 - v1) / res.rToNeg;
          out[0] = -(iSup + i02);
          out[1] = iSup + i21;
          out[2] = i02 - i21;
        }
        break;
      }
      case 'rocker_switch': {
        const variant = String(el.def.fixedParams?.rockerVariant ?? '1p_onoff');
        const pos = Number(live.pos ?? prm.pos ?? 0);
        const addBr = (a: number, b: number, iAB: number) => {
          if (a < out.length && b < out.length) {
            out[a] -= iAB;
            out[b] += iAB;
          }
        };
        const addLed = (aIdx: number, kIdx: number) => {
          if (aIdx >= n.length || kIdx >= n.length) return;
          const iL = evalDiode(this.getNodeV(x, n[aIdx]) - this.getNodeV(x, n[kIdx]), 2.0, 1800).current;
          addBr(aIdx, kIdx, iL);
        };
        if (variant === '1p_mom' || variant === '1p_onoff') {
          if (n.length >= 6) {
            addBr(0, 1, (this.getNodeV(x, n[0]) - this.getNodeV(x, n[1])) / (pos !== 0 ? 0.05 : 1e8));
            addLed(2, 3);
            addLed(4, 5);
          }
        } else if (variant === '2w_mom') {
          if (n.length >= 7) {
            addBr(0, 1, (this.getNodeV(x, n[0]) - this.getNodeV(x, n[1])) / (pos === -1 ? 0.05 : 1e8));
            addBr(1, 2, (this.getNodeV(x, n[1]) - this.getNodeV(x, n[2])) / (pos === 1 ? 0.05 : 1e8));
            addLed(3, 4);
            addLed(5, 6);
          }
        } else if (variant === '2p_onoff') {
          if (n.length >= 8) {
            addBr(0, 1, (this.getNodeV(x, n[0]) - this.getNodeV(x, n[1])) / (pos !== 0 ? 0.05 : 1e8));
            addBr(2, 3, (this.getNodeV(x, n[2]) - this.getNodeV(x, n[3])) / (pos !== 0 ? 0.05 : 1e8));
            addLed(4, 5);
            addLed(6, 7);
          }
        } else if (variant === 'wiper_dpdt') {
          if (n.length >= 10) {
            addBr(0, 1, (this.getNodeV(x, n[0]) - this.getNodeV(x, n[1])) / (pos === 1 ? 0.05 : 1e8));
            addBr(1, 2, (this.getNodeV(x, n[1]) - this.getNodeV(x, n[2])) / (pos === -1 ? 0.05 : 1e8));
            addBr(3, 4, (this.getNodeV(x, n[3]) - this.getNodeV(x, n[4])) / (pos === 1 ? 0.05 : 1e8));
            addBr(4, 5, (this.getNodeV(x, n[4]) - this.getNodeV(x, n[5])) / (pos === -1 ? 0.05 : 1e8));
            addLed(6, 7);
            addLed(8, 9);
          }
        }
        break;
      }
      case 'relay': {
        if (n.length >= 5) {
          const iCoil = (this.getNodeV(x, n[0]) - this.getNodeV(x, n[1])) / Math.max(1, Number(prm.coilR ?? 360));
          const iNo = (this.getNodeV(x, n[2]) - this.getNodeV(x, n[3])) / (el.state.relayClosed ? 0.02 : 1e8);
          const iNc = (this.getNodeV(x, n[2]) - this.getNodeV(x, n[4])) / (el.state.relayClosed ? 1e8 : 0.02);
          out[0] = -iCoil;
          out[1] = iCoil;
          out[2] = -(iNo + iNc);
          out[3] = iNo;
          out[4] = iNc;
        }
        break;
      }
      case 'relay_dpdt': {
        if (n.length >= 8) {
          const iCoil = (this.getNodeV(x, n[0]) - this.getNodeV(x, n[1])) / Math.max(1, Number(prm.coilR ?? 600));
          const iNo1 = (this.getNodeV(x, n[2]) - this.getNodeV(x, n[3])) / (el.state.relayClosed ? 0.02 : 1e8);
          const iNc1 = (this.getNodeV(x, n[2]) - this.getNodeV(x, n[4])) / (el.state.relayClosed ? 1e8 : 0.02);
          const iNo2 = (this.getNodeV(x, n[5]) - this.getNodeV(x, n[6])) / (el.state.relayClosed ? 0.02 : 1e8);
          const iNc2 = (this.getNodeV(x, n[5]) - this.getNodeV(x, n[7])) / (el.state.relayClosed ? 1e8 : 0.02);
          out[0] = -iCoil;
          out[1] = iCoil;
          out[2] = -(iNo1 + iNc1);
          out[3] = iNo1;
          out[4] = iNc1;
          out[5] = -(iNo2 + iNc2);
          out[6] = iNo2;
          out[7] = iNc2;
        }
        break;
      }
      case 'relay_spst': {
        if (n.length >= 4) {
          const iCoil = (this.getNodeV(x, n[0]) - this.getNodeV(x, n[1])) / Math.max(1, Number(prm.coilR ?? 80));
          const iCont =
            (this.getNodeV(x, n[2]) - this.getNodeV(x, n[3])) /
            (el.state.relayClosed ? Number(prm.rOn ?? 0.005) : 1e8);
          out[0] = -iCoil;
          out[1] = iCoil;
          out[2] = -iCont;
          out[3] = iCont;
        }
        break;
      }
      case 'contactor': {
        if (n.length >= 8) {
          const iCoil = (this.getNodeV(x, n[0]) - this.getNodeV(x, n[1])) / Math.max(1, Number(prm.coilR ?? 200));
          const rC = el.state.relayClosed ? 0.01 : 1e8;
          const i1 = (this.getNodeV(x, n[2]) - this.getNodeV(x, n[3])) / rC;
          const i2 = (this.getNodeV(x, n[4]) - this.getNodeV(x, n[5])) / rC;
          const i3 = (this.getNodeV(x, n[6]) - this.getNodeV(x, n[7])) / rC;
          out[0] = -iCoil;
          out[1] = iCoil;
          out[2] = -i1;
          out[3] = i1;
          out[4] = -i2;
          out[5] = i2;
          out[6] = -i3;
          out[7] = i3;
        }
        break;
      }
      case 'diode_dual': {
        if (n.length >= 4) {
          const vf = Number(prm.vf ?? 0.64);
          const rs = Number(prm.rs ?? 0.05);
          const i1 = evalDiode(this.getNodeV(x, n[0]) - this.getNodeV(x, n[1]), vf, rs).current;
          const i2 = evalDiode(this.getNodeV(x, n[2]) - this.getNodeV(x, n[3]), vf, rs).current;
          out[0] = -i1;
          out[1] = i1;
          out[2] = -i2;
          out[3] = i2;
        }
        break;
      }
      case 'dcdc_converter': {
        if (n.length >= 4) {
          const v0 = this.getNodeV(x, n[0]);
          const v1 = this.getNodeV(x, n[1]);
          const v2 = this.getNodeV(x, n[2]);
          const v3 = this.getNodeV(x, n[3]);
          const vIn = v0 - v1;
          const res = evalDcDcConverter(
            vIn,
            this.getNumParam(el, 'vOut', 12),
            this.getNumParam(el, 'vMinIn', 18),
            this.getNumParam(el, 'rOut', 0.02)
          );
          const iQuiescent = vIn / 1000;
          const iReflect =
            res.active && el.state.iPrev > 0
              ? (el.state.iPrev * res.vTarget) / (0.85 * Math.max(12, vIn))
              : 0;
          const iInTot = iQuiescent + iReflect;
          const iOut = res.iEq - res.gOut * (v2 - v3);
          const iRef = (v1 - v3) / 1e5;
          out[0] = -iInTot;
          out[1] = iInTot - iRef;
          out[2] = iOut;
          out[3] = -iOut + iRef;
        }
        break;
      }
      case 'sensor_volt': {
        // Pines: 0=V+, 1=OUT, 2=GND
        if (n.length >= 3) {
          const v0 = this.getNodeV(x, n[0]);
          const v1 = this.getNodeV(x, n[1]);
          const v2 = this.getNodeV(x, n[2]);
          const iSup = (v0 - v2) / 1000;
          const val = Number(live.value ?? prm.value ?? 125);
          const res = evalAnalogVoltageSensor(
            v0 - v2,
            val,
            Number(prm.minVal ?? 0),
            Number(prm.maxVal ?? 250),
            Number(prm.vMinOut ?? 0.2),
            Number(prm.vMaxOut ?? 4.8),
            Number(prm.rOut ?? 100)
          );
          const iOutToNet = res.iEq - res.gOut * (v1 - v2);
          out[0] = -iSup;
          out[1] = iOutToNet;
          out[2] = iSup - iOutToNet;
        }
        break;
      }
      case 'industrial_controller': {
        if (n.length >= 2 && el.state.ctrl) {
          const ctrl = el.state.ctrl;
          const layout = getControllerLayout(prm);
          const addBranch = (a: number, b: number, iFromAToB: number) => {
            if (a < out.length && b < out.length) {
              out[a] -= iFromAToB;
              out[b] += iFromAToB;
            }
          };
          const v = n.map((nid) => this.getNodeV(x, nid));
          addBranch(0, 1, (v[0] - v[1]) / 240);

          const rShunt = Math.max(10, Number(prm.rShunt ?? 250));
          for (let i = 0; i < layout.inputs.length; i++) {
            const pIdx = 2 + i;
            if (pIdx >= v.length) continue;
            const ch = layout.inputs[i];
            const rIn = ch.kind === 'ai_ma' ? rShunt : ch.kind === 'ai_v' ? 1e5 : 1e4;
            addBranch(pIdx, 1, (v[pIdx] - v[1]) / rIn);
          }

          const vMinSup = Number(prm.vMinSupply ?? 9.0);
          const vRef = Number(prm.vRef ?? 5.0);
          const pwmFreq = Math.max(20, Number(prm.pwmFreq ?? 150));
          const phase = (((this.time * pwmFreq) % 1) + 1) % 1;
          const outBase = 2 + layout.inputs.length;

          for (let i = 0; i < layout.outputs.length; i++) {
            const pIdx = outBase + i;
            if (pIdx >= v.length) continue;
            const ch = layout.outputs[i];
            if (ch.kind === 'vref') {
              if (v[0] - v[1] >= vMinSup) {
                addBranch(1, pIdx, 0.1 * (vRef - (v[pIdx] - v[1])));
              } else {
                addBranch(pIdx, 1, (v[pIdx] - v[1]) / 1e4);
              }
            } else if (ch.kind === 'do_onoff') {
              if (ctrl.powered && Boolean(ctrl.doStates[ch.id])) {
                addBranch(0, pIdx, (v[0] - v[pIdx]) / 0.25);
                addBranch(pIdx, 1, (v[pIdx] - v[1]) / 1e5);
              } else {
                addBranch(0, pIdx, (v[0] - v[pIdx]) / 1e6);
                addBranch(pIdx, 1, (v[pIdx] - v[1]) / 1e4);
              }
            } else if (ch.kind === 'pwm_prop') {
              const duty = ctrl.propStates[ch.id]?.duty ?? 0;
              if (ctrl.powered && duty > 0.005) {
                if (phase < duty) {
                  addBranch(0, pIdx, (v[0] - v[pIdx]) / 0.25);
                  addBranch(pIdx, 1, (v[pIdx] - v[1]) / 1e6);
                } else {
                  addBranch(0, pIdx, (v[0] - v[pIdx]) / 1e6);
                  addBranch(pIdx, 1, (v[pIdx] - v[1]) / 0.3);
                }
              } else {
                addBranch(0, pIdx, (v[0] - v[pIdx]) / 1e6);
                addBranch(pIdx, 1, (v[pIdx] - v[1]) / 1e4);
              }
            }
          }
        }
        break;
      }
      case 'plc_modular': {
        if (n.length >= 2 && el.state.plc) {
          const plc = el.state.plc;
          const layout = el.plcLayout ?? getPlcLayout(prm, el.def.fixedParams);
          const addBranch = (a: number, b: number, iFromAToB: number) => {
            if (a < out.length && b < out.length) {
              out[a] -= iFromAToB;
              out[b] += iFromAToB;
            }
          };
          const v = n.map((nid) => this.getNodeV(x, nid));
          addBranch(0, 1, (v[0] - v[1]) / 120);

          const rShunt = Math.max(10, Number(prm.rShunt ?? 250));
          for (let idx = 0; idx < layout.inputs.length; idx++) {
            const pIdx = 2 + idx;
            if (pIdx >= v.length || n[pIdx] <= 0) continue;
            const ch = layout.inputs[idx];
            const rIn = ch.kind === 'ai_4_20ma' ? rShunt : ch.kind === 'ai_0_10v' ? 1e5 : 4700;
            addBranch(pIdx, 1, (v[pIdx] - v[1]) / rIn);
          }

          const vSupNow = Math.max(0, v[0] - v[1]);
          const outBase = 2 + layout.inputs.length;
          for (let idx = 0; idx < layout.outputs.length; idx++) {
            const pIdx = outBase + idx;
            if (pIdx >= v.length || n[pIdx] <= 0) continue;
            const ch = layout.outputs[idx];
            const addr = normalizePlcAddress(ch.address);
            if (ch.kind === 'do_24v') {
              if (plc.powered && plc.cpuRun && Boolean(plc.mem.Q[addr])) {
                addBranch(0, pIdx, (v[0] - v[pIdx]) / 0.25);
                addBranch(pIdx, 1, (v[pIdx] - v[1]) / 1e5);
              } else {
                addBranch(0, pIdx, (v[0] - v[pIdx]) / 1e6);
                addBranch(pIdx, 1, (v[pIdx] - v[1]) / 1e4);
              }
            } else if (ch.kind === 'ao_0_10v') {
              if (plc.powered && plc.cpuRun) {
                const vOut = siemensCountsToVolts(plc.mem.QW[addr] ?? 0);
                addBranch(1, pIdx, 0.1 * (vOut - (v[pIdx] - v[1])));
              } else {
                addBranch(pIdx, 1, (v[pIdx] - v[1]) / 1e4);
              }
            } else if (ch.kind === 'ao_4_20ma') {
              if (plc.powered && plc.cpuRun) {
                const iTarget = siemensCountsToMa(plc.mem.QW[addr] ?? 0) / 1000;
                const vPin = v[pIdx] - v[1];
                const vMaxComp = Math.max(2, vSupNow - 2.0);
                if (vPin < vMaxComp) {
                  addBranch(0, pIdx, iTarget);
                  addBranch(pIdx, 1, vPin / 1e5);
                } else {
                  addBranch(1, pIdx, 0.05 * (vMaxComp - vPin));
                }
              } else {
                addBranch(pIdx, 1, (v[pIdx] - v[1]) / 1e4);
              }
            }
          }
        }
        break;
      }
      case 'mcu_board': {
        if (n.length >= 2 && el.state.mcu) {
          const spec = el.mcuSpec ?? getMcuBoardSpec(el.def.id);
          if (spec) {
            const mcu = el.state.mcu;
            const live = el.comp.liveState ?? {};
            const addBranch = (a: number, b: number, iFromAToB: number) => {
              if (a < out.length && b < out.length) {
                out[a] -= iFromAToB;
                out[b] += iFromAToB;
              }
            };
            const v = n.map((nid) => this.getNodeV(x, nid));
            const usbPowered =
              live.usbPowered !== undefined ? Boolean(live.usbPowered) : Boolean(prm.usbPowered ?? true);
            if (usbPowered) {
              addBranch(1, 0, 2.0 * (spec.vLogic - (v[0] - v[1])));
            } else {
              addBranch(0, 1, (v[0] - v[1]) / 100);
            }

            const pwmFreq = Math.max(20, Number(prm.pwmFreqHz ?? 500));
            const phase = (((this.time * pwmFreq) % 1) + 1) % 1;

            for (let idx = 2; idx < spec.pins.length; idx++) {
              if (idx >= v.length || n[idx] <= 0) continue;
              const pinCfg = spec.pins[idx];
              const mode = mcu.pinModes[pinCfg.id] ?? 'INPUT';
              const vPin = v[idx] - v[1];
              if (!mcu.powered) {
                addBranch(idx, 1, vPin / 1e5);
                continue;
              }
              if (mode === 'OUTPUT') {
                const outV = mcu.pinOutDigital[pinCfg.id] ? spec.vLogic : 0;
                addBranch(1, idx, (outV - vPin) / 25);
              } else if (mode === 'PWM') {
                const duty = (mcu.pinOutPwm[pinCfg.id] ?? 0) / 255;
                const outV = duty >= 0.996 ? spec.vLogic : duty <= 0.004 ? 0 : phase < duty ? spec.vLogic : 0;
                addBranch(1, idx, (outV - vPin) / 25);
              } else if (mode === 'DAC') {
                const outV = ((mcu.pinOutDac[pinCfg.id] ?? 0) / 255) * spec.vLogic;
                addBranch(1, idx, (outV - vPin) / 50);
              } else if (mode === 'INPUT_PULLUP') {
                addBranch(1, idx, (spec.vLogic - vPin) / 30000);
              } else {
                addBranch(idx, 1, vPin / 1e6);
              }
            }
          }
        }
        break;
      }
      default:
        break;
    }

    return out;
  }
}
