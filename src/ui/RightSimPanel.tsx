/**
 * Panel lateral derecho estilo Falstad:
 * - Ejecutar / Pausar, Reiniciar, Paso único, Ejecutar hasta t = X
 * - Velocidad de simulación, Velocidad de corriente, Paso de tiempo dt, Integración
 * - Modo de color: Voltaje / Potencia
 * - Lectura de potencia total y tiempo simulado
 * - Controles en vivo de potenciómetros presentes en la hoja
 * - Mensajes de error de simulación y panel ERC con navegación al elemento
 */

import React, { useState } from 'react';
import {
  AlertTriangle,
  FastForward,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  StepForward,
} from 'lucide-react';
import { formatPower, formatTime, parseSI } from '../core/si';
import { useAppStore } from '../editor/store';
import type { SimController } from '../engine/useSimulationWorker';
import { getDefinitionById } from '../library/registry';

interface Props {
  simCtrl: SimController;
}

export const RightSimPanel: React.FC<Props> = ({ simCtrl }) => {
  const running = useAppStore((s) => s.running);
  const setRunning = useAppStore((s) => s.setRunning);
  const colorMode = useAppStore((s) => s.colorMode);
  const setColorMode = useAppStore((s) => s.setColorMode);
  const simSpeed = useAppStore((s) => s.simSpeed);
  const setSimSpeed = useAppStore((s) => s.setSimSpeed);
  const currentSpeed = useAppStore((s) => s.currentSpeed);
  const setCurrentSpeed = useAppStore((s) => s.setCurrentSpeed);
  const dt = useAppStore((s) => s.dt);
  const setDt = useAppStore((s) => s.setDt);
  const integration = useAppStore((s) => s.integration);
  const setIntegration = useAppStore((s) => s.setIntegration);
  const frame = useAppStore((s) => s.frame);
  const sheet = useAppStore((s) => s.getActiveSheet());
  const ercMessages = useAppStore((s) => s.ercMessages);
  const setSelectedIds = useAppStore((s) => s.setSelectedIds);
  const setViewport = useAppStore((s) => s.setViewport);
  const viewport = useAppStore((s) => s.viewport);

  const [runToInput, setRunToInput] = useState('10m');

  // Potencia total disipada (suma de potencias positivas)
  const totalPower = frame
    ? Object.values(frame.componentPowers).reduce((acc, p) => (p > 0 ? acc + p : acc), 0)
    : 0;

  // Potenciómetros presentes en la hoja para control deslizante en vivo
  const pots = sheet.components.filter(
    (c) => getDefinitionById(c.definitionId)?.modelType === 'potentiometer'
  );

  const handleRunTo = () => {
    const val = parseSI(runToInput);
    if (Number.isFinite(val) && val > 0) {
      simCtrl.runTo(val);
    }
  };

  const focusPoint = (x?: number, y?: number, compId?: string) => {
    if (compId) setSelectedIds([compId]);
    if (x !== undefined && y !== undefined) {
      setViewport({
        offsetX: 380 - x * 20 * viewport.zoom,
        offsetY: 240 - y * 20 * viewport.zoom,
      });
    }
  };

  return (
    <aside className="right-panel">
      <div className="dock-title">Simulación (Falstad)</div>

      <div className="sim-controls-body">
        {/* Botones principales */}
        <div className="sim-btn-row">
          <button
            className={`sim-main-btn ${running ? 'running' : 'paused'}`}
            onClick={() => setRunning(!running)}
          >
            {running ? <Pause size={14} /> : <Play size={14} />}
            {running ? 'Detener' : 'Ejecutar'}
          </button>
          <button className="secondary-btn" onClick={() => simCtrl.reset()} title="Reiniciar simulación">
            <RotateCcw size={14} /> Reiniciar
          </button>
        </div>

        <div className="sim-btn-row">
          <button className="secondary-btn full-w" onClick={() => simCtrl.step()}>
            <StepForward size={13} /> Paso único
          </button>
        </div>

        {/* Ejecutar hasta t = X */}
        <div className="run-to-row">
          <input
            value={runToInput}
            onChange={(e) => setRunToInput(e.target.value)}
            title="Tiempo objetivo (ej. 1m, 10m, 500u)"
          />
          <button className="secondary-btn" onClick={handleRunTo} title="Ejecutar hasta t = X">
            <FastForward size={13} /> Hasta t
          </button>
        </div>

        {/* Lecturas en vivo */}
        <div className="readout-card">
          <div className="readout-line">
            <span>Tiempo simulado:</span>
            <strong>{formatTime(frame?.time ?? 0)}</strong>
          </div>
          <div className="readout-line">
            <span>Potencia disipada:</span>
            <strong className="power-val">{formatPower(totalPower)}</strong>
          </div>
        </div>

        {/* Deslizadores estilo Falstad */}
        <div className="slider-group">
          <div className="slider-label">
            <span>Velocidad simulación</span>
            <span>{simSpeed} pasos/f</span>
          </div>
          <input
            type="range"
            min={1}
            max={60}
            value={simSpeed}
            onChange={(e) => setSimSpeed(Number(e.target.value))}
          />
        </div>

        <div className="slider-group">
          <div className="slider-label">
            <span>Velocidad de corriente</span>
            <span>{currentSpeed}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={currentSpeed}
            onChange={(e) => setCurrentSpeed(Number(e.target.value))}
          />
        </div>

        {/* Paso de tiempo y método de integración */}
        <div className="param-select-group">
          <label>Paso de tiempo (dt):</label>
          <select value={dt} onChange={(e) => setDt(Number(e.target.value))}>
            <option value={1e-6}>1 µs (alta frecuencia)</option>
            <option value={4e-6}>4 µs (PWM 5–20 kHz)</option>
            <option value={10e-6}>10 µs</option>
            <option value={20e-6}>20 µs (estándar)</option>
            <option value={50e-6}>50 µs</option>
            <option value={100e-6}>100 µs (60 Hz / AC)</option>
            <option value={500e-6}>500 µs</option>
            <option value={2e-3}>2 ms (digital lento)</option>
            <option value={5e-3}>5 ms</option>
          </select>
        </div>

        <div className="param-select-group">
          <label>Integración:</label>
          <select
            value={integration}
            onChange={(e) => setIntegration(e.target.value as 'trapezoidal' | 'backward_euler')}
          >
            <option value="trapezoidal">Trapezoidal (precisión)</option>
            <option value="backward_euler">Euler hacia atrás (amortiguado)</option>
          </select>
        </div>

        {/* Selector de modo de color */}
        <div className="color-mode-box">
          <label>Modo de color:</label>
          <div className="segmented">
            <button
              className={colorMode === 'voltage' ? 'active' : ''}
              onClick={() => setColorMode('voltage')}
            >
              Voltaje
            </button>
            <button
              className={colorMode === 'power' ? 'active' : ''}
              onClick={() => setColorMode('power')}
            >
              Potencia
            </button>
          </div>
          <div className="legend-row">
            {colorMode === 'voltage' ? (
              <>
                <span className="dot green" /> +V &nbsp;
                <span className="dot gray" /> 0V &nbsp;
                <span className="dot red" /> −V &nbsp;
                <span className="dot yellow" /> I
              </>
            ) : (
              <>
                <span className="dot red" /> Consume &nbsp;
                <span className="dot green" /> Entrega
              </>
            )}
          </div>
        </div>

        {/* Controles en vivo para Potenciómetros */}
        {pots.length > 0 && (
          <div className="live-controls-box">
            <div className="sub-title">Ajustes en Vivo</div>
            {pots.map((pot) => {
              const pos = Number(pot.liveState?.position ?? pot.params.position ?? 0.5);
              return (
                <div className="slider-group" key={pot.id}>
                  <div className="slider-label">
                    <span>{pot.refDes} (Cursor)</span>
                    <span>{Math.round(pos * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.01}
                    max={0.99}
                    step={0.01}
                    value={pos}
                    onChange={(e) =>
                      simCtrl.sendLiveState(pot.id, { position: Number(e.target.value) })
                    }
                  />
                </div>
              );
            })}
          </div>
        )}

        {/* Errores del motor de simulación */}
        {frame && frame.errors.length > 0 && (
          <div className="sim-error-box">
            <div className="err-header">
              <AlertTriangle size={14} /> Error de Simulación
            </div>
            {frame.errors.map((err, i) => (
              <div key={i} className="err-text">
                {err.message}
              </div>
            ))}
          </div>
        )}

        {/* Panel ERC */}
        <div className="erc-box">
          <div className="sub-title">
            <ShieldAlert size={13} /> Verificación ERC ({ercMessages.length})
          </div>
          {ercMessages.length === 0 ? (
            <div className="erc-ok">Sin errores ni advertencias eléctricas.</div>
          ) : (
            <div className="erc-list">
              {ercMessages.slice(0, 12).map((m) => (
                <div
                  key={m.id}
                  className={`erc-item ${m.severity}`}
                  onClick={() => focusPoint(m.x, m.y, m.componentId)}
                  title="Clic para localizar en el esquema"
                >
                  {m.message}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
};
