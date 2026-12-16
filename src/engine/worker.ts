/**
 * Web Worker del motor de simulación de CircuitMay.
 * Ejecuta el solver MNA en segundo plano para no bloquear nunca la interfaz Canvas/React.
 */

import type { Sheet, SimulationConfig, SimulationFrame } from '../core/types';
import { getDefinitionById } from '../library/registry';
import { CircuitSimulator } from './simulator';

export type WorkerRequest =
  | { type: 'LOAD'; sheet: Sheet; preserveTime?: boolean; trackedScopes: string[] }
  | { type: 'CONFIG'; config: Partial<SimulationConfig> }
  | { type: 'START' }
  | { type: 'PAUSE' }
  | { type: 'RESET' }
  | { type: 'STEP' }
  | { type: 'RUN_TO'; targetTime: number }
  | { type: 'TRACK_SCOPES'; componentIds: string[] }
  | { type: 'LIVE_STATE'; componentId: string; patch: Record<string, number | boolean | string> };

export type WorkerResponse =
  | { type: 'FRAME'; frame: SimulationFrame }
  | { type: 'STATUS'; running: boolean };

const sim = new CircuitSimulator();
let running = false;
let timerHandle: ReturnType<typeof setInterval> | null = null;

function stopLoop(): void {
  running = false;
  if (timerHandle !== null) {
    clearInterval(timerHandle);
    timerHandle = null;
  }
}

function startLoop(): void {
  if (running) return;
  running = true;
  // ~33 fps de emisión de frames hacia la UI
  timerHandle = setInterval(() => {
    if (!running) return;
    const frame = sim.runSteps();
    self.postMessage({ type: 'FRAME', frame } satisfies WorkerResponse);
    if (frame.errors.length > 0) {
      stopLoop();
      self.postMessage({ type: 'STATUS', running: false } satisfies WorkerResponse);
    }
  }, 30);
}

self.onmessage = (ev: MessageEvent<WorkerRequest>) => {
  const msg = ev.data;
  switch (msg.type) {
    case 'LOAD': {
      sim.setTrackedScopes(msg.trackedScopes);
      sim.loadCircuit(msg.sheet, getDefinitionById, msg.preserveTime);
      const frame = sim.buildFrame();
      self.postMessage({ type: 'FRAME', frame } satisfies WorkerResponse);
      break;
    }
    case 'CONFIG':
      sim.setConfig(msg.config);
      break;
    case 'TRACK_SCOPES':
      sim.setTrackedScopes(msg.componentIds);
      break;
    case 'LIVE_STATE':
      sim.updateLiveState(msg.componentId, msg.patch);
      break;
    case 'START':
      startLoop();
      self.postMessage({ type: 'STATUS', running: true } satisfies WorkerResponse);
      break;
    case 'PAUSE':
      stopLoop();
      self.postMessage({ type: 'STATUS', running: false } satisfies WorkerResponse);
      break;
    case 'RESET': {
      sim.reset();
      const frame = sim.buildFrame();
      self.postMessage({ type: 'FRAME', frame } satisfies WorkerResponse);
      break;
    }
    case 'STEP': {
      stopLoop();
      const frame = sim.runSteps(1);
      self.postMessage({ type: 'STATUS', running: false } satisfies WorkerResponse);
      self.postMessage({ type: 'FRAME', frame } satisfies WorkerResponse);
      break;
    }
    case 'RUN_TO': {
      stopLoop();
      const frame = sim.runTo(msg.targetTime);
      self.postMessage({ type: 'STATUS', running: false } satisfies WorkerResponse);
      self.postMessage({ type: 'FRAME', frame } satisfies WorkerResponse);
      break;
    }
  }
};
