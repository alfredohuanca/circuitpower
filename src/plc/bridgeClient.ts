/**
 * Cliente WebSocket del navegador para sincronizar un PLC Modular en CircuitMay
 * con el puente local `tools/plc-bridge/server.mjs` (STEP 7 / TIA Portal / Modbus / OPC UA).
 */

import type { SimController } from '../engine/useSimulationWorker';
import type { PlcBridgeConfig } from './types';

export interface PlcBridgeSessionInfo {
  connected: boolean;
  connecting: boolean;
  cpuRun: boolean;
  latencyMs: number | null;
  message: string;
  driver: string;
  lastOutputs?: { Q: Record<string, boolean>; QW: Record<string, number> };
}

type Listener = () => void;

class PlcBridgeManager {
  private sockets = new Map<string, WebSocket>();
  private states = new Map<string, PlcBridgeSessionInfo>();
  private listeners = new Set<Listener>();
  private simCtrl: SimController | null = null;
  private lastSyncSent = new Map<string, number>();

  setSimController(ctrl: SimController | null): void {
    this.simCtrl = ctrl;
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(): void {
    for (const fn of this.listeners) fn();
  }

  getInfo(plcId: string): PlcBridgeSessionInfo {
    return (
      this.states.get(plcId) ?? {
        connected: false,
        connecting: false,
        cpuRun: true,
        latencyMs: null,
        message: 'Desconectado (inicia `npm run bridge` en tu PC para modo Online).',
        driver: 'mock_s7',
      }
    );
  }

  connect(plcId: string, cfg: PlcBridgeConfig, addresses: string[]): void {
    this.disconnect(plcId, false);
    this.states.set(plcId, {
      connected: false,
      connecting: true,
      cpuRun: true,
      latencyMs: null,
      message: `Conectando con ${cfg.url}...`,
      driver: cfg.driver,
    });
    this.emit();

    let ws: WebSocket;
    try {
      ws = new WebSocket(cfg.url);
    } catch (err) {
      this.states.set(plcId, {
        connected: false,
        connecting: false,
        cpuRun: false,
        latencyMs: null,
        message: `URL WebSocket inválida: ${err instanceof Error ? err.message : String(err)}`,
        driver: cfg.driver,
      });
      this.emit();
      return;
    }

    this.sockets.set(plcId, ws);

    ws.onopen = () => {
      ws.send(
        JSON.stringify({
          type: 'CONNECT',
          plcId,
          driver: cfg.driver,
          host: cfg.host,
          port: cfg.port,
          rack: cfg.rack,
          slot: cfg.slot,
          addresses,
        })
      );
    };

    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(String(ev.data)) as {
          type: string;
          plcId?: string;
          connected?: boolean;
          driver?: string;
          message?: string;
          cpuRun?: boolean;
          Q?: Record<string, boolean>;
          QW?: Record<string, number>;
          tsEcho?: number;
        };
        const cur = this.getInfo(plcId);
        if (msg.type === 'STATUS') {
          const connected = Boolean(msg.connected);
          const cpuRun = msg.cpuRun !== undefined ? Boolean(msg.cpuRun) : true;
          this.states.set(plcId, {
            ...cur,
            connected,
            connecting: false,
            cpuRun,
            driver: msg.driver || cur.driver,
            message: msg.message || (connected ? 'Conectado' : 'Desconectado'),
          });
          this.simCtrl?.sendLiveState(plcId, {
            bridgeConnected: connected,
            bridgeRun: cpuRun,
          });
          this.emit();
        } else if (msg.type === 'OUTPUTS') {
          const Q = msg.Q ?? {};
          const QW = msg.QW ?? {};
          const rtt = typeof msg.tsEcho === 'number' ? Math.max(0, Math.round(performance.now() - msg.tsEcho)) : cur.latencyMs;
          const cpuRun = msg.cpuRun !== undefined ? Boolean(msg.cpuRun) : true;
          this.states.set(plcId, {
            ...cur,
            connected: true,
            connecting: false,
            cpuRun,
            latencyMs: rtt,
            lastOutputs: { Q, QW },
          });
          this.simCtrl?.sendLiveState(plcId, {
            bridgeConnected: true,
            bridgeRun: cpuRun,
            extOutputsJson: JSON.stringify({ Q, QW }),
          });
          this.emit();
        }
      } catch {
        // Ignorar trama malformada
      }
    };

    ws.onerror = () => {
      this.states.set(plcId, {
        connected: false,
        connecting: false,
        cpuRun: false,
        latencyMs: null,
        message: 'No se pudo conectar al puente local. Ejecuta `npm run bridge` en la terminal.',
        driver: cfg.driver,
      });
      this.simCtrl?.sendLiveState(plcId, { bridgeConnected: false });
      this.emit();
    };

    ws.onclose = () => {
      const cur = this.getInfo(plcId);
      if (cur.connected || cur.connecting) {
        this.states.set(plcId, {
          ...cur,
          connected: false,
          connecting: false,
          latencyMs: null,
          message:
            cur.message && !cur.message.startsWith('Conectado')
              ? cur.message
              : 'Conexión cerrada con el puente PLC.',
        });
        this.simCtrl?.sendLiveState(plcId, { bridgeConnected: false });
        this.emit();
      }
      if (this.sockets.get(plcId) === ws) {
        this.sockets.delete(plcId);
      }
    };
  }

  disconnect(plcId: string, notify = true): void {
    const ws = this.sockets.get(plcId);
    if (ws) {
      try {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'DISCONNECT', plcId }));
        }
        ws.close();
      } catch {
        // ignore
      }
      this.sockets.delete(plcId);
    }
    this.simCtrl?.sendLiveState(plcId, { bridgeConnected: false });
    if (notify) {
      const cur = this.getInfo(plcId);
      this.states.set(plcId, {
        ...cur,
        connected: false,
        connecting: false,
        latencyMs: null,
        message: 'Desconectado.',
      });
      this.emit();
    }
  }

  pushInputs(plcId: string, I: Record<string, boolean>, IW: Record<string, number>): void {
    const ws = this.sockets.get(plcId);
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    const info = this.getInfo(plcId);
    if (!info.connected) return;
    const now = performance.now();
    const prev = this.lastSyncSent.get(plcId) ?? 0;
    if (now - prev < 35) return; // Máx ~28 Hz de intercambio Online
    this.lastSyncSent.set(plcId, now);
    ws.send(
      JSON.stringify({
        type: 'SYNC_INPUTS',
        plcId,
        I,
        IW,
        ts: now,
      })
    );
  }
}

export const plcBridgeManager = new PlcBridgeManager();
