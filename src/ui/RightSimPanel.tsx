/**
 * Panel lateral derecho estilo Falstad:
 * - Ejecutar / Pausar, Reiniciar, Paso único, Ejecutar hasta t = X
 * - Velocidad de simulación, Velocidad de corriente, Paso de tiempo dt, Integración
 * - Modo de color: Voltaje / Potencia
 * - Lectura de potencia total y tiempo simulado
 * - Controles en vivo de potenciómetros presentes en la hoja
 * - Mensajes de error de simulación y panel ERC con navegación al elemento
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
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
import type { SimulationFrame } from '../core/types';
import { getControllerLayout } from '../core/controllerLayout';
import { getPlcLayout } from '../plc/layout';
import { formatPower, formatSI, formatTime, parseSI } from '../core/si';
import { analyzeSheetTiming, useAppStore } from '../editor/store';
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
  const realTimeMode = useAppStore((s) => s.realTimeMode);
  const toggleRealTime = useAppStore((s) => s.toggleRealTime);
  const integration = useAppStore((s) => s.integration);
  const setIntegration = useAppStore((s) => s.setIntegration);
  const [frame, setFrame] = useState<SimulationFrame | null>(() => useAppStore.getState().frame);
  const lastUiSyncRef = useRef(0);
  const sheet = useAppStore((s) => s.getActiveSheet());
  const timingInfo = useMemo(() => analyzeSheetTiming(sheet), [sheet]);
  const ercMessages = useAppStore((s) => s.ercMessages);
  const setSelectedIds = useAppStore((s) => s.setSelectedIds);
  const setViewport = useAppStore((s) => s.setViewport);
  const viewport = useAppStore((s) => s.viewport);
  const toggleRightPanel = useAppStore((s) => s.toggleRightPanel);

  const [runToInput, setRunToInput] = useState('10m');

  // Limita actualizaciones del panel numérico a ~10 Hz durante la simulación continua
  useEffect(() => {
    return useAppStore.subscribe((state, prev) => {
      if (state.frame === prev.frame) return;
      const now = performance.now();
      const urgent =
        !state.running ||
        !state.frame ||
        state.frame.errors.length > 0 ||
        now - lastUiSyncRef.current >= 100;
      if (urgent) {
        lastUiSyncRef.current = now;
        setFrame(state.frame);
      }
    });
  }, []);

  // Potencia total disipada (suma de potencias positivas)
  const totalPower = frame
    ? Object.values(frame.componentPowers).reduce((acc, p) => (p > 0 ? acc + p : acc), 0)
    : 0;

  // Potenciómetros, sensores y controladores industriales presentes en la hoja para control en vivo
  const {
    pots,
    loopSensors,
    voltSensors,
    fuelSensors,
    proxSensors,
    procSwitches,
    rockerSwitches,
    industrialCtrls,
    plcModules,
    mcuBoards,
  } = useMemo(() => {
    const out = {
      pots: [] as typeof sheet.components,
      loopSensors: [] as typeof sheet.components,
      voltSensors: [] as typeof sheet.components,
      fuelSensors: [] as typeof sheet.components,
      proxSensors: [] as typeof sheet.components,
      procSwitches: [] as typeof sheet.components,
      rockerSwitches: [] as typeof sheet.components,
      industrialCtrls: [] as typeof sheet.components,
      plcModules: [] as typeof sheet.components,
      mcuBoards: [] as typeof sheet.components,
    };
    for (const c of sheet.components) {
      const m = getDefinitionById(c.definitionId)?.modelType;
      if (m === 'potentiometer') out.pots.push(c);
      else if (m === 'sensor_4_20ma') out.loopSensors.push(c);
      else if (m === 'sensor_volt') out.voltSensors.push(c);
      else if (m === 'sensor_fuel_0_10v') out.fuelSensors.push(c);
      else if (m === 'sensor_prox_3w') out.proxSensors.push(c);
      else if (m === 'sensor_switch_2w') out.procSwitches.push(c);
      else if (m === 'rocker_switch') out.rockerSwitches.push(c);
      else if (m === 'industrial_controller') out.industrialCtrls.push(c);
      else if (m === 'plc_modular') out.plcModules.push(c);
      else if (m === 'mcu_board') out.mcuBoards.push(c);
    }
    return out;
  }, [sheet.components]);
  const setPlcIdeCompId = useAppStore((s) => s.setPlcIdeCompId);
  const setMcuIdeCompId = useAppStore((s) => s.setMcuIdeCompId);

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
          <button className="secondary-btn" onClick={() => simCtrl.step()}>
            <StepForward size={13} /> Paso único
          </button>
          <button
            className={realTimeMode ? 'primary-btn' : 'secondary-btn'}
            aria-pressed={realTimeMode}
            onClick={toggleRealTime}
            title={
              realTimeMode
                ? 'Clic para desactivar Tiempo real y restaurar dt/velocidad previos'
                : 'Ajusta el dt seguro máximo para este circuito sin distorsionar ondas (sin aliasing)'
            }
          >
            {realTimeMode ? 'Tiempo real ON' : 'Tiempo real (1×)'}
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
            max={120}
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
            <option value={200e-6}>200 µs (MCU / PWM)</option>
            <option value={500e-6}>500 µs</option>
            <option value={1e-3}>1 ms (MCU / PLC tiempo real)</option>
            <option value={2e-3}>2 ms (digital lento)</option>
            <option value={5e-3}>5 ms</option>
          </select>
          {timingInfo.maxFreqHz > 0 && dt > 1 / (8 * timingInfo.maxFreqHz) && (
            <div className="sim-alias-warn">
              <span>
                Aliasing para {formatSI(timingInfo.maxFreqHz, 'Hz')}: usa dt ≤{' '}
                {formatTime(timingInfo.safeRealTimeDt)}
              </span>
              <button
                type="button"
                className="preset-chip"
                onClick={() => setDt(timingInfo.safeRealTimeDt)}
              >
                Ajustar
              </button>
            </div>
          )}
          {realTimeMode && timingInfo.maxFreqHz > 0 && timingInfo.safeRealTimeDt < 1e-3 && (
            <div className="si-hint">
              dt protegido en {formatTime(timingInfo.safeRealTimeDt)} para{' '}
              {formatSI(timingInfo.maxFreqHz, 'Hz')} sin aliasing.
            </div>
          )}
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

        {/* Controles en vivo para Potenciómetros, Sensores, Interruptores y Controladores Industriales */}
        {(pots.length > 0 ||
          loopSensors.length > 0 ||
          voltSensors.length > 0 ||
          fuelSensors.length > 0 ||
          proxSensors.length > 0 ||
          procSwitches.length > 0 ||
          rockerSwitches.length > 0 ||
          industrialCtrls.length > 0 ||
          plcModules.length > 0 ||
          mcuBoards.length > 0) && (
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
              const span = maxVal - minVal;
              const stepVal = span <= 5 ? 0.05 : span <= 20 ? 0.2 : span >= 300 ? 5 : 1;
              const roundPreset = (n: number) => Math.round(n * 100) / 100;
              const presets = [
                minVal,
                roundPreset(minVal + span * 0.25),
                roundPreset(minVal + span * 0.5),
                roundPreset(minVal + span * 0.75),
                maxVal,
              ].filter((v, idx, arr) => v >= minVal && v <= maxVal && arr.indexOf(v) === idx);
              return (
                <div className="slider-group sensor-live-card" key={sensor.id}>
                  <div className="slider-label">
                    <span>
                      {sensor.refDes} ({qtyLabel})
                    </span>
                    <strong>
                      {roundPreset(val)} {unit}
                    </strong>
                  </div>
                  <input
                    type="range"
                    min={minVal}
                    max={maxVal}
                    step={stepVal}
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
                        className={`preset-chip ${Math.abs(val - pv) < stepVal ? 'active' : ''}`}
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
            {fuelSensors.map((sensor) => {
              const val = Number(sensor.liveState?.value ?? sensor.params.value ?? 50);
              const vOut = Number(frame?.visualStates[sensor.id]?.vOut ?? 0);
              const powered = Boolean(frame?.visualStates[sensor.id]?.powered ?? false);
              const fullClosed = Boolean(frame?.visualStates[sensor.id]?.fullClosed ?? false);
              const presets = [0, 25, 50, 75, 100];
              return (
                <div className="slider-group sensor-live-card" key={sensor.id}>
                  <div className="slider-label">
                    <span>{sensor.refDes} (Combustible)</span>
                    <strong>{Math.round(val)} %</strong>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={val}
                    onChange={(e) =>
                      simCtrl.sendLiveState(sensor.id, { value: Number(e.target.value) })
                    }
                  />
                  <div className="sensor-live-meta">
                    <span className={powered ? 'sensor-ma' : 'sensor-ma warn'}>
                      {powered ? `Pin 3: ${vOut.toFixed(2)} V · Pin 4: ${fullClosed ? '0V LLENO' : 'ABIERTO'}` : 'Sin +24 V en Pin 1'}
                    </span>
                  </div>
                  <div className="sensor-presets">
                    {presets.map((pv) => (
                      <button
                        key={pv}
                        type="button"
                        className={`preset-chip ${Math.abs(val - pv) < 1 ? 'active' : ''}`}
                        onClick={() => simCtrl.sendLiveState(sensor.id, { value: pv })}
                      >
                        {pv}%
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
            {proxSensors.map((sensor) => {
              const def = getDefinitionById(sensor.definitionId);
              const active = Boolean(sensor.liveState?.active ?? sensor.params.active ?? false);
              const powered = Boolean(frame?.visualStates[sensor.id]?.powered ?? false);
              const vOut = Number(frame?.visualStates[sensor.id]?.vOut ?? 0);
              const activeLbl = String(def?.fixedParams?.activeLabel ?? 'ACTIVADO');
              const idleLbl = String(def?.fixedParams?.idleLabel ?? 'REPOSO');
              const outType = String(def?.fixedParams?.outputType ?? 'pnp_pushpull');
              return (
                <div className="slider-group sensor-live-card" key={sensor.id}>
                  <div className="slider-label">
                    <span>
                      {sensor.refDes} ({def?.name})
                    </span>
                  </div>
                  <button
                    type="button"
                    className={`secondary-btn full-w ${active ? 'active' : ''}`}
                    onClick={() => simCtrl.sendLiveState(sensor.id, { active: !active })}
                  >
                    {active ? activeLbl : idleLbl}
                  </button>
                  <div className="sensor-live-meta">
                    <span className={powered ? 'sensor-ma' : 'sensor-ma warn'}>
                      {!powered
                        ? 'Sin alimentación 24 V'
                        : outType === 'npn_open'
                          ? active
                            ? 'Salida S: 0 V (masa OK)'
                            : 'Salida S: Circuito abierto'
                          : outType === 'pnp_open'
                            ? active
                              ? `Salida: ${vOut.toFixed(1)} V (+24V OK)`
                              : 'Salida: Circuito abierto'
                            : `Salida Pin 4: ${vOut.toFixed(1)} V`}
                    </span>
                  </div>
                </div>
              );
            })}
            {procSwitches.map((sw) => {
              const def = getDefinitionById(sw.definitionId);
              const swMode = String(def?.fixedParams?.switchMode ?? 'binary');
              const closed = Boolean(frame?.visualStates[sw.id]?.closed ?? false);
              if (swMode === 'threshold') {
                const minVal = Number(def?.fixedParams?.minVal ?? 0);
                const maxVal = Number(def?.fixedParams?.maxVal ?? 100);
                const unit = String(def?.fixedParams?.unit ?? '');
                const qty = String(def?.fixedParams?.quantityLabel ?? 'Valor');
                const val = Number(sw.liveState?.value ?? sw.params.value ?? 0);
                const span = maxVal - minVal;
                const stepVal = span <= 5 ? 0.05 : span <= 50 ? 0.5 : span >= 500 ? 10 : 1;
                return (
                  <div className="slider-group sensor-live-card" key={sw.id}>
                    <div className="slider-label">
                      <span>
                        {sw.refDes} ({qty})
                      </span>
                      <strong>
                        {Math.round(val * 100) / 100} {unit}
                      </strong>
                    </div>
                    <input
                      type="range"
                      min={minVal}
                      max={maxVal}
                      step={stepVal}
                      value={val}
                      onChange={(e) =>
                        simCtrl.sendLiveState(sw.id, { value: Number(e.target.value) })
                      }
                    />
                    <div className="sensor-live-meta">
                      <span className={closed ? 'sensor-ma' : 'sensor-ma warn'}>
                        Contacto: {closed ? 'CERRADO' : 'ABIERTO'}
                      </span>
                    </div>
                  </div>
                );
              }
              const curClosed = Boolean(sw.liveState?.closed ?? sw.params.closed ?? false);
              return (
                <div className="slider-group sensor-live-card" key={sw.id}>
                  <div className="slider-label">
                    <span>
                      {sw.refDes} ({def?.name})
                    </span>
                  </div>
                  <button
                    type="button"
                    className="secondary-btn full-w"
                    onClick={() => simCtrl.sendLiveState(sw.id, { closed: !curClosed })}
                  >
                    {curClosed
                      ? String(def?.fixedParams?.activeLabel ?? 'CERRADO')
                      : String(def?.fixedParams?.idleLabel ?? 'ABIERTO')}
                  </button>
                </div>
              );
            })}
            {rockerSwitches.map((rk) => {
              const def = getDefinitionById(rk.definitionId);
              const variant = String(def?.fixedParams?.rockerVariant ?? '1p_onoff');
              const isTwoWay = variant === '2w_mom' || variant === 'wiper_dpdt';
              const pos = Number(rk.liveState?.pos ?? rk.params.pos ?? 0);
              const led1On = Boolean(frame?.visualStates[rk.id]?.led1On ?? false);
              const led2On = Boolean(frame?.visualStates[rk.id]?.led2On ?? false);
              return (
                <div className="slider-group sensor-live-card" key={rk.id}>
                  <div className="slider-label">
                    <span>
                      {rk.refDes} ({def?.name})
                    </span>
                  </div>
                  <div className="sensor-presets">
                    {isTwoWay ? (
                      <>
                        <button
                          type="button"
                          className={`preset-chip ${pos === -1 ? 'active' : ''}`}
                          onClick={() => simCtrl.sendLiveState(rk.id, { pos: -1 })}
                        >
                          IZQ
                        </button>
                        <button
                          type="button"
                          className={`preset-chip ${pos === 0 ? 'active' : ''}`}
                          onClick={() => simCtrl.sendLiveState(rk.id, { pos: 0 })}
                        >
                          CENTRO
                        </button>
                        <button
                          type="button"
                          className={`preset-chip ${pos === 1 ? 'active' : ''}`}
                          onClick={() => simCtrl.sendLiveState(rk.id, { pos: 1 })}
                        >
                          DER
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          className={`preset-chip ${pos === 0 ? 'active' : ''}`}
                          onClick={() => simCtrl.sendLiveState(rk.id, { pos: 0 })}
                        >
                          OFF
                        </button>
                        <button
                          type="button"
                          className={`preset-chip ${pos !== 0 ? 'active' : ''}`}
                          onClick={() => simCtrl.sendLiveState(rk.id, { pos: 1 })}
                        >
                          ON
                        </button>
                      </>
                    )}
                  </div>
                  <div className="sensor-live-meta">
                    <span className="sensor-ma">
                      LEDs: 7-8 {led1On ? 'ON' : 'OFF'} · 10-9 {led2On ? 'ON' : 'OFF'}
                    </span>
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
              const layout = getControllerLayout(ctrl.params);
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
                    <label>Fuente de mando ({layout.inputs.length} IN · {layout.outputs.length} OUT):</label>
                    <select
                      value={src}
                      onChange={(e) =>
                        simCtrl.sendLiveState(ctrl.id, { controlSource: e.target.value })
                      }
                    >
                      <option value="ai_ma">4–20 mA (1ra entrada mA)</option>
                      <option value="ai_v">0,2–4,8 V (1ra entrada V)</option>
                      <option value="in_pwm">Entrada PWM</option>
                      <option value="in_freq">Frecuencia Hz</option>
                      <option value="manual">Consigna manual</option>
                      {layout.inputs.length > 4 &&
                        layout.inputs.map((inp) => (
                          <option key={inp.id} value={inp.id}>
                            Canal: {inp.label}
                          </option>
                        ))}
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
            {plcModules.map((plc) => {
              const def = getDefinitionById(plc.definitionId);
              const layout = getPlcLayout(plc.params, def?.fixedParams);
              const vs = frame?.visualStates[plc.id];
              const powered = Boolean(vs?.powered ?? false);
              const cpuRun =
                vs?.cpuRun !== undefined
                  ? Boolean(vs.cpuRun)
                  : Boolean(plc.liveState?.cpuRun ?? plc.params.cpuRun ?? true);
              const sf = Boolean(vs?.sf ?? false);
              const bf = Boolean(vs?.bf ?? false);
              const execMode = String(vs?.execMode ?? plc.params.execMode ?? 'web_ladder');
              const scanCount = Number(vs?.scanCount ?? 0);
              return (
                <div className="slider-group sensor-live-card" key={plc.id}>
                  <div className="slider-label">
                    <span>
                      {plc.refDes} ({def?.name})
                    </span>
                    <strong
                      className={
                        powered && cpuRun && !sf && !bf ? 'sensor-ma' : 'sensor-ma warn'
                      }
                    >
                      {!powered
                        ? 'SIN 24V'
                        : sf
                          ? 'SF FALLA'
                          : bf
                            ? 'BF OFFLINE'
                            : cpuRun
                              ? `RUN #${scanCount}`
                              : 'STOP'}
                    </strong>
                  </div>
                  <div className="ctrl-telemetry-grid">
                    <span>
                      Modo:{' '}
                      {execMode === 'online_bridge'
                        ? 'Online S7'
                        : execMode === 'web_scl'
                          ? 'SCL'
                          : 'Ladder'}
                    </span>
                    <span>
                      E/S: {layout.inputs.length} IN · {layout.outputs.length} OUT
                    </span>
                  </div>
                  <div className="plc-live-card-btns">
                    <button
                      type="button"
                      className="secondary-btn"
                      onClick={() => simCtrl.sendLiveState(plc.id, { cpuRun: !cpuRun })}
                    >
                      {cpuRun ? 'STOP' : 'RUN'}
                    </button>
                    <button
                      type="button"
                      className="primary-btn"
                      onClick={() => setPlcIdeCompId(plc.id)}
                    >
                      IDE PLC / Online
                    </button>
                  </div>
                </div>
              );
            })}
            {mcuBoards.map((mcu) => {
              const def = getDefinitionById(mcu.definitionId);
              const vs = frame?.visualStates[mcu.id];
              const powered = Boolean(vs?.powered ?? false);
              const ledOn = Boolean(vs?.ledOn ?? false);
              const loopCount = Number(vs?.loopCount ?? 0);
              const compileErr = String(vs?.compileError ?? '');
              let lastSerial = '';
              if (typeof vs?.serialLogJson === 'string') {
                try {
                  const arr = JSON.parse(vs.serialLogJson) as string[];
                  if (Array.isArray(arr) && arr.length > 0) lastSerial = arr[arr.length - 1];
                } catch {
                  lastSerial = '';
                }
              }
              return (
                <div className="slider-group sensor-live-card" key={mcu.id}>
                  <div className="slider-label">
                    <span>
                      {mcu.refDes} ({def?.name})
                    </span>
                    <strong className={powered && !compileErr ? 'sensor-ma' : 'sensor-ma warn'}>
                      {compileErr ? 'ERR C++' : powered ? `ON #${loopCount}` : 'OFF'}
                    </strong>
                  </div>
                  <div className="ctrl-telemetry-grid">
                    <span>LED: {ledOn ? 'ON' : 'OFF'}</span>
                    <span>{lastSerial ? `TX: ${lastSerial.slice(0, 18)}` : 'Serie: —'}</span>
                  </div>
                  <div className="plc-live-card-btns">
                    <button
                      type="button"
                      className="secondary-btn"
                      onClick={() =>
                        simCtrl.sendLiveState(mcu.id, {
                          mcuResetNonce: Number(mcu.liveState?.mcuResetNonce ?? 0) + 1,
                        })
                      }
                    >
                      Reset
                    </button>
                    <button
                      type="button"
                      className="primary-btn"
                      onClick={() => setMcuIdeCompId(mcu.id)}
                    >
                      IDE MCU / Serie
                    </button>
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
