/**
 * IDE Integrado para Microcontroladores y Placas Dev (Arduino, ESP32/ESP8266, STM32, RP2040, AVR, PIC, 8051).
 * - Editor de código Arduino C/C++ con plantillas listas + importar/exportar .ino/.cpp
 * - Monitor Serie en vivo (Serial.print / Serial.println)
 * - Tabla de pines en vivo (modo, estado digital, voltaje, cuentas ADC, PWM/DAC)
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Cpu, Download, RotateCcw, Terminal, Upload, X } from 'lucide-react';
import type { SimController } from '../engine/useSimulationWorker';
import { useAppStore } from '../editor/store';
import { getDefinitionById } from '../library/registry';
import { getMcuBoardSpec } from '../mcu/boards';
import {
  compileMcuSketch,
  getDefaultSketchForBoard,
  MCU_SKETCH_TEMPLATES,
} from '../mcu/sketchParser';

interface Props {
  simCtrl: SimController;
}

type McuTab = 'code' | 'serial' | 'pins';

export const McuIdeDialog: React.FC<Props> = ({ simCtrl }) => {
  const compId = useAppStore((s) => s.mcuIdeCompId);
  const setCompId = useAppStore((s) => s.setMcuIdeCompId);
  const sheet = useAppStore((s) => s.getActiveSheet());
  const frame = useAppStore((s) => s.frame);
  const updateComponentParams = useAppStore((s) => s.updateComponentParams);

  const comp = sheet.components.find((c) => c.id === compId) ?? null;
  const def = comp ? getDefinitionById(comp.definitionId) : undefined;
  const spec = comp && def?.modelType === 'mcu_board' ? getMcuBoardSpec(def.id) : undefined;

  const [tab, setTab] = useState<McuTab>('code');
  const [sketch, setSketch] = useState('');
  const [checkError, setCheckError] = useState('');
  const [statusNote, setStatusNote] = useState('');
  const [usbPowered, setUsbPowered] = useState(true);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!comp || !spec) return;
    const raw = String(comp.liveState?.mcuSketch ?? comp.params.mcuSketch ?? '');
    setSketch(raw.trim() ? raw : getDefaultSketchForBoard(spec));
    const usb =
      comp.liveState?.usbPowered !== undefined
        ? Boolean(comp.liveState.usbPowered)
        : Boolean(comp.params.usbPowered ?? true);
    setUsbPowered(usb);
    setCheckError('');
    setStatusNote('');
    setTab('code');
  }, [compId]);

  const vs = comp ? frame?.visualStates[comp.id] : undefined;
  const powered = Boolean(vs?.powered ?? false);
  const ledOn = Boolean(vs?.ledOn ?? false);
  const loopCount = Number(vs?.loopCount ?? 0);
  const simTimeMs = Number(vs?.simTimeMs ?? 0);
  const liveCompileErr = String(vs?.compileError ?? '');

  const serialLines: string[] = useMemo(() => {
    if (typeof vs?.serialLogJson !== 'string') return [];
    try {
      const arr = JSON.parse(vs.serialLogJson);
      return Array.isArray(arr) ? (arr as string[]) : [];
    } catch {
      return [];
    }
  }, [vs?.serialLogJson]);

  const pinSummary: Record<
    string,
    { mode: string; out: boolean; pwm: number; dac: number; v: number; adc: number; dig: boolean }
  > = useMemo(() => {
    if (typeof vs?.pinSummaryJson !== 'string') return {};
    try {
      return JSON.parse(vs.pinSummaryJson);
    } catch {
      return {};
    }
  }, [vs?.pinSummaryJson]);

  if (!comp || !def || !spec) return null;

  const analogPin = spec.pins.find((p) => p.caps.includes('analog'))?.id ?? spec.ledPin;
  const pwmPin = spec.pins.find((p) => p.caps.includes('pwm'))?.id ?? spec.ledPin;
  const dacPin = spec.pins.find((p) => p.caps.includes('dac'))?.id;

  const handleCompileAndUpload = () => {
    const check = compileMcuSketch(sketch);
    if (check.errors.length > 0) {
      setCheckError(check.errors[0]);
      return;
    }
    setCheckError('');
    const nonce = Number(comp.liveState?.mcuResetNonce ?? 0) + 1;
    simCtrl.sendLiveState(comp.id, {
      mcuSketch: sketch,
      usbPowered,
      mcuResetNonce: nonce,
    });
    updateComponentParams(comp.id, comp.refDes, {
      mcuSketch: sketch,
      usbPowered,
    });
    setStatusNote(`Sketch compilado y cargado en ${spec.name} (${spec.chip}).`);
  };

  const handleResetMcu = () => {
    const nonce = Number(comp.liveState?.mcuResetNonce ?? 0) + 1;
    simCtrl.sendLiveState(comp.id, { mcuResetNonce: nonce });
    setStatusNote('Microcontrolador reiniciado (setup() volverá a ejecutarse).');
  };

  const handleImportIno = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setSketch(String(reader.result ?? ''));
      setStatusNote(`Archivo "${file.name}" cargado en el editor. Pulsa "Compilar y Cargar".`);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleExportIno = () => {
    const blob = new Blob([sketch], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${comp.refDes}_${spec.id}.ino`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="modal-backdrop" onMouseDown={() => setCompId(null)}>
      <div className="plc-ide-modal mcu-ide-modal" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="plc-ide-title-wrap">
            <Cpu size={16} />
            <span>
              IDE Microcontrolador — {comp.refDes} ({spec.name} · {spec.chip})
            </span>
            <div className="plc-led-strip">
              <span className={`plc-led ${powered ? 'on-green' : 'on-red'}`}>
                PWR ({spec.vLogic}V)
              </span>
              <span className={`plc-led ${powered && ledOn ? 'on-amber' : ''}`}>
                LED ({spec.ledPin})
              </span>
            </div>
          </div>
          <button className="icon-btn" onClick={() => setCompId(null)} title="Cerrar">
            <X size={16} />
          </button>
        </div>

        <div className="plc-toolbar">
          <label className="adv-toggle" style={{ margin: 0 }}>
            <input
              type="checkbox"
              checked={usbPowered}
              onChange={(e) => {
                setUsbPowered(e.target.checked);
                simCtrl.sendLiveState(comp.id, { usbPowered: e.target.checked });
              }}
            />
            Alimentación USB ({spec.vLogic} V)
          </label>
          <button type="button" className="secondary-btn" onClick={handleResetMcu}>
            <RotateCcw size={13} /> Reiniciar MCU
          </button>
          <button type="button" className="primary-btn" onClick={handleCompileAndUpload}>
            Compilar y Cargar Sketch
          </button>
          <span className="plc-scan-badge">
            {powered ? `t = ${simTimeMs} ms · loop #${loopCount}` : 'MCU Apagado'}
          </span>
        </div>

        <div className="plc-tabs">
          <button
            type="button"
            className={tab === 'code' ? 'active' : ''}
            onClick={() => setTab('code')}
          >
            Código Arduino C/C++
          </button>
          <button
            type="button"
            className={tab === 'serial' ? 'active' : ''}
            onClick={() => setTab('serial')}
          >
            <Terminal size={12} style={{ marginRight: 4, verticalAlign: 'middle' }} />
            Monitor Serie ({serialLines.length})
          </button>
          <button
            type="button"
            className={tab === 'pins' ? 'active' : ''}
            onClick={() => setTab('pins')}
          >
            Pines en Vivo ({spec.pins.length - 2} GPIO)
          </button>
        </div>

        {(checkError || liveCompileErr) && (
          <div className="plc-banner error">{checkError || liveCompileErr}</div>
        )}
        {statusNote && <div className="plc-banner info">{statusNote}</div>}

        <div className="plc-ide-body">
          {tab === 'code' && (
            <div className="scl-pane">
              <div className="ladder-actions">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".ino,.cpp,.c,.txt"
                  style={{ display: 'none' }}
                  onChange={handleImportIno}
                />
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload size={13} /> Abrir .ino
                </button>
                <button type="button" className="secondary-btn" onClick={handleExportIno}>
                  <Download size={13} /> Exportar .ino
                </button>
                <span className="si-hint" style={{ marginLeft: 4 }}>Plantillas:</span>
                {MCU_SKETCH_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    className="preset-chip"
                    onClick={() => {
                      setSketch(tpl.build(spec.ledPin, analogPin, pwmPin, dacPin));
                      setStatusNote(`Plantilla "${tpl.name}" cargada. Pulsa "Compilar y Cargar".`);
                    }}
                  >
                    {tpl.name}
                  </button>
                ))}
              </div>
              <textarea
                className="scl-editor"
                value={sketch}
                onChange={(e) => setSketch(e.target.value)}
                spellCheck={false}
              />
              <div className="si-hint">
                Pines válidos en <strong>{spec.name}</strong>:{' '}
                <code>
                  {spec.pins
                    .slice(2, 12)
                    .map((p) => p.id)
                    .join(', ')}
                  {spec.pins.length > 12 ? ', ...' : ''}
                </code>{' '}
                y <code>LED_BUILTIN</code> ({spec.ledPin}). Funciones:{' '}
                <code>pinMode, digitalWrite, digitalRead, analogRead, analogWrite, dacWrite, delay, millis, map, Serial.println</code>.
              </div>
            </div>
          )}

          {tab === 'serial' && (
            <div className="mcu-serial-pane">
              <div className="mcu-serial-console">
                {serialLines.length === 0 ? (
                  <div className="si-hint">
                    Sin salida serie todavía. Usa <code>Serial.println("...");</code> en el sketch y ejecuta la simulación.
                  </div>
                ) : (
                  serialLines.map((ln, idx) => (
                    <div key={idx} className="mcu-serial-line">
                      <span className="mcu-serial-idx">{idx + 1}</span>
                      <span>{ln}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {tab === 'pins' && (
            <table className="results-table watch-table">
              <thead>
                <tr>
                  <th>Pin</th>
                  <th>Capacidades</th>
                  <th>Modo activo</th>
                  <th>Voltaje</th>
                  <th>ADC / PWM / Estado</th>
                </tr>
              </thead>
              <tbody>
                {spec.pins.slice(2).map((p) => {
                  const info = pinSummary[p.id];
                  const stateTxt = !info
                    ? '—'
                    : info.mode === 'OUTPUT'
                      ? info.out
                        ? 'HIGH (1)'
                        : 'LOW (0)'
                      : info.mode === 'PWM'
                        ? `PWM ${info.pwm}/255 (${Math.round((info.pwm / 255) * 100)}%)`
                        : info.mode === 'DAC'
                          ? `DAC ${info.dac}/255`
                          : p.caps.includes('analog')
                            ? `ADC=${info.adc} (${info.dig ? 'HIGH' : 'LOW'})`
                            : info.dig
                              ? 'HIGH (1)'
                              : 'LOW (0)';
                  return (
                    <tr key={p.id}>
                      <td className="mono">{p.name}</td>
                      <td className="mono muted">{p.caps.join(', ')}</td>
                      <td className="mono">{info?.mode ?? 'INPUT'}</td>
                      <td className="mono">{info ? `${info.v.toFixed(2)} V` : '0.00 V'}</td>
                      <td className="mono">{stateTxt}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        <div className="modal-footer">
          <button type="button" className="secondary-btn" onClick={() => setCompId(null)}>
            Cerrar
          </button>
          <button type="button" className="primary-btn" onClick={handleCompileAndUpload}>
            Guardar y Ejecutar
          </button>
        </div>
      </div>
    </div>
  );
};
