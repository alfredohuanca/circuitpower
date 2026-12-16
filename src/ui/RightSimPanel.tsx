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
  PanelRightClose,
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
  const toggleRightPanel = useAppStore((s) => s.toggleRightPanel);

  const [runToInput, setRunToInput] = useState('10m');

  // Potencia total disipada (suma de potencias positivas)
  const totalPower = frame
    ? Object.values(frame.componentPowers).reduce((acc, p) => (p > 0 ? acc + p : acc), 0)
    : 0;

  // Potenciómetros, sensores y controladores industriales presentes en la hoja para control en vivo
  const pots = sheet.components.filter(
    (c) => getDefinitionById(c.definitionId)?.modelType === 'potentiometer'
  );
  const loopSensors = sheet.components.filter(
    (c) => getDefinitionById(c.definitionId)?.modelType === 'sensor_4_20ma'
  );
  const voltSensors = sheet.components.filter(
    (c) => getDefinitionById(c.definitionId)?.modelType === 'sensor_volt'
  );
  const industrialCtrls = sheet.components.filter(
    (c) => getDefinitionById(c.definitionId)?.modelType === 'industrial_controller'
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
      <div className="dock-title dock-title-row">
        <span>Simulación</span>
        <button
          className="dock-collapse-btn"
          onClick={toggleRightPanel}
          title="Ocultar panel derecho"
          aria-label="Ocultar panel derecho"
        >
          <PanelRightClose size={14} />
        </button>
      </div>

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

        {/* Controles en vivo para Potenciómetros, Sensores y Controladores Industriales */}
        {(pots.length > 0 ||
          loopSensors.length > 0 ||
          voltSensors.length > 0 ||
          industrialCtrls.length > 0) && (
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
            {loopSensors.map((sensor) => {
              const def = getDefinitionById(sensor.definitionId);
              const minVal = Number(sensor.params.minVal ?? -50);
              const maxVal = Number(sensor.params.maxVal ?? 150);
              const val = Number(sensor.liveState?.value ?? sensor.params.value ?? 20);
              const qtyLabel = String(def?.fixedParams?.quantityLabel ?? 'Variable');
              const unit = String(def?.fixedParams?.unit ?? '°C');
              const curMa = (frame?.componentCurrents[sensor.id] ?? 0) * 1000;
              const saturated = Boolean(frame?.visualStates[sensor.id]?.saturated ?? false);
              const presets = [minVal, 0, 20, 100, maxVal].filter(
                (v, idx, arr) => v >= minVal && v <= maxVal && arr.indexOf(v) === idx
              );
              return (
                <div className="slider-group sensor-live-card" key={sensor.id}>
                  <div className="slider-label">
                    <span>
                      {sensor.refDes} ({qtyLabel})
                    </span>
                    <strong>
                      {val} {unit}
                    </strong>
                  </div>
                  <input
                    type="range"
                    min={minVal}
                    max={maxVal}
                    step={1}
                    value={val}
                    onChange={(e) =>
                      simCtrl.sendLiveState(sensor.id, { value: Number(e.target.value) })
                    }
                  />
                  <div className="sensor-live-meta">
                    <span className={saturated ? 'sensor-ma warn' : 'sensor-ma'}>
                      Salida: {curMa.toFixed(2)} mA{saturated ? ' (baja tensión)' : ''}
                    </span>
                  </div>
                  <div className="sensor-presets">
                    {presets.map((pv) => (
                      <button
                        key={pv}
                        type="button"
                        className={`preset-chip ${Math.abs(val - pv) < 0.5 ? 'active' : ''}`}
                        onClick={() => simCtrl.sendLiveState(sensor.id, { value: pv })}
                      >
                        {pv}
                        {unit}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
            {voltSensors.map((sensor) => {
              const def = getDefinitionById(sensor.definitionId);
              const minVal = Number(sensor.params.minVal ?? 0);
              const maxVal = Number(sensor.params.maxVal ?? 250);
              const val = Number(sensor.liveState?.value ?? sensor.params.value ?? 125);
              const qtyLabel = String(def?.fixedParams?.quantityLabel ?? 'Presión');
              const unit = String(def?.fixedParams?.unit ?? 'bar');
              const vOut = Number(frame?.visualStates[sensor.id]?.vOut ?? 0);
              const powered = Boolean(frame?.visualStates[sensor.id]?.powered ?? false);
              const presets = [minVal, 50, 125, 200, maxVal].filter(
                (v, idx, arr) => v >= minVal && v <= maxVal && arr.indexOf(v) === idx
              );
              return (
                <div className="slider-group sensor-live-card" key={sensor.id}>
                  <div className="slider-label">
                    <span>
                      {sensor.refDes} ({qtyLabel})
                    </span>
                    <strong>
                      {val} {unit}
                    </strong>
                  </div>
                  <input
                    type="range"
                    min={minVal}
                    max={maxVal}
                    step={1}
                    value={val}
                    onChange={(e) =>
                      simCtrl.sendLiveState(sensor.id, { value: Number(e.target.value) })
                    }
                  />
                  <div className="sensor-live-meta">
                    <span className={powered ? 'sensor-ma' : 'sensor-ma warn'}>
                      Salida: {powered ? `${vOut.toFixed(2)} V` : 'Sin alimentación V+'}
                    </span>
                  </div>
                  <div className="sensor-presets">
                    {presets.map((pv) => (
                      <button
                        key={pv}
                        type="button"
                        className={`preset-chip ${Math.abs(val - pv) < 0.5 ? 'active' : ''}`}
                        onClick={() => simCtrl.sendLiveState(sensor.id, { value: pv })}
                      >
                        {pv}
                        {unit}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
            {industrialCtrls.map((ctrl) => {
              const def = getDefinitionById(ctrl.definitionId);
              const vs = frame?.visualStates[ctrl.id];
              const src = String(
                ctrl.liveState?.controlSource ?? ctrl.params.controlSource ?? 'ai_ma'
              );
              const manualCmd = Number(ctrl.liveState?.manualCmd ?? ctrl.params.manualCmd ?? 0.5);
              const powered = Boolean(vs?.powered ?? false);
              const fault = String(vs?.fault ?? '');
              const aiMa = Number(vs?.aiMa ?? 0);
              const aiV = Number(vs?.aiV ?? 0);
              const inPwmDuty = Number(vs?.inPwmDuty ?? 0);
              const inFreqHz = Number(vs?.inFreqHz ?? 0);
              const doActive = Boolean(vs?.doActive ?? false);
              const propMeasMa = Number(vs?.propMeasMa ?? 0);
              const propDuty = Number(vs?.propDuty ?? 0);

              return (
                <div className="slider-group sensor-live-card" key={ctrl.id}>
                  <div className="slider-label">
                    <span>
                      {ctrl.refDes} ({def?.name})
                    </span>
                    <strong className={powered && !fault ? 'sensor-ma' : 'sensor-ma warn'}>
                      {fault || (powered ? 'OK' : 'SIN ALIM.')}
                    </strong>
                  </div>
                  <div className="param-select-group">
                    <label>Fuente de mando:</label>
                    <select
                      value={src}
                      onChange={(e) =>
                        simCtrl.sendLiveState(ctrl.id, { controlSource: e.target.value })
                      }
                    >
                      <option value="ai_ma">4–20 mA (AI_mA)</option>
                      <option value="ai_v">0,2–4,8 V (AI_V)</option>
                      <option value="in_pwm">Entrada PWM (IN_PWM)</option>
                      <option value="in_freq">Frecuencia Hz (IN_FRQ)</option>
                      <option value="manual">Consigna manual</option>
                    </select>
                  </div>
                  {src === 'manual' && (
                    <>
                      <div className="slider-label">
                        <span>Consigna manual</span>
                        <span>{Math.round(manualCmd * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.01}
                        value={manualCmd}
                        onChange={(e) =>
                          simCtrl.sendLiveState(ctrl.id, { manualCmd: Number(e.target.value) })
                        }
                      />
                    </>
                  )}
                  <div className="ctrl-telemetry-grid">
                    <span>4-20mA: {aiMa.toFixed(2)} mA</span>
                    <span>AI_V: {aiV.toFixed(2)} V</span>
                    <span>PWM In: {Math.round(inPwmDuty * 100)}%</span>
                    <span>Frec: {Math.round(inFreqHz)} Hz</span>
                    <span className={doActive ? 'sensor-ma' : ''}>
                      DO_ON: {doActive ? 'ON' : 'OFF'}
                    </span>
                    <span className="ctrl-pwm-val">
                      PWM_P: {Math.round(propMeasMa)} mA ({Math.round(propDuty * 100)}%)
                    </span>
                  </div>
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
