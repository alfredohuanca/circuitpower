/**
 * IDE Integrado para PLCs Modulares (Perfiles S7-400/300/1200/1500/ET200):
 * - Editor visual Ladder (KOP/LAD) con energización Online
 * - Editor SCL (IEC 61131-3) + importador .scl / transpilador AWL (S7-300/400) + exportador .scl
 * - Tabla de símbolos (.csv/.sdf) y Watch Table en vivo con forzado
 * - Conexión Online en tiempo real con STEP 7 / PLCSIM / TIA Portal mediante puente local
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Cpu,
  Download,
  Link2,
  Play,
  Plus,
  Square,
  Trash2,
  Upload,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import type { SimController } from '../engine/useSimulationWorker';
import { useAppStore } from '../editor/store';
import { getDefinitionById } from '../library/registry';
import { plcBridgeManager, type PlcBridgeSessionInfo } from '../plc/bridgeClient';
import {
  exportSclForSiemens,
  importSclSource,
  importTagTableCsv,
  transpileAwlToScl,
} from '../plc/importers';
import {
  cloneDefaultLadderNetworks,
  ladderToScl,
  parseLadderNetworks,
  serializeLadderNetworks,
} from '../plc/ladder';
import { normalizePlcAddress, parsePlcChannels } from '../plc/layout';
import { compileScl, DEFAULT_SCL_PROGRAM } from '../plc/sclParser';
import type {
  LadderBlock,
  LadderContact,
  LadderNetwork,
  PlcBridgeDriver,
  PlcExecutionMode,
  PlcLadderLiveState,
  PlcTag,
} from '../plc/types';

interface Props {
  simCtrl: SimController;
}

type IdeTab = 'ladder' | 'scl' | 'watch' | 'online';

const EMPTY_LADDER_LIVE: PlcLadderLiveState = {
  energizedContacts: {},
  energizedCoils: {},
  energizedBlocks: {},
};

const EMPTY_MEM_SNAPSHOT = {
  I: {} as Record<string, boolean>,
  Q: {} as Record<string, boolean>,
  M: {} as Record<string, boolean>,
  IW: {} as Record<string, number>,
  QW: {} as Record<string, number>,
  MW: {} as Record<string, number>,
  MD: {} as Record<string, number>,
  timers: {} as Record<string, { etMs: number; q: boolean; running: boolean }>,
  counters: {} as Record<string, { cv: number; q: boolean }>,
};

export const PlcIdeDialog: React.FC<Props> = ({ simCtrl }) => {
  const compId = useAppStore((s) => s.plcIdeCompId);
  const setCompId = useAppStore((s) => s.setPlcIdeCompId);
  const setPropertiesCompId = useAppStore((s) => s.setPropertiesCompId);
  const sheet = useAppStore((s) => s.getActiveSheet());
  const frame = useAppStore((s) => s.frame);
  const updateComponentParams = useAppStore((s) => s.updateComponentParams);

  const comp = sheet.components.find((c) => c.id === compId) ?? null;
  const def = comp ? getDefinitionById(comp.definitionId) : undefined;
  const isPlc = def?.modelType === 'plc_modular';

  const [tab, setTab] = useState<IdeTab>('ladder');
  const [execMode, setExecMode] = useState<PlcExecutionMode>('web_ladder');
  const [cpuRun, setCpuRun] = useState(true);
  const [networks, setNetworks] = useState<LadderNetwork[]>([]);
  const [sclCode, setSclCode] = useState(DEFAULT_SCL_PROGRAM);
  const [sclCheckError, setSclCheckError] = useState('');
  const [importNote, setImportNote] = useState('');
  const [showAwlBox, setShowAwlBox] = useState(false);
  const [awlDraft, setAwlDraft] = useState(
    'NETWORK 1\n  A I0.0\n  AN I0.1\n  = Q0.0\nNETWORK 2\n  A Q0.0\n  L S5T#2s\n  SD T1\n  A T1\n  = Q0.1'
  );
  const [tags, setTags] = useState<PlcTag[]>([]);
  const [forcedBool, setForcedBool] = useState<Record<string, boolean>>({});
  const [forcedNum, setForcedNum] = useState<Record<string, number>>({});
  const [newWatchAddr, setNewWatchAddr] = useState('M0.0');
  const [customWatchAddrs, setCustomWatchAddrs] = useState<string[]>(['M0.0', 'MD0']);

  // Puente Online
  const [bridgeUrl, setBridgeUrl] = useState('ws://127.0.0.1:8765');
  const [bridgeDriver, setBridgeDriver] = useState<PlcBridgeDriver>('mock_s7');
  const [bridgeHost, setBridgeHost] = useState('127.0.0.1');
  const [bridgePort, setBridgePort] = useState(102);
  const [bridgeRack, setBridgeRack] = useState(0);
  const [bridgeSlot, setBridgeSlot] = useState(2);
  const [bridgeInfo, setBridgeInfo] = useState<PlcBridgeSessionInfo | null>(null);

  const sclFileInputRef = useRef<HTMLInputElement | null>(null);
  const tagFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!comp || !def || !isPlc) return;
    const p = comp.params;
    const mode = String(comp.liveState?.execMode ?? p.execMode ?? 'web_ladder') as PlcExecutionMode;
    setExecMode(mode);
    setCpuRun(comp.liveState?.cpuRun !== undefined ? Boolean(comp.liveState.cpuRun) : Boolean(p.cpuRun ?? true));
    setNetworks(parseLadderNetworks(String(comp.liveState?.plcLadder ?? p.plcLadder ?? '')));
    setSclCode(String(comp.liveState?.plcScl ?? p.plcScl ?? '') || DEFAULT_SCL_PROGRAM);
    try {
      const parsedTags = p.plcTags ? JSON.parse(String(p.plcTags)) : [];
      setTags(Array.isArray(parsedTags) ? parsedTags : []);
    } catch {
      setTags([]);
    }
    setBridgeUrl(String(p.bridgeUrl ?? 'ws://127.0.0.1:8765'));
    setBridgeDriver(String(p.bridgeDriver ?? 'mock_s7') as PlcBridgeDriver);
    setBridgeHost(String(p.bridgeHost ?? '127.0.0.1'));
    setBridgePort(Number(p.bridgePort ?? 102));
    setBridgeRack(Number(p.bridgeRack ?? 0));
    setBridgeSlot(Number(p.bridgeSlot ?? 2));
    setSclCheckError('');
    setImportNote('');
    setTab(mode === 'online_bridge' ? 'online' : mode === 'web_scl' ? 'scl' : 'ladder');
  }, [compId]);

  useEffect(() => {
    if (!compId) return;
    const sync = () => setBridgeInfo(plcBridgeManager.getInfo(compId));
    sync();
    return plcBridgeManager.subscribe(sync);
  }, [compId]);

  const channels = useMemo(
    () => (comp && def ? parsePlcChannels(comp.params, def.fixedParams) : []),
    [comp, def]
  );

  const vs = comp ? frame?.visualStates[comp.id] : undefined;
  const powered = Boolean(vs?.powered ?? false);
  const liveRun = Boolean(vs?.cpuRun ?? cpuRun);
  const liveSf = Boolean(vs?.sf ?? false);
  const liveBf = Boolean(vs?.bf ?? false);
  const liveCompileErr = String(vs?.compileError ?? '');
  const scanCount = Number(vs?.scanCount ?? 0);

  const memSnap = useMemo(() => {
    if (typeof vs?.memSnapshotJson === 'string') {
      try {
        return { ...EMPTY_MEM_SNAPSHOT, ...JSON.parse(vs.memSnapshotJson) };
      } catch {
        return EMPTY_MEM_SNAPSHOT;
      }
    }
    return EMPTY_MEM_SNAPSHOT;
  }, [vs?.memSnapshotJson]);

  const ladderLive: PlcLadderLiveState = useMemo(() => {
    if (typeof vs?.ladderLiveJson === 'string') {
      try {
        return { ...EMPTY_LADDER_LIVE, ...JSON.parse(vs.ladderLiveJson) };
      } catch {
        return EMPTY_LADDER_LIVE;
      }
    }
    return EMPTY_LADDER_LIVE;
  }, [vs?.ladderLiveJson]);

  if (!comp || !def || !isPlc) return null;

  const pushLiveProgram = (
    nextMode = execMode,
    nextRun = cpuRun,
    nextNets = networks,
    nextScl = sclCode,
    nextTags = tags
  ) => {
    simCtrl.sendLiveState(comp.id, {
      execMode: nextMode,
      cpuRun: nextRun,
      plcLadder: serializeLadderNetworks(nextNets),
      plcScl: nextScl,
      plcTags: JSON.stringify(nextTags),
    });
  };

  const handleCompileAndDownload = () => {
    if (execMode === 'web_scl') {
      const check = compileScl(sclCode);
      if (check.errors.length > 0) {
        setSclCheckError(check.errors[0]);
        return;
      }
      setSclCheckError('');
    }
    pushLiveProgram();
    updateComponentParams(comp.id, comp.refDes, {
      execMode,
      cpuRun,
      plcLadder: serializeLadderNetworks(networks),
      plcScl: sclCode,
      plcTags: JSON.stringify(tags),
      bridgeUrl,
      bridgeDriver,
      bridgeHost,
      bridgePort,
      bridgeRack,
      bridgeSlot,
    });
    setImportNote('Programa y configuración cargados en la CPU del esquema.');
  };

  const handleModeSwitch = (nextMode: PlcExecutionMode) => {
    setExecMode(nextMode);
    pushLiveProgram(nextMode, cpuRun);
    if (nextMode === 'web_scl') setTab('scl');
    else if (nextMode === 'web_ladder') setTab('ladder');
    else setTab('online');
  };

  const handleToggleRun = () => {
    const nextRun = !cpuRun;
    setCpuRun(nextRun);
    pushLiveProgram(execMode, nextRun);
  };

  // Acciones Ladder
  const addNetwork = () => {
    const next: LadderNetwork = {
      id: `net_${Date.now().toString(36)}`,
      title: `Segmento ${networks.length + 1}`,
      branches: [[{ id: `c_${Date.now().toString(36)}`, kind: 'NO', address: 'I0.0' }]],
      block: { kind: 'NONE' },
      coil: { kind: 'COIL', address: 'Q0.0' },
    };
    setNetworks((prev) => [...prev, next]);
  };

  const updateNetwork = (netId: string, updater: (n: LadderNetwork) => LadderNetwork) => {
    setNetworks((prev) => prev.map((n) => (n.id === netId ? updater(n) : n)));
  };

  const removeNetwork = (netId: string) => {
    setNetworks((prev) => prev.filter((n) => n.id !== netId));
  };

  const addBranch = (netId: string) => {
    updateNetwork(netId, (n) => ({
      ...n,
      branches: [
        ...n.branches,
        [{ id: `c_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`, kind: 'NO', address: 'I0.0' }],
      ],
    }));
  };

  const addContact = (netId: string, branchIdx: number) => {
    updateNetwork(netId, (n) => ({
      ...n,
      branches: n.branches.map((b, idx) =>
        idx === branchIdx
          ? [
              ...b,
              {
                id: `c_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
                kind: 'NO',
                address: 'I0.0',
              },
            ]
          : b
      ),
    }));
  };

  const updateContact = (
    netId: string,
    branchIdx: number,
    contactIdx: number,
    patch: Partial<LadderContact>
  ) => {
    updateNetwork(netId, (n) => ({
      ...n,
      branches: n.branches.map((b, bi) =>
        bi === branchIdx
          ? b.map((c, ci) => (ci === contactIdx ? { ...c, ...patch } : c))
          : b
      ),
    }));
  };

  const removeContact = (netId: string, branchIdx: number, contactIdx: number) => {
    updateNetwork(netId, (n) => {
      const nextBranches = n.branches
        .map((b, bi) => (bi === branchIdx ? b.filter((_, ci) => ci !== contactIdx) : b))
        .filter((b) => b.length > 0);
      return { ...n, branches: nextBranches };
    });
  };

  // Importación / exportación SCL y AWL
  const handleSclFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result ?? '');
      const isAwl =
        /\.(awl|stl)$/i.test(file.name) ||
        (/^\s*NETWORK\b/im.test(text) && /\n\s*(A|AN|O|U)\s+/i.test(text));
      if (isAwl) {
        const res = transpileAwlToScl(text);
        setSclCode(res.scl);
        setExecMode('web_scl');
        setTab('scl');
        setImportNote(
          `AWL transpilado a SCL (${res.warnings.length} avisos). Pulsa "Compilar y Cargar".`
        );
      } else {
        const res = importSclSource(text);
        setSclCode(res.code);
        setExecMode('web_scl');
        setTab('scl');
        setImportNote(res.warnings[0] ?? `Fuente "${file.name}" importada en SCL.`);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleTagFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const imported = importTagTableCsv(String(reader.result ?? ''));
      if (imported.length > 0) {
        setTags(imported);
        setImportNote(`Importadas ${imported.length} variables desde "${file.name}".`);
      } else {
        setImportNote('No se detectaron variables válidas (formato esperado: Nombre;Dirección;Tipo).');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleExportScl = () => {
    const body = execMode === 'web_ladder' ? ladderToScl(networks) : sclCode;
    const content = exportSclForSiemens(comp.refDes, body, tags);
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${comp.refDes}_OB1.scl`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const syncForcedToWorker = (nextBool: Record<string, boolean>, nextNum: Record<string, number>) => {
    setForcedBool(nextBool);
    setForcedNum(nextNum);
    simCtrl.sendLiveState(comp.id, {
      forcedBoolJson: JSON.stringify(nextBool),
      forcedNumJson: JSON.stringify(nextNum),
    });
  };

  const handleConnectBridge = () => {
    if (execMode !== 'online_bridge') {
      setExecMode('online_bridge');
      pushLiveProgram('online_bridge', cpuRun);
    }
    const addrs = channels.map((c) => normalizePlcAddress(c.address));
    plcBridgeManager.connect(
      comp.id,
      {
        url: bridgeUrl,
        driver: bridgeDriver,
        host: bridgeHost,
        port: bridgePort,
        rack: bridgeRack,
        slot: bridgeSlot,
      },
      addrs
    );
  };

  const allWatchAddresses = Array.from(
    new Set([
      ...channels.map((c) => normalizePlcAddress(c.address)),
      ...tags.map((t) => normalizePlcAddress(t.address)),
      ...customWatchAddrs.map(normalizePlcAddress),
    ])
  ).filter(Boolean);

  const readWatchValue = (addr: string): string => {
    if (/^I\d+\.\d+$/.test(addr)) return memSnap.I[addr] ? 'TRUE (1)' : 'FALSE (0)';
    if (/^Q\d+\.\d+$/.test(addr)) return memSnap.Q[addr] ? 'TRUE (1)' : 'FALSE (0)';
    if (/^M\d+\.\d+$/.test(addr)) return memSnap.M[addr] ? 'TRUE (1)' : 'FALSE (0)';
    if (/^IW\d+$/.test(addr)) return String(memSnap.IW[addr] ?? 0);
    if (/^QW\d+$/.test(addr)) return String(memSnap.QW[addr] ?? 0);
    if (/^MW\d+$/.test(addr)) return String(memSnap.MW[addr] ?? 0);
    if (/^MD\d+$/.test(addr)) return Number(memSnap.MD[addr] ?? 0).toFixed(2);
    return '—';
  };

  return (
    <div className="modal-backdrop" onMouseDown={() => setCompId(null)}>
      <div className="plc-ide-modal" onMouseDown={(e) => e.stopPropagation()}>
        {/* Cabecera fija */}
        <div className="modal-header">
          <div className="plc-ide-title-wrap">
            <Cpu size={16} />
            <span>
              IDE PLC Modular — {comp.refDes} ({def.name})
            </span>
            <div className="plc-led-strip">
              <span className={`plc-led ${powered ? 'on-green' : 'on-red'}`}>PWR</span>
              <span className={`plc-led ${powered && liveRun ? 'on-green' : ''}`}>RUN</span>
              <span className={`plc-led ${powered && !liveRun ? 'on-amber' : ''}`}>STOP</span>
              <span className={`plc-led ${liveSf ? 'on-red' : ''}`}>SF</span>
              <span className={`plc-led ${liveBf ? 'on-amber' : ''}`}>BF</span>
            </div>
          </div>
          <button className="icon-btn" onClick={() => setCompId(null)} title="Cerrar">
            <X size={16} />
          </button>
        </div>

        {/* Barra de control rápido */}
        <div className="plc-toolbar">
          <label className="plc-mode-label">
            Ejecución:
            <select
              value={execMode}
              onChange={(e) => handleModeSwitch(e.target.value as PlcExecutionMode)}
            >
              <option value="web_ladder">Web Interno: Escalera (LAD/KOP)</option>
              <option value="web_scl">Web Interno: Texto SCL (IEC 61131-3)</option>
              <option value="online_bridge">Online Externo: STEP 7 / TIA Portal (Puente)</option>
            </select>
          </label>
          <button
            type="button"
            className={cpuRun ? 'danger-btn-sm' : 'primary-btn'}
            onClick={handleToggleRun}
          >
            {cpuRun ? (
              <>
                <Square size={12} /> Pasar a STOP
              </>
            ) : (
              <>
                <Play size={12} /> Pasar a RUN
              </>
            )}
          </button>
          <button type="button" className="primary-btn" onClick={handleCompileAndDownload}>
            Compilar y Cargar en PLC
          </button>
          <span className="plc-scan-badge">
            {powered ? `Scan #${scanCount}` : 'Sin 24 VDC en L+/M'}
          </span>
        </div>

        {/* Pestañas */}
        <div className="plc-tabs">
          <button
            type="button"
            className={tab === 'ladder' ? 'active' : ''}
            onClick={() => setTab('ladder')}
          >
            Escalera (LAD / KOP)
          </button>
          <button
            type="button"
            className={tab === 'scl' ? 'active' : ''}
            onClick={() => setTab('scl')}
          >
            Texto SCL / Importar AWL
          </button>
          <button
            type="button"
            className={tab === 'watch' ? 'active' : ''}
            onClick={() => setTab('watch')}
          >
            Variables y Watch Table ({allWatchAddresses.length})
          </button>
          <button
            type="button"
            className={tab === 'online' ? 'active' : ''}
            onClick={() => setTab('online')}
          >
            Online STEP 7 / TIA Portal
          </button>
        </div>

        {(sclCheckError || liveCompileErr) && (
          <div className="plc-banner error">{sclCheckError || liveCompileErr}</div>
        )}
        {importNote && <div className="plc-banner info">{importNote}</div>}

        {/* Cuerpo con scroll interno */}
        <div className="plc-ide-body">
          {tab === 'ladder' && (
            <div className="ladder-pane">
              <div className="ladder-actions">
                <button type="button" className="secondary-btn" onClick={addNetwork}>
                  <Plus size={13} /> Nuevo segmento
                </button>
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={() => {
                    setSclCode(ladderToScl(networks));
                    setExecMode('web_scl');
                    setTab('scl');
                    setImportNote('Escalera convertida a SCL ejecutable.');
                  }}
                >
                  Convertir a SCL
                </button>
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={() => setNetworks(cloneDefaultLadderNetworks())}
                >
                  Ejemplo Arranque/Paro
                </button>
              </div>

              {networks.map((net, nIdx) => {
                const coilOn = Boolean(ladderLive.energizedCoils[net.id]);
                const blkOn = Boolean(ladderLive.energizedBlocks[net.id]);
                const blk: LadderBlock = net.block ?? { kind: 'NONE' };

                return (
                  <div className="ladder-network" key={net.id}>
                    <div className="ladder-net-head">
                      <input
                        className="ladder-title-input"
                        value={net.title}
                        onChange={(e) =>
                          updateNetwork(net.id, (cur) => ({ ...cur, title: e.target.value }))
                        }
                      />
                      <span className="ladder-net-num">Seg. {nIdx + 1}</span>
                      <button
                        type="button"
                        className="secondary-btn"
                        onClick={() => addBranch(net.id)}
                        title="Agregar rama paralela OR"
                      >
                        <Plus size={12} /> Rama OR
                      </button>
                      <button
                        type="button"
                        className="io-del-btn"
                        onClick={() => removeNetwork(net.id)}
                        title="Eliminar segmento"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>

                    <div className="ladder-rung-visual">
                      <div className={`ladder-rail ${powered && liveRun ? 'hot' : ''}`} />
                      <div className="ladder-branches">
                        {net.branches.map((branch, bIdx) => (
                          <div className="ladder-branch-row" key={bIdx}>
                            {branch.map((c, cIdx) => {
                              const hot = Boolean(ladderLive.energizedContacts[c.id]);
                              return (
                                <div
                                  key={c.id}
                                  className={`ladder-contact-box ${hot ? 'hot' : ''}`}
                                >
                                  <select
                                    value={c.kind}
                                    onChange={(e) =>
                                      updateContact(net.id, bIdx, cIdx, {
                                        kind: e.target.value as LadderContact['kind'],
                                      })
                                    }
                                    title="Tipo de contacto"
                                  >
                                    <option value="NO">—| |— NA</option>
                                    <option value="NC">—|/|— NC</option>
                                    <option value="P">—|P|—</option>
                                    <option value="N">—|N|—</option>
                                  </select>
                                  <input
                                    value={c.address}
                                    onChange={(e) =>
                                      updateContact(net.id, bIdx, cIdx, {
                                        address: e.target.value,
                                      })
                                    }
                                    placeholder="I0.0"
                                  />
                                  <button
                                    type="button"
                                    className="lad-mini-del"
                                    onClick={() => removeContact(net.id, bIdx, cIdx)}
                                    title="Quitar contacto"
                                  >
                                    ×
                                  </button>
                                </div>
                              );
                            })}
                            <button
                              type="button"
                              className="lad-add-contact-btn"
                              onClick={() => addContact(net.id, bIdx)}
                              title="Agregar contacto en serie"
                            >
                              +
                            </button>
                          </div>
                        ))}
                      </div>

                      {/* Bloque opcional */}
                      <div className={`ladder-block-box ${blkOn ? 'hot' : ''}`}>
                        <select
                          value={blk.kind}
                          onChange={(e) =>
                            updateNetwork(net.id, (cur) => ({
                              ...cur,
                              block: { ...blk, kind: e.target.value as LadderBlock['kind'] },
                            }))
                          }
                        >
                          <option value="NONE">(Sin bloque)</option>
                          <option value="TON">TON (Ret. conex.)</option>
                          <option value="TOF">TOF (Ret. descon.)</option>
                          <option value="CTU">CTU (Contador)</option>
                          <option value="CMP_GT">Comparar &gt;</option>
                          <option value="CMP_LT">Comparar &lt;</option>
                          <option value="SCALE_AI">FC105 Escalar AI</option>
                        </select>
                        {(blk.kind === 'TON' || blk.kind === 'TOF') && (
                          <div className="lad-blk-fields">
                            <input
                              value={blk.name ?? 'T1'}
                              onChange={(e) =>
                                updateNetwork(net.id, (cur) => ({
                                  ...cur,
                                  block: { ...blk, name: e.target.value },
                                }))
                              }
                              placeholder="T1"
                            />
                            <input
                              type="number"
                              value={blk.ptMs ?? 1000}
                              onChange={(e) =>
                                updateNetwork(net.id, (cur) => ({
                                  ...cur,
                                  block: { ...blk, ptMs: Number(e.target.value) },
                                }))
                              }
                              title="Tiempo PT (ms)"
                            />
                            <span className="lad-unit">ms</span>
                          </div>
                        )}
                        {blk.kind === 'CTU' && (
                          <div className="lad-blk-fields">
                            <input
                              value={blk.name ?? 'C1'}
                              onChange={(e) =>
                                updateNetwork(net.id, (cur) => ({
                                  ...cur,
                                  block: { ...blk, name: e.target.value },
                                }))
                              }
                              placeholder="C1"
                            />
                            <input
                              type="number"
                              value={blk.pv ?? 5}
                              onChange={(e) =>
                                updateNetwork(net.id, (cur) => ({
                                  ...cur,
                                  block: { ...blk, pv: Number(e.target.value) },
                                }))
                              }
                              title="Valor PV"
                            />
                          </div>
                        )}
                        {(blk.kind === 'CMP_GT' || blk.kind === 'CMP_LT') && (
                          <div className="lad-blk-fields">
                            <input
                              value={blk.leftAddr ?? 'IW256'}
                              onChange={(e) =>
                                updateNetwork(net.id, (cur) => ({
                                  ...cur,
                                  block: { ...blk, leftAddr: e.target.value },
                                }))
                              }
                            />
                            <input
                              type="number"
                              value={blk.rightVal ?? 13824}
                              onChange={(e) =>
                                updateNetwork(net.id, (cur) => ({
                                  ...cur,
                                  block: { ...blk, rightVal: Number(e.target.value) },
                                }))
                              }
                            />
                          </div>
                        )}
                        {blk.kind === 'SCALE_AI' && (
                          <div className="lad-blk-fields">
                            <input
                              value={blk.inAddr ?? 'IW256'}
                              onChange={(e) =>
                                updateNetwork(net.id, (cur) => ({
                                  ...cur,
                                  block: { ...blk, inAddr: e.target.value },
                                }))
                              }
                              title="Entrada IW"
                            />
                            <input
                              value={blk.outAddr ?? 'MD0'}
                              onChange={(e) =>
                                updateNetwork(net.id, (cur) => ({
                                  ...cur,
                                  block: { ...blk, outAddr: e.target.value },
                                }))
                              }
                              title="Salida REAL MD"
                            />
                            <input
                              type="number"
                              value={blk.hiLim ?? 400}
                              onChange={(e) =>
                                updateNetwork(net.id, (cur) => ({
                                  ...cur,
                                  block: { ...blk, hiLim: Number(e.target.value) },
                                }))
                              }
                              title="Límite superior HI_LIM"
                            />
                          </div>
                        )}
                      </div>

                      {/* Bobina */}
                      <div className={`ladder-coil-box ${coilOn ? 'hot' : ''}`}>
                        <select
                          value={net.coil?.kind ?? 'COIL'}
                          onChange={(e) =>
                            updateNetwork(net.id, (cur) => ({
                              ...cur,
                              coil: {
                                kind: e.target.value as 'COIL' | 'SET' | 'RESET',
                                address: cur.coil?.address ?? 'Q0.0',
                              },
                            }))
                          }
                        >
                          <option value="COIL">—( )—</option>
                          <option value="SET">—(S)—</option>
                          <option value="RESET">—(R)—</option>
                        </select>
                        <input
                          value={net.coil?.address ?? 'Q0.0'}
                          onChange={(e) =>
                            updateNetwork(net.id, (cur) => ({
                              ...cur,
                              coil: {
                                kind: cur.coil?.kind ?? 'COIL',
                                address: e.target.value,
                              },
                            }))
                          }
                          placeholder="Q0.0"
                        />
                      </div>
                      <div className={`ladder-rail ${coilOn ? 'hot' : ''}`} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'scl' && (
            <div className="scl-pane">
              <div className="ladder-actions">
                <input
                  ref={sclFileInputRef}
                  type="file"
                  accept=".scl,.awl,.stl,.txt"
                  style={{ display: 'none' }}
                  onChange={handleSclFileImport}
                />
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={() => sclFileInputRef.current?.click()}
                >
                  <Upload size={13} /> Importar .scl / .awl
                </button>
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={() => setShowAwlBox((v) => !v)}
                >
                  {showAwlBox ? 'Ocultar pegado AWL' : 'Pegar AWL (S7-400) → SCL'}
                </button>
                <button type="button" className="secondary-btn" onClick={handleExportScl}>
                  <Download size={13} /> Exportar .scl (STEP 7 / TIA)
                </button>
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={() => setSclCode(DEFAULT_SCL_PROGRAM)}
                >
                  Plantilla 4–20 mA
                </button>
              </div>

              {showAwlBox && (
                <div className="awl-transpile-box">
                  <div className="si-hint">
                    Pega instrucciones AWL/STL de STEP 7 (<code>A, AN, O, =, S, R, L S5T#, SD T1</code>):
                  </div>
                  <textarea
                    rows={5}
                    value={awlDraft}
                    onChange={(e) => setAwlDraft(e.target.value)}
                  />
                  <button
                    type="button"
                    className="primary-btn"
                    onClick={() => {
                      const res = transpileAwlToScl(awlDraft);
                      setSclCode(res.scl);
                      setExecMode('web_scl');
                      setShowAwlBox(false);
                      setImportNote(
                        `AWL convertido a SCL (${res.warnings.length} avisos). Pulsa "Compilar y Cargar".`
                      );
                    }}
                  >
                    Convertir AWL → SCL ahora
                  </button>
                </div>
              )}

              <textarea
                className="scl-editor"
                value={sclCode}
                onChange={(e) => setSclCode(e.target.value)}
                spellCheck={false}
              />
              <div className="si-hint">
                Soporta <code>:=, IF/ELSIF/ELSE/END_IF, AND, OR, NOT, T1(IN:=..., PT:=T#2s), TON, TOF, TP, CTU, CTD, FC105, FC106, NORM_X, SCALE_X</code> y direcciones <code>I0.0, Q0.0, M0.0, IW256, QW256, MD0, DB1.DBW2</code>.
              </div>
            </div>
          )}

          {tab === 'watch' && (
            <div className="watch-pane">
              <div className="ladder-actions">
                <input
                  ref={tagFileInputRef}
                  type="file"
                  accept=".csv,.sdf,.txt"
                  style={{ display: 'none' }}
                  onChange={handleTagFileImport}
                />
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={() => tagFileInputRef.current?.click()}
                >
                  <Upload size={13} /> Importar tabla .csv / .sdf
                </button>
                <div className="watch-add-box">
                  <input
                    value={newWatchAddr}
                    onChange={(e) => setNewWatchAddr(e.target.value)}
                    placeholder="Ej. M0.1, MD0, T1.Q"
                  />
                  <button
                    type="button"
                    className="secondary-btn"
                    onClick={() => {
                      const norm = normalizePlcAddress(newWatchAddr);
                      if (norm && !customWatchAddrs.includes(norm)) {
                        setCustomWatchAddrs((p) => [...p, norm]);
                      }
                    }}
                  >
                    + Observar
                  </button>
                </div>
                {Object.keys(forcedBool).length + Object.keys(forcedNum).length > 0 && (
                  <button
                    type="button"
                    className="secondary-btn"
                    onClick={() => syncForcedToWorker({}, {})}
                  >
                    Liberar todos los forzados
                  </button>
                )}
              </div>

              <table className="results-table watch-table">
                <thead>
                  <tr>
                    <th>Dirección</th>
                    <th>Símbolo</th>
                    <th>Valor en vivo</th>
                    <th>Forzado</th>
                  </tr>
                </thead>
                <tbody>
                  {allWatchAddresses.map((addr) => {
                    const sym =
                      tags.find((t) => normalizePlcAddress(t.address) === addr)?.symbol ??
                      channels.find((c) => normalizePlcAddress(c.address) === addr)?.symbol ??
                      '';
                    const isBool = /^[IQM]\d+\.\d+$/.test(addr);
                    const isWord = /^(IW|QW|MW)\d+$/.test(addr);
                    const isForced = isBool ? addr in forcedBool : addr in forcedNum;

                    return (
                      <tr key={addr}>
                        <td className="mono">{addr}</td>
                        <td>{sym || '—'}</td>
                        <td className="mono">{readWatchValue(addr)}</td>
                        <td className="watch-force-cell">
                          {isBool && (
                            <>
                              <button
                                type="button"
                                className="preset-chip"
                                onClick={() => syncForcedToWorker({ ...forcedBool, [addr]: true }, forcedNum)}
                              >
                                Forzar 1
                              </button>
                              <button
                                type="button"
                                className="preset-chip"
                                onClick={() => syncForcedToWorker({ ...forcedBool, [addr]: false }, forcedNum)}
                              >
                                Forzar 0
                              </button>
                            </>
                          )}
                          {isWord && (
                            <input
                              type="number"
                              className="watch-num-input"
                              placeholder="Forzar..."
                              value={addr in forcedNum ? forcedNum[addr] : ''}
                              onChange={(e) => {
                                const raw = e.target.value;
                                if (raw === '') {
                                  const next = { ...forcedNum };
                                  delete next[addr];
                                  syncForcedToWorker(forcedBool, next);
                                } else {
                                  syncForcedToWorker(forcedBool, { ...forcedNum, [addr]: Number(raw) });
                                }
                              }}
                            />
                          )}
                          {isForced && (
                            <button
                              type="button"
                              className="preset-chip active"
                              onClick={() => {
                                if (isBool) {
                                  const next = { ...forcedBool };
                                  delete next[addr];
                                  syncForcedToWorker(next, forcedNum);
                                } else {
                                  const next = { ...forcedNum };
                                  delete next[addr];
                                  syncForcedToWorker(forcedBool, next);
                                }
                              }}
                            >
                              Liberar
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'online' && (
            <div className="online-pane">
              <div className="online-grid">
                <div className="prop-field">
                  <label>Driver del puente local</label>
                  <select
                    value={bridgeDriver}
                    onChange={(e) => {
                      const d = e.target.value as PlcBridgeDriver;
                      setBridgeDriver(d);
                      if (d === 's7comm') setBridgePort(102);
                      else if (d === 'modbus_tcp') setBridgePort(502);
                      else if (d === 'opcua') setBridgePort(4840);
                    }}
                  >
                    <option value="mock_s7">Simulador S7-400 virtual (sin STEP 7)</option>
                    <option value="s7comm">S7comm ISO-on-TCP (STEP 7 / PLCSIM + NetToPLCsim)</option>
                    <option value="modbus_tcp">Modbus TCP (MB_SERVER en TIA Portal / STEP 7)</option>
                    <option value="opcua">OPC UA (S7-1200 / S7-1500 / PLCSIM Adv)</option>
                  </select>
                </div>
                <div className="prop-field">
                  <label>WebSocket del puente</label>
                  <input value={bridgeUrl} onChange={(e) => setBridgeUrl(e.target.value)} />
                </div>
                <div className="prop-field">
                  <label>IP del PLC / NetToPLCsim</label>
                  <input value={bridgeHost} onChange={(e) => setBridgeHost(e.target.value)} />
                </div>
                <div className="prop-field">
                  <label>Puerto TCP</label>
                  <input
                    type="number"
                    value={bridgePort}
                    onChange={(e) => setBridgePort(Number(e.target.value))}
                  />
                </div>
                <div className="prop-field">
                  <label>Rack S7</label>
                  <input
                    type="number"
                    value={bridgeRack}
                    onChange={(e) => setBridgeRack(Number(e.target.value))}
                  />
                </div>
                <div className="prop-field">
                  <label>Slot CPU (S7-400: 2 ó 3 · S7-1200/1500: 1)</label>
                  <input
                    type="number"
                    value={bridgeSlot}
                    onChange={(e) => setBridgeSlot(Number(e.target.value))}
                  />
                </div>
              </div>

              <div className="online-connect-row">
                {bridgeInfo?.connected ? (
                  <button
                    type="button"
                    className="danger-btn-sm"
                    onClick={() => plcBridgeManager.disconnect(comp.id)}
                  >
                    <WifiOff size={14} /> Desconectar Online
                  </button>
                ) : (
                  <button
                    type="button"
                    className="primary-btn"
                    onClick={handleConnectBridge}
                    disabled={bridgeInfo?.connecting}
                  >
                    <Wifi size={14} />{' '}
                    {bridgeInfo?.connecting ? 'Conectando...' : 'Conectar con Puente Online'}
                  </button>
                )}
                <span className={`online-status-pill ${bridgeInfo?.connected ? 'ok' : ''}`}>
                  {bridgeInfo?.connected ? <Link2 size={13} /> : null}
                  {bridgeInfo?.message ?? 'Desconectado'}
                  {bridgeInfo?.connected && bridgeInfo.latencyMs !== null
                    ? ` · Latencia: ${bridgeInfo.latencyMs} ms`
                    : ''}
                </span>
              </div>

              <div className="online-help-box">
                <strong>Cómo iniciar el puente local en esta PC:</strong>
                <ol>
                  <li>
                    En una terminal dentro del proyecto ejecuta: <code>npm run bridge</code>
                  </li>
                  <li>
                    Si aún no tienes STEP 7 ni TIA Portal instalados, selecciona{' '}
                    <strong>Simulador S7-400 virtual</strong> y pulsa{' '}
                    <strong>Conectar con Puente Online</strong> para probar todo el enlace en tiempo real.
                  </li>
                  <li>
                    Cuando tengas <strong>STEP 7 + PLCSIM + NetToPLCsim</strong> o{' '}
                    <strong>TIA Portal</strong>, instala <code>cd tools/plc-bridge &amp;&amp; npm install</code> y elige{' '}
                    <strong>S7comm</strong> con la IP local y Rack/Slot de tu estación.
                  </li>
                </ol>
              </div>
            </div>
          )}
        </div>

        {/* Pie fijo */}
        <div className="modal-footer">
          <button
            type="button"
            className="secondary-btn"
            style={{ marginRight: 'auto' }}
            onClick={() => {
              const targetId = comp.id;
              setCompId(null);
              setPropertiesCompId(targetId);
            }}
          >
            Configurar pines / Tarjetas E/S...
          </button>
          <button type="button" className="secondary-btn" onClick={() => setCompId(null)}>
            Cerrar
          </button>
          <button type="button" className="primary-btn" onClick={handleCompileAndDownload}>
            Guardar en PLC
          </button>
        </div>
      </div>
    </div>
  );
};
