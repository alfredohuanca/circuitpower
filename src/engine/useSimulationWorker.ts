/**
 * Hook que conecta el estado Zustand con el Web Worker de simulación.
 */

import { useEffect, useRef } from 'react';
import { useAppStore } from '../editor/store';
import type { WorkerRequest, WorkerResponse } from './worker';

export interface SimController {
  reset: () => void;
  step: () => void;
  runTo: (targetTime: number) => void;
  sendLiveState: (componentId: string, patch: Record<string, number | boolean | string>) => void;
}

export function useSimulationWorker(): SimController {
  const workerRef = useRef<Worker | null>(null);

  const circuitRevision = useAppStore((s) => s.circuitRevision);
  const running = useAppStore((s) => s.running);
  const simSpeed = useAppStore((s) => s.simSpeed);
  const dt = useAppStore((s) => s.dt);
  const integration = useAppStore((s) => s.integration);
  const scopes = useAppStore((s) => s.project.scopes);

  // Crear Web Worker al montar
  useEffect(() => {
    const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    workerRef.current = worker;

    worker.onmessage = (ev: MessageEvent<WorkerResponse>) => {
      const msg = ev.data;
      if (msg.type === 'FRAME') {
        useAppStore.getState().ingestFrame(msg.frame);
      } else if (msg.type === 'STATUS') {
        useAppStore.getState().setRunning(msg.running);
      }
    };

    return () => {
      worker.terminate();
      workerRef.current = null;
    };
  }, []);

  // Recargar circuito cuando cambia la topología
  useEffect(() => {
    const w = workerRef.current;
    if (!w) return;
    const state = useAppStore.getState();
    const sheet = state.getActiveSheet();
    const trackedScopes = state.project.scopes.map((sc) => sc.componentId);
    w.postMessage({
      type: 'CONFIG',
      config: { dt: state.dt, stepsPerFrame: state.simSpeed, integration: state.integration },
    } satisfies WorkerRequest);
    w.postMessage({
      type: 'LOAD',
      sheet,
      preserveTime: false,
      trackedScopes,
    } satisfies WorkerRequest);
    if (state.running) {
      w.postMessage({ type: 'START' } satisfies WorkerRequest);
    }
  }, [circuitRevision]);

  // Actualizar scopes monitoreados sin reiniciar
  useEffect(() => {
    const w = workerRef.current;
    if (!w) return;
    w.postMessage({
      type: 'TRACK_SCOPES',
      componentIds: scopes.map((sc) => sc.componentId),
    } satisfies WorkerRequest);
  }, [scopes]);

  // Sincronizar configuración de velocidad/dt/integración
  useEffect(() => {
    const w = workerRef.current;
    if (!w) return;
    w.postMessage({
      type: 'CONFIG',
      config: { dt, stepsPerFrame: simSpeed, integration },
    } satisfies WorkerRequest);
  }, [dt, simSpeed, integration]);

  // Iniciar / Pausar
  useEffect(() => {
    const w = workerRef.current;
    if (!w) return;
    w.postMessage({ type: running ? 'START' : 'PAUSE' } satisfies WorkerRequest);
  }, [running]);

  return {
    reset: () => {
      useAppStore.getState().clearScopeBuffers();
      workerRef.current?.postMessage({ type: 'RESET' } satisfies WorkerRequest);
    },
    step: () => {
      workerRef.current?.postMessage({ type: 'STEP' } satisfies WorkerRequest);
    },
    runTo: (targetTime: number) => {
      workerRef.current?.postMessage({ type: 'RUN_TO', targetTime } satisfies WorkerRequest);
    },
    sendLiveState: (componentId, patch) => {
      useAppStore.getState().updateComponentLiveState(componentId, patch);
      workerRef.current?.postMessage({
        type: 'LIVE_STATE',
        componentId,
        patch,
      } satisfies WorkerRequest);
    },
  };
}
