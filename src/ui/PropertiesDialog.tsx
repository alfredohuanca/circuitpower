/**
 * Diálogo de Propiedades del Componente (abierto con doble clic o menú contextual).
 * - Soporta entrada con prefijos SI (p, n, µ, m, k, M, G).
 * - Altura limitada con scroll interno (cabecera y botones Aceptar/Cancelar siempre visibles).
 * - Para controladores industriales, incluye pestaña de Entradas / Salidas (I/O) dinámicas.
 */

import React, { useEffect, useState } from 'react';
import { BookOpen, Cpu, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import {
  cloneDefaultControllerChannels,
  defaultLabelForKind,
  INPUT_KIND_LABELS,
  OUTPUT_KIND_LABELS,
  parseControllerChannels,
  serializeControllerChannels,
  type ControllerInputKind,
  type ControllerIOChannel,
  type ControllerOutputKind,
} from '../core/controllerLayout';
import { formatSI, parseSI } from '../core/si';
import { useAppStore } from '../editor/store';
import { getDefinitionById } from '../library/registry';
import {
  getDefaultPlcChannels,
  nextDefaultPlcAddress,
  normalizePlcAddress,
  parsePlcChannels,
  PLC_INPUT_KIND_LABELS,
  PLC_OUTPUT_KIND_LABELS,
  serializePlcChannels,
} from '../plc/layout';
import type { PlcInputKind, PlcIOChannel, PlcOutputKind } from '../plc/types';

export const PropertiesDialog: React.FC = () => {
  const compId = useAppStore((s) => s.propertiesCompId);
  const setCompId = useAppStore((s) => s.setPropertiesCompId);
  const setPlcIdeCompId = useAppStore((s) => s.setPlcIdeCompId);
  const setMcuIdeCompId = useAppStore((s) => s.setMcuIdeCompId);
  const sheet = useAppStore((s) => s.getActiveSheet());
  const updateParams = useAppStore((s) => s.updateComponentParams);
  const setDatasheetDefId = useAppStore((s) => s.setDatasheetDefId);

  const comp = sheet.components.find((c) => c.id === compId) ?? null;
  const def = comp ? getDefinitionById(comp.definitionId) : undefined;
  const isController = def?.modelType === 'industrial_controller';
  const isPlc = def?.modelType === 'plc_modular';
  const isMcu = def?.modelType === 'mcu_board';

  const [refDes, setRefDes] = useState('');
  const [draftValues, setDraftValues] = useState<Record<string, string | boolean>>({});
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [activeTab, setActiveTab] = useState<'params' | 'io'>('params');
  const [ioChannels, setIoChannels] = useState<ControllerIOChannel[]>([]);
  const [newInKind, setNewInKind] = useState<ControllerInputKind>('ai_ma');
  const [newOutKind, setNewOutKind] = useState<ControllerOutputKind>('pwm_prop');
  const [plcChannels, setPlcChannels] = useState<PlcIOChannel[]>([]);
  const [newPlcInKind, setNewPlcInKind] = useState<PlcInputKind>('di_24v');
  const [newPlcOutKind, setNewPlcOutKind] = useState<PlcOutputKind>('do_24v');

  useEffect(() => {
    if (!comp || !def) return;
    setRefDes(comp.refDes);
    setActiveTab('params');
    const vals: Record<string, string | boolean> = {};
    for (const p of def.params) {
      const raw = comp.params[p.key] ?? p.defaultValue;
      if (p.type === 'boolean') vals[p.key] = Boolean(raw);
      else if (p.type === 'number') vals[p.key] = formatSI(Number(raw), '', 4).replace(/\s+/g, '');
      else vals[p.key] = String(raw);
    }
    setDraftValues(vals);
    if (def.modelType === 'industrial_controller') {
      setIoChannels(parseControllerChannels(comp.params));
      setPlcChannels([]);
    } else if (def.modelType === 'plc_modular') {
      setPlcChannels(parsePlcChannels(comp.params, def.fixedParams));
      setIoChannels([]);
    } else {
      setIoChannels([]);
      setPlcChannels([]);
    }
  }, [compId]);

  if (!comp || !def) return null;

  const inputs = ioChannels.filter((c) => c.side === 'in');
  const outputs = ioChannels.filter((c) => c.side === 'out');
  const plcInputs = plcChannels.filter((c) => c.side === 'in');
  const plcOutputs = plcChannels.filter((c) => c.side === 'out');
  const plcProfile = String(def.fixedParams?.plcProfile ?? 's7_400');

  const handleAddPlcInput = () => {
    if (plcInputs.length >= 16) return;
    const defAddr = nextDefaultPlcAddress(newPlcInKind, plcChannels, plcProfile);
    setPlcChannels((prev) => [
      ...prev,
      {
        id: `in_${newPlcInKind}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
        side: 'in',
        kind: newPlcInKind,
        address: defAddr.address,
        label: defAddr.label,
      },
    ]);
  };

  const handleAddPlcOutput = () => {
    if (plcOutputs.length >= 16) return;
    const defAddr = nextDefaultPlcAddress(newPlcOutKind, plcChannels, plcProfile);
    setPlcChannels((prev) => [
      ...prev,
      {
        id: `out_${newPlcOutKind}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
        side: 'out',
        kind: newPlcOutKind,
        address: defAddr.address,
        label: defAddr.label,
      },
    ]);
  };

  const handleAddInput = () => {
    if (inputs.length >= 12) return;
    const ch: ControllerIOChannel = {
      id: `in_${newInKind}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      side: 'in',
      kind: newInKind,
      label: defaultLabelForKind(newInKind, ioChannels),
    };
    setIoChannels((prev) => [...prev, ch]);
  };

  const handleAddOutput = () => {
    if (outputs.length >= 12) return;
    const ch: ControllerIOChannel = {
      id: `out_${newOutKind}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      side: 'out',
      kind: newOutKind,
      label: defaultLabelForKind(newOutKind, ioChannels),
      sourceId: 'global',
    };
    setIoChannels((prev) => [...prev, ch]);
  };

  const handleUpdateChannel = (id: string, patch: Partial<ControllerIOChannel>) => {
    setIoChannels((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  };

  const handleRemoveChannel = (id: string) => {
    setIoChannels((prev) =>
      prev
        .filter((c) => c.id !== id)
        .map((c) => (c.sourceId === id ? { ...c, sourceId: 'global' } : c))
    );
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed: Record<string, number | string | boolean> = {};
    for (const p of def.params) {
      const v = draftValues[p.key];
      if (p.type === 'boolean') {
        parsed[p.key] = Boolean(v);
      } else if (p.type === 'number') {
        const num = parseSI(String(v));
        parsed[p.key] = Number.isFinite(num) ? num : Number(p.defaultValue);
      } else {
        parsed[p.key] = String(v ?? p.defaultValue);
      }
    }
    if (isController && ioChannels.length > 0) {
      parsed.ioConfig = serializeControllerChannels(ioChannels);
    }
    if (isPlc && plcChannels.length > 0) {
      parsed.plcIoConfig = serializePlcChannels(plcChannels);
    }
    updateParams(comp.id, refDes, parsed);
    setCompId(null);
  };

  return (
    <div className="modal-backdrop" onMouseDown={() => setCompId(null)}>
      <form
        className={`props-modal ${isController || isPlc ? 'wide' : ''}`}
        onMouseDown={(e) => e.stopPropagation()}
        onSubmit={handleSave}
      >
        <div className="modal-header">
          <span>
            Editar Componente — {def.name} ({comp.refDes})
          </span>
          <button type="button" className="icon-btn" onClick={() => setCompId(null)} title="Cerrar">
            <X size={16} />
          </button>
        </div>

        {(isController || isPlc) && (
          <div className="props-tabs">
            <button
              type="button"
              className={activeTab === 'params' ? 'active' : ''}
              onClick={() => setActiveTab('params')}
            >
              Parámetros
            </button>
            <button
              type="button"
              className={activeTab === 'io' ? 'active' : ''}
              onClick={() => setActiveTab('io')}
            >
              {isPlc
                ? `Tarjetas / Pines E/S (${plcInputs.length} IN · ${plcOutputs.length} OUT)`
                : `Entradas / Salidas (${inputs.length} IN · ${outputs.length} OUT)`}
            </button>
          </div>
        )}

        <div className="props-body">
          {((!isController && !isPlc) || activeTab === 'params') && (
            <>
              <div className="prop-row">
                <label>Referencia (RefDes):</label>
                <input value={refDes} onChange={(e) => setRefDes(e.target.value)} />
              </div>
              <div className="prop-row">
                <label>Modelo / Dispositivo:</label>
                <input value={`${def.name} (${def.manufacturer})`} disabled />
              </div>

              {def.params
                .filter((p) => showAdvanced || !p.advanced)
                .map((p) => (
                  <div className="prop-row" key={p.key}>
                    <label>
                      {p.label} {p.unit ? `(${p.unit})` : ''}:
                    </label>
                    {p.type === 'boolean' ? (
                      <input
                        type="checkbox"
                        checked={Boolean(draftValues[p.key])}
                        onChange={(e) =>
                          setDraftValues((prev) => ({ ...prev, [p.key]: e.target.checked }))
                        }
                      />
                    ) : p.type === 'select' ? (
                      <select
                        value={String(draftValues[p.key] ?? p.defaultValue)}
                        onChange={(e) =>
                          setDraftValues((prev) => ({ ...prev, [p.key]: e.target.value }))
                        }
                      >
                        {p.options?.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        value={String(draftValues[p.key] ?? '')}
                        onChange={(e) =>
                          setDraftValues((prev) => ({ ...prev, [p.key]: e.target.value }))
                        }
                        placeholder="Ej. 10k, 4.7u, 100n"
                      />
                    )}
                  </div>
                ))}

              {def.params.some((p) => p.advanced) && (
                <label className="adv-toggle">
                  <input
                    type="checkbox"
                    checked={showAdvanced}
                    onChange={(e) => setShowAdvanced(e.target.checked)}
                  />
                  Mostrar parámetros avanzados
                </label>
              )}
              <div className="si-hint">
                Prefijos SI aceptados: p (10⁻¹²), n (10⁻⁹), u/µ (10⁻⁶), m (10⁻³), k (10³), M (10⁶), G (10⁹).
              </div>
            </>
          )}

          {isController && activeTab === 'io' && (
            <div className="io-editor">
              <div className="io-section">
                <div className="io-section-header">
                  <strong>Entradas — lado izquierdo ({inputs.length}/12)</strong>
                  <div className="io-add-row">
                    <select
                      value={newInKind}
                      onChange={(e) => setNewInKind(e.target.value as ControllerInputKind)}
                    >
                      {(Object.keys(INPUT_KIND_LABELS) as ControllerInputKind[]).map((k) => (
                        <option key={k} value={k}>
                          {INPUT_KIND_LABELS[k]}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="secondary-btn"
                      onClick={handleAddInput}
                      disabled={inputs.length >= 12}
                    >
                      <Plus size={13} /> Agregar
                    </button>
                  </div>
                </div>

                <div className="io-list">
                  {inputs.map((ch) => (
                    <div className="io-channel-row" key={ch.id}>
                      <input
                        className="io-label-input"
                        value={ch.label}
                        maxLength={12}
                        onChange={(e) => handleUpdateChannel(ch.id, { label: e.target.value })}
                        title="Nombre del pin en el símbolo"
                      />
                      <select
                        value={ch.kind}
                        onChange={(e) =>
                          handleUpdateChannel(ch.id, {
                            kind: e.target.value as ControllerInputKind,
                          })
                        }
                      >
                        {(Object.keys(INPUT_KIND_LABELS) as ControllerInputKind[]).map((k) => (
                          <option key={k} value={k}>
                            {INPUT_KIND_LABELS[k]}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        className="io-del-btn"
                        onClick={() => handleRemoveChannel(ch.id)}
                        title="Eliminar entrada"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ))}
                  {inputs.length === 0 && (
                    <div className="si-hint">Sin entradas configuradas. Usa "Agregar" para crear una.</div>
                  )}
                </div>
              </div>

              <div className="io-section">
                <div className="io-section-header">
                  <strong>Salidas — lado derecho ({outputs.length}/12)</strong>
                  <div className="io-add-row">
                    <select
                      value={newOutKind}
                      onChange={(e) => setNewOutKind(e.target.value as ControllerOutputKind)}
                    >
                      {(Object.keys(OUTPUT_KIND_LABELS) as ControllerOutputKind[]).map((k) => (
                        <option key={k} value={k}>
                          {OUTPUT_KIND_LABELS[k]}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="secondary-btn"
                      onClick={handleAddOutput}
                      disabled={outputs.length >= 12}
                    >
                      <Plus size={13} /> Agregar
                    </button>
                  </div>
                </div>

                <div className="io-list">
                  {outputs.map((ch) => (
                    <div className="io-channel-row out-row" key={ch.id}>
                      <input
                        className="io-label-input"
                        value={ch.label}
                        maxLength={12}
                        onChange={(e) => handleUpdateChannel(ch.id, { label: e.target.value })}
                        title="Nombre del pin en el símbolo"
                      />
                      <select
                        value={ch.kind}
                        onChange={(e) =>
                          handleUpdateChannel(ch.id, {
                            kind: e.target.value as ControllerOutputKind,
                          })
                        }
                      >
                        {(Object.keys(OUTPUT_KIND_LABELS) as ControllerOutputKind[]).map((k) => (
                          <option key={k} value={k}>
                            {OUTPUT_KIND_LABELS[k]}
                          </option>
                        ))}
                      </select>
                      {ch.kind !== 'vref' ? (
                        <select
                          value={ch.sourceId ?? 'global'}
                          onChange={(e) => handleUpdateChannel(ch.id, { sourceId: e.target.value })}
                          title="Entrada que comanda esta salida"
                        >
                          <option value="global">Mando: Global</option>
                          {inputs.map((inp) => (
                            <option key={inp.id} value={inp.id}>
                              ← {inp.label}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="io-fixed-tag">Regulada VREF</span>
                      )}
                      <button
                        type="button"
                        className="io-del-btn"
                        onClick={() => handleRemoveChannel(ch.id)}
                        title="Eliminar salida"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ))}
                  {outputs.length === 0 && (
                    <div className="si-hint">Sin salidas configuradas. Usa "Agregar" para crear una.</div>
                  )}
                </div>
              </div>

              <div className="io-footer-actions">
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={() => setIoChannels(cloneDefaultControllerChannels())}
                >
                  <RotateCcw size={13} /> Restaurar I/O por defecto
                </button>
                <span className="si-hint">
                  El tamaño y los pines del controlador se ajustan automáticamente al aceptar.
                </span>
              </div>
            </div>
          )}

          {isPlc && activeTab === 'io' && (
            <div className="io-editor">
              <div className="io-section">
                <div className="io-section-header">
                  <strong>Entradas PLC — lado izquierdo ({plcInputs.length}/16)</strong>
                  <div className="io-add-row">
                    <select
                      value={newPlcInKind}
                      onChange={(e) => setNewPlcInKind(e.target.value as PlcInputKind)}
                    >
                      {(Object.keys(PLC_INPUT_KIND_LABELS) as PlcInputKind[]).map((k) => (
                        <option key={k} value={k}>
                          {PLC_INPUT_KIND_LABELS[k]}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="secondary-btn"
                      onClick={handleAddPlcInput}
                      disabled={plcInputs.length >= 16}
                    >
                      <Plus size={13} /> Agregar
                    </button>
                  </div>
                </div>
                <div className="io-list">
                  {plcInputs.map((ch) => (
                    <div className="io-channel-row out-row" key={ch.id}>
                      <input
                        className="io-label-input"
                        value={ch.address}
                        maxLength={10}
                        onChange={(e) =>
                          setPlcChannels((prev) =>
                            prev.map((x) =>
                              x.id === ch.id
                                ? { ...x, address: normalizePlcAddress(e.target.value) }
                                : x
                            )
                          )
                        }
                        title="Dirección S7 (ej. I0.0, IW256)"
                      />
                      <select
                        value={ch.kind}
                        onChange={(e) =>
                          setPlcChannels((prev) =>
                            prev.map((x) =>
                              x.id === ch.id ? { ...x, kind: e.target.value as PlcInputKind } : x
                            )
                          )
                        }
                      >
                        {(Object.keys(PLC_INPUT_KIND_LABELS) as PlcInputKind[]).map((k) => (
                          <option key={k} value={k}>
                            {PLC_INPUT_KIND_LABELS[k]}
                          </option>
                        ))}
                      </select>
                      <input
                        value={ch.symbol ?? ''}
                        placeholder="Símbolo (ej. Marcha)"
                        onChange={(e) =>
                          setPlcChannels((prev) =>
                            prev.map((x) => (x.id === ch.id ? { ...x, symbol: e.target.value } : x))
                          )
                        }
                      />
                      <button
                        type="button"
                        className="io-del-btn"
                        onClick={() =>
                          setPlcChannels((prev) => prev.filter((x) => x.id !== ch.id))
                        }
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="io-section">
                <div className="io-section-header">
                  <strong>Salidas PLC — lado derecho ({plcOutputs.length}/16)</strong>
                  <div className="io-add-row">
                    <select
                      value={newPlcOutKind}
                      onChange={(e) => setNewPlcOutKind(e.target.value as PlcOutputKind)}
                    >
                      {(Object.keys(PLC_OUTPUT_KIND_LABELS) as PlcOutputKind[]).map((k) => (
                        <option key={k} value={k}>
                          {PLC_OUTPUT_KIND_LABELS[k]}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="secondary-btn"
                      onClick={handleAddPlcOutput}
                      disabled={plcOutputs.length >= 16}
                    >
                      <Plus size={13} /> Agregar
                    </button>
                  </div>
                </div>
                <div className="io-list">
                  {plcOutputs.map((ch) => (
                    <div className="io-channel-row out-row" key={ch.id}>
                      <input
                        className="io-label-input"
                        value={ch.address}
                        maxLength={10}
                        onChange={(e) =>
                          setPlcChannels((prev) =>
                            prev.map((x) =>
                              x.id === ch.id
                                ? { ...x, address: normalizePlcAddress(e.target.value) }
                                : x
                            )
                          )
                        }
                        title="Dirección S7 (ej. Q0.0, QW256)"
                      />
                      <select
                        value={ch.kind}
                        onChange={(e) =>
                          setPlcChannels((prev) =>
                            prev.map((x) =>
                              x.id === ch.id ? { ...x, kind: e.target.value as PlcOutputKind } : x
                            )
                          )
                        }
                      >
                        {(Object.keys(PLC_OUTPUT_KIND_LABELS) as PlcOutputKind[]).map((k) => (
                          <option key={k} value={k}>
                            {PLC_OUTPUT_KIND_LABELS[k]}
                          </option>
                        ))}
                      </select>
                      <input
                        value={ch.symbol ?? ''}
                        placeholder="Símbolo (ej. Motor)"
                        onChange={(e) =>
                          setPlcChannels((prev) =>
                            prev.map((x) => (x.id === ch.id ? { ...x, symbol: e.target.value } : x))
                          )
                        }
                      />
                      <button
                        type="button"
                        className="io-del-btn"
                        onClick={() =>
                          setPlcChannels((prev) => prev.filter((x) => x.id !== ch.id))
                        }
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="io-footer-actions">
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={() => setPlcChannels(getDefaultPlcChannels(plcProfile))}
                >
                  <RotateCcw size={13} /> Restaurar tarjetas del perfil
                </button>
                <span className="si-hint">
                  Los pines y el tamaño del PLC se actualizan al guardar.
                </span>
              </div>
            </div>
          )}
        </div>

        <div className="modal-footer">
          <button
            type="button"
            className="secondary-btn"
            style={{ marginRight: 'auto' }}
            onClick={() => setDatasheetDefId(def.id)}
          >
            <BookOpen size={13} /> Hoja de datos / Manual
          </button>
          {isPlc && (
            <button
              type="button"
              className="secondary-btn"
              onClick={() => {
                const targetId = comp.id;
                setCompId(null);
                setPlcIdeCompId(targetId);
              }}
            >
              <Cpu size={13} /> Programar PLC / Online
            </button>
          )}
          {isMcu && (
            <button
              type="button"
              className="secondary-btn"
              onClick={() => {
                const targetId = comp.id;
                setCompId(null);
                setMcuIdeCompId(targetId);
              }}
            >
              <Cpu size={13} /> Programar MCU (IDE / Serie)
            </button>
          )}
          <button type="button" className="secondary-btn" onClick={() => setCompId(null)}>
            Cancelar
          </button>
          <button type="submit" className="primary-btn">
            Aceptar
          </button>
        </div>
      </form>
    </div>
  );
};
