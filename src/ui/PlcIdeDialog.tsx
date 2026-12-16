/**
 * IDE Integrado para PLCs Modulares (Perfiles S7-400/300/1200/1500/ET200)
 * con apariencia dual educativa TIA Portal y STEP 7 Clásico (+ tema Oscuro):
 * - Árbol del Proyecto lateral (HW Config, Bloques OB1 KOP/SCL, Variables PLC, Watch Table, Online)
 * - Configuración de dispositivos visual (Bastidor DIN con PS 24V, CPU y módulos DI/AI/DO/AO en vivo)
 * - Editor gráfico Ladder KOP/LAD con símbolos vectoriales SVG, ramas OR, bloques TON/TOF/CTU/CMP/FC105
 *   y flujo de potencia Online (Gafas de observación ON/OFF: verde sólido = TRUE, azul discontinuo = FALSE)
 * - Catálogo lateral de Instrucciones KOP con inserción directa por clic
 * - Editor SCL (IEC 61131-3) con numeración de líneas + importador .scl / transpilador AWL + exportador .scl
 * - Tabla de Variables / Símbolos + Tabla de observación y forzado (Watch Table / VAT)
 * - Ventana de Inspección inferior con registro de compilación/descarga y barra de estado S7
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Cpu,
  Download,
  Eye,
  EyeOff,
  FileCode2,
  FolderTree,
  HardDrive,
  Layers,
  Link2,
  PanelRightClose,
  PanelRightOpen,
  Play,
  Plus,
  Settings,
  Square,
  Table2,
  Terminal,
  Trash2,
  Upload,
  Wifi,
  WifiOff,
  Wrench,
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
  PlcIOChannel,
  PlcLadderLiveState,
  PlcTag,
} from '../plc/types';

interface Props {
  simCtrl: SimController;
}

type IdeView = 'hw' | 'ladder' | 'scl' | 'tags' | 'watch' | 'online';
type IdeSkin = 'tia' | 'step7' | 'dark';

interface InspectorLogEntry {
  id: string;
  time: string;
  level: 'info' | 'ok' | 'error';
  text: string;
}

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

function nowTimeStr(): string {
  const d = new Date();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

function defaultSkinForProfile(profile: unknown): IdeSkin {
  const p = String(profile ?? '');
  if (p === 's7_400' || p === 's7_300') return 'step7';
  return 'tia';
}

function KopContactSvg({
  kind,
  liveState,
}: {
  kind: LadderContact['kind'];
  liveState: 'hot' | 'cold' | 'offline';
}) {
  const strokeCls = `kop-wire ${liveState}`;
  return (
    <svg viewBox="0 0 64 32" className="kop-svg" aria-hidden="true">
      <line x1="0" y1="16" x2="22" y2="16" className={strokeCls} />
      <line x1="42" y1="16" x2="64" y2="16" className={strokeCls} />
      <line x1="22" y1="5" x2="22" y2="27" className={strokeCls} />
      <line x1="42" y1="5" x2="42" y2="27" className={strokeCls} />
      {kind === 'NC' && <line x1="25" y1="25" x2="39" y2="7" className={strokeCls} />}
      {(kind === 'P' || kind === 'N') && (
        <text x="32" y="20" textAnchor="middle" className={`kop-svg-txt ${liveState}`}>
          {kind}
        </text>
      )}
    </svg>
  );
}

function KopCoilSvg({
  kind,
  liveState,
}: {
  kind: 'COIL' | 'SET' | 'RESET';
  liveState: 'hot' | 'cold' | 'offline';
}) {
  const strokeCls = `kop-wire ${liveState}`;
  return (
    <svg viewBox="0 0 64 32" className="kop-svg" aria-hidden="true">
      <line x1="0" y1="16" x2="18" y2="16" className={strokeCls} />
      <line x1="46" y1="16" x2="64" y2="16" className={strokeCls} />
      <path d="M 23 6 A 11 11 0 0 0 23 26" fill="none" className={strokeCls} />
      <path d="M 41 6 A 11 11 0 0 1 41 26" fill="none" className={strokeCls} />
      {(kind === 'SET' || kind === 'RESET') && (
        <text x="32" y="20" textAnchor="middle" className={`kop-svg-txt ${liveState}`}>
          {kind === 'SET' ? 'S' : 'R'}
        </text>
      )}
    </svg>
  );
}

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

  const [skin, setSkin] = useState<IdeSkin>('tia');
  const [view, setView] = useState<IdeView>('ladder');
  const [execMode, setExecMode] = useState<PlcExecutionMode>('web_ladder');
  const [cpuRun, setCpuRun] = useState(true);
  const [monitoringOn, setMonitoringOn] = useState(true);
  const [showInstrPane, setShowInstrPane] = useState(true);
  const [blocksExpanded, setBlocksExpanded] = useState(true);
  const [selectedNetId, setSelectedNetId] = useState<string | null>(null);

  const [networks, setNetworks] = useState<LadderNetwork[]>([]);
  const [sclCode, setSclCode] = useState(DEFAULT_SCL_PROGRAM);
  const [sclCheckError, setSclCheckError] = useState('');
  const [showAwlBox, setShowAwlBox] = useState(false);
  const [awlDraft, setAwlDraft] = useState(
    'NETWORK 1\n  A I0.0\n  AN I0.1\n  = Q0.0\nNETWORK 2\n  A Q0.0\n  L S5T#2s\n  SD T1\n  A T1\n  = Q0.1'
  );
  const [tags, setTags] = useState<PlcTag[]>([]);
  const [newTagSymbol, setNewTagSymbol] = useState('');
  const [newTagType, setNewTagType] = useState<PlcTag['dataType']>('BOOL');
  const [newTagAddress, setNewTagAddress] = useState('M0.1');

  const [forcedBool, setForcedBool] = useState<Record<string, boolean>>({});
  const [forcedNum, setForcedNum] = useState<Record<string, number>>({});
  const [newWatchAddr, setNewWatchAddr] = useState('M0.0');
  const [customWatchAddrs, setCustomWatchAddrs] = useState<string[]>(['M0.0', 'MD0']);
  const [logs, setLogs] = useState<InspectorLogEntry[]>([]);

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

  const appendLog = (level: InspectorLogEntry['level'], text: string) => {
    setLogs((prev) => [
      ...prev.slice(-30),
      { id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, time: nowTimeStr(), level, text },
    ]);
  };

  useEffect(() => {
    if (!comp || !def || !isPlc) return;
    const p = comp.params;
    const mode = String(comp.liveState?.execMode ?? p.execMode ?? 'web_ladder') as PlcExecutionMode;
    const parsedNets = parseLadderNetworks(String(comp.liveState?.plcLadder ?? p.plcLadder ?? ''));
    setSkin(defaultSkinForProfile(def.fixedParams?.plcProfile ?? p.plcProfile));
    setExecMode(mode);
    setCpuRun(comp.liveState?.cpuRun !== undefined ? Boolean(comp.liveState.cpuRun) : Boolean(p.cpuRun ?? true));
    setNetworks(parsedNets);
    setSelectedNetId(parsedNets[0]?.id ?? null);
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
    setView(mode === 'online_bridge' ? 'online' : mode === 'web_scl' ? 'scl' : 'ladder');
    setLogs([
      {
        id: 'init',
        time: nowTimeStr(),
        level: 'info',
        text: `Estación "${comp.refDes}" (${def.name}) abierta en modo ${
          mode === 'online_bridge' ? 'Online STEP 7/TIA' : mode === 'web_scl' ? 'SCL' : 'KOP/LAD'
        }.`,
      },
    ]);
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

  const symbolByAddr = useMemo(() => {
    const map = new Map<string, string>();
    for (const ch of channels) {
      const norm = normalizePlcAddress(ch.address);
      if (ch.symbol && norm) map.set(norm, ch.symbol);
    }
    for (const t of tags) {
      const norm = normalizePlcAddress(t.address);
      if (t.symbol && norm) map.set(norm, t.symbol);
    }
    return map;
  }, [channels, tags]);

  const rackModules = useMemo(() => {
    const groups: Array<{
      slot: number;
      title: string;
      family: string;
      items: PlcIOChannel[];
    }> = [];
    const di = channels.filter((c) => c.kind === 'di_24v');
    const ai = channels.filter((c) => c.kind === 'ai_4_20ma' || c.kind === 'ai_0_10v');
    const doCh = channels.filter((c) => c.kind === 'do_24v');
    const ao = channels.filter((c) => c.kind === 'ao_0_10v' || c.kind === 'ao_4_20ma');

    let nextSlot = Math.max(3, bridgeSlot + 1);
    if (di.length > 0) groups.push({ slot: nextSlot++, title: `DI ${di.length}x24VDC`, family: 'SM DI', items: di });
    if (ai.length > 0) groups.push({ slot: nextSlot++, title: `AI ${ai.length}x13Bit`, family: 'SM AI', items: ai });
    if (doCh.length > 0) groups.push({ slot: nextSlot++, title: `DO ${doCh.length}x24VDC`, family: 'SM DO', items: doCh });
    if (ao.length > 0) groups.push({ slot: nextSlot++, title: `AO ${ao.length}x12Bit`, family: 'SM AO', items: ao });
    return groups;
  }, [channels, bridgeSlot]);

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

  const isTia = skin === 'tia';
  const isStep7 = skin === 'step7';
  const lbl = {
    treeTitle: isStep7 ? 'SIMATIC — Estación' : 'Árbol del proyecto',
    hwTitle: isStep7 ? 'Hardware (HW Config)' : 'Configuración de dispositivos',
    blocksTitle: isStep7 ? 'Bloques S7' : 'Bloques de programa',
    ob1Ladder: isStep7 ? 'OB1 [KOP / LAD]' : 'Main [OB1] — KOP',
    ob1Scl: isStep7 ? 'Bloque SCL [FB/OB1]' : 'Main [OB1] — SCL',
    awlTool: isStep7 ? 'Fuente AWL [STL]' : 'Transpilador AWL → SCL',
    tagsTitle: isStep7 ? 'Tabla de símbolos' : 'Variables PLC',
    watchTitle: isStep7 ? 'Tabla de variables (VAT)' : 'Tablas de observación y forzado',
    onlineTitle: isStep7 ? 'Diagnóstico / Online STEP 7' : 'Online y diagnóstico',
    instrTitle: isStep7 ? 'Catálogo KOP' : 'Instrucciones',
    inspectorTitle: isStep7 ? 'Salida / Compilación' : 'Ventana de inspección',
  };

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

  const handleCompileOnly = (): boolean => {
    if (execMode === 'web_scl' || view === 'scl') {
      const check = compileScl(sclCode);
      if (check.errors.length > 0) {
        setSclCheckError(check.errors[0]);
        appendLog('error', `Compilación SCL fallida: ${check.errors[0]}`);
        return false;
      }
      setSclCheckError('');
      appendLog('ok', `Bloque SCL compilado correctamente (0 errores, ${check.ast.length} sentencias).`);
      return true;
    }
    setSclCheckError('');
    appendLog('ok', `Bloque KOP [OB1] compilado correctamente (${networks.length} segmentos, 0 errores).`);
    return true;
  };

  const handleCompileAndDownload = () => {
    if (!handleCompileOnly()) return;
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
    appendLog('ok', `Carga completada en dispositivo ${comp.refDes} (${def.name}).`);
  };

  const handleModeSwitch = (nextMode: PlcExecutionMode) => {
    setExecMode(nextMode);
    pushLiveProgram(nextMode, cpuRun);
    if (nextMode === 'web_scl') setView('scl');
    else if (nextMode === 'web_ladder') setView('ladder');
    else setView('online');
    appendLog('info', `Modo de ejecución cambiado a ${nextMode}.`);
  };

  const handleToggleRun = () => {
    const nextRun = !cpuRun;
    setCpuRun(nextRun);
    pushLiveProgram(execMode, nextRun);
    appendLog('info', `Selector CPU cambiado a ${nextRun ? 'RUN' : 'STOP'}.`);
  };

  // Acciones Ladder KOP
  const addNetwork = () => {
    const newId = `net_${Date.now().toString(36)}`;
    const next: LadderNetwork = {
      id: newId,
      title: `Segmento ${networks.length + 1}`,
      branches: [[{ id: `c_${Date.now().toString(36)}`, kind: 'NO', address: 'I0.0' }]],
      block: { kind: 'NONE' },
      coil: { kind: 'COIL', address: 'Q0.0' },
    };
    setNetworks((prev) => [...prev, next]);
    setSelectedNetId(newId);
    return newId;
  };

  const updateNetwork = (netId: string, updater: (n: LadderNetwork) => LadderNetwork) => {
    setNetworks((prev) => prev.map((n) => (n.id === netId ? updater(n) : n)));
  };

  const removeNetwork = (netId: string) => {
    setNetworks((prev) => {
      const filtered = prev.filter((n) => n.id !== netId);
      if (selectedNetId === netId) setSelectedNetId(filtered[0]?.id ?? null);
      return filtered;
    });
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

  const addContact = (netId: string, branchIdx: number, kind: LadderContact['kind'] = 'NO') => {
    updateNetwork(netId, (n) => {
      const branches = n.branches.length > 0 ? n.branches : [[]];
      const safeIdx = Math.min(branchIdx, branches.length - 1);
      return {
        ...n,
        branches: branches.map((b, idx) =>
          idx === safeIdx
            ? [
                ...b,
                {
                  id: `c_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
                  kind,
                  address: 'I0.0',
                },
              ]
            : b
        ),
      };
    });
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

  const insertFromCatalog = (
    action:
      | { type: 'contact'; kind: LadderContact['kind'] }
      | { type: 'coil'; kind: 'COIL' | 'SET' | 'RESET' }
      | { type: 'block'; kind: LadderBlock['kind'] }
  ) => {
    let targetId = selectedNetId && networks.some((n) => n.id === selectedNetId)
      ? selectedNetId
      : networks[0]?.id ?? null;

    if (!targetId) {
      targetId = addNetwork();
      if (action.type === 'contact') return;
    }

    if (action.type === 'contact') {
      addContact(targetId, 0, action.kind);
      appendLog('info', `Insertado contacto ${action.kind} en segmento activo.`);
    } else if (action.type === 'coil') {
      updateNetwork(targetId, (cur) => ({
        ...cur,
        coil: { kind: action.kind, address: cur.coil?.address ?? 'Q0.0' },
      }));
      appendLog('info', `Actualizada bobina ${action.kind} en segmento activo.`);
    } else if (action.type === 'block') {
      updateNetwork(targetId, (cur) => ({
        ...cur,
        block: {
          ...cur.block,
          kind: action.kind,
          name: cur.block?.name ?? (action.kind === 'CTU' ? 'C1' : 'T1'),
          ptMs: cur.block?.ptMs ?? 1500,
          pv: cur.block?.pv ?? 5,
          leftAddr: cur.block?.leftAddr ?? 'IW256',
          rightVal: cur.block?.rightVal ?? 13824,
          inAddr: cur.block?.inAddr ?? 'IW256',
          outAddr: cur.block?.outAddr ?? 'MD0',
          hiLim: cur.block?.hiLim ?? 100,
        },
      }));
      appendLog('info', `Insertado bloque ${action.kind} en segmento activo.`);
    }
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
        setView('scl');
        appendLog('ok', `AWL "${file.name}" transpilado a SCL (${res.warnings.length} avisos).`);
      } else {
        const res = importSclSource(text);
        setSclCode(res.code);
        setExecMode('web_scl');
        setView('scl');
        appendLog('ok', res.warnings[0] ?? `Fuente "${file.name}" importada en SCL.`);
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
        appendLog('ok', `Importadas ${imported.length} variables desde "${file.name}".`);
      } else {
        appendLog('error', 'No se detectaron variables válidas (formato: Nombre;Dirección;Tipo).');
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
    appendLog('ok', `Exportado archivo ${comp.refDes}_OB1.scl.`);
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
    appendLog('info', `Iniciando enlace Online (${bridgeDriver} @ ${bridgeUrl})...`);
  };

  const allWatchAddresses = Array.from(
    new Set([
      ...channels.map((c) => normalizePlcAddress(c.address)),
      ...tags.map((t) => normalizePlcAddress(t.address)),
      ...customWatchAddrs.map(normalizePlcAddress),
    ])
  ).filter(Boolean);

  const readWatchValue = (addr: string): string => {
    const norm = normalizePlcAddress(addr);
    if (/^I\d+\.\d+$/.test(norm)) return memSnap.I[norm] ? 'TRUE (1)' : 'FALSE (0)';
    if (/^Q\d+\.\d+$/.test(norm)) return memSnap.Q[norm] ? 'TRUE (1)' : 'FALSE (0)';
    if (/^M\d+\.\d+$/.test(norm)) return memSnap.M[norm] ? 'TRUE (1)' : 'FALSE (0)';
    if (/^IW\d+$/.test(norm)) return String(memSnap.IW[norm] ?? 0);
    if (/^QW\d+$/.test(norm)) return String(memSnap.QW[norm] ?? 0);
    if (/^MW\d+$/.test(norm)) return String(memSnap.MW[norm] ?? 0);
    if (/^MD\d+$/.test(norm)) return Number(memSnap.MD[norm] ?? 0).toFixed(2);
    return '—';
  };

  const isAddrOn = (addr: string): boolean => {
    const norm = normalizePlcAddress(addr);
    if (/^I\d+\.\d+$/.test(norm)) return Boolean(memSnap.I[norm]);
    if (/^Q\d+\.\d+$/.test(norm)) return Boolean(memSnap.Q[norm]);
    if (/^M\d+\.\d+$/.test(norm)) return Boolean(memSnap.M[norm]);
    return false;
  };

  const liveActive = monitoringOn && powered && liveRun;
  const sclLines = sclCode.split('\n');

  return (
    <div className="modal-backdrop" onMouseDown={() => setCompId(null)}>
      <div
        className={`plc-ide-modal skin-${skin}`}
        onMouseDown={(e) => e.stopPropagation()}
      >
        {/* 1. Barra de título SIEMENS-like */}
        <div className="plc-titlebar">
          <div className="plc-ide-title-wrap">
            <Cpu size={15} />
            <span className="plc-brand-badge">
              {isTia ? 'TIA Portal' : isStep7 ? 'SIMATIC STEP 7' : 'CircuitMay PLC'}
            </span>
            <span className="plc-station-title">
              Proyecto_CircuitMay — {comp.refDes} [{def.name}]
            </span>
          </div>

          <div className="plc-skin-switch" role="group" aria-label="Apariencia del entorno PLC">
            <button
              type="button"
              className={skin === 'tia' ? 'active' : ''}
              onClick={() => setSkin('tia')}
              title="Estilo claro Siemens TIA Portal"
            >
              TIA Portal
            </button>
            <button
              type="button"
              className={skin === 'step7' ? 'active' : ''}
              onClick={() => setSkin('step7')}
              title="Estilo clásico SIMATIC Manager / STEP 7 v5"
            >
              STEP 7 Clásico
            </button>
            <button
              type="button"
              className={skin === 'dark' ? 'active' : ''}
              onClick={() => setSkin('dark')}
              title="Tema oscuro CircuitMay"
            >
              Oscuro
            </button>
          </div>

          <button className="plc-close-btn" onClick={() => setCompId(null)} title="Cerrar">
            <X size={16} />
          </button>
        </div>

        {/* 2. Barra de herramientas de ingeniería */}
        <div className="plc-toolbar">
          <button type="button" className="plc-tb-btn" onClick={handleCompileOnly} title="Compilar bloque">
            <CheckCircle2 size={13} />
            <span>Compilar</span>
          </button>
          <button
            type="button"
            className="plc-tb-btn primary"
            onClick={handleCompileAndDownload}
            title="Compilar y cargar en CPU"
          >
            <Download size={13} />
            <span>Cargar en dispositivo</span>
          </button>
          <button
            type="button"
            className={`plc-tb-btn ${monitoringOn ? 'monitor-on' : ''}`}
            onClick={() => setMonitoringOn((v) => !v)}
            title="Activar/desactivar observación Online (gafas)"
          >
            {monitoringOn ? <Eye size={13} /> : <EyeOff size={13} />}
            <span>{monitoringOn ? 'Observar ON' : 'Observar OFF'}</span>
          </button>

          <div className="plc-tb-sep" />

          <button
            type="button"
            className={`plc-tb-btn ${cpuRun ? 'cpu-stop-btn' : 'cpu-run-btn'}`}
            onClick={handleToggleRun}
            title={isStep7 ? 'Llave SELECTOR RUN / STOP' : 'Arrancar / Detener CPU'}
          >
            {cpuRun ? <Square size={12} /> : <Play size={12} />}
            <span>{cpuRun ? 'STOP CPU' : 'RUN CPU'}</span>
          </button>

          <div className="plc-led-strip">
            <span className={`plc-led ${powered ? 'on-green' : 'on-red'}`}>PWR</span>
            <span className={`plc-led ${powered && liveRun ? 'on-green' : ''}`}>RUN</span>
            <span className={`plc-led ${powered && !liveRun ? 'on-amber' : ''}`}>STOP</span>
            <span className={`plc-led ${liveSf ? 'on-red' : ''}`}>SF</span>
            <span className={`plc-led ${liveBf ? 'on-amber' : ''}`}>BF</span>
          </div>

          <label className="plc-mode-label">
            Ejecución:
            <select
              value={execMode}
              onChange={(e) => handleModeSwitch(e.target.value as PlcExecutionMode)}
            >
              <option value="web_ladder">Web KOP / LAD</option>
              <option value="web_scl">Web Texto SCL</option>
              <option value="online_bridge">Online STEP 7 / TIA</option>
            </select>
          </label>

          {view === 'ladder' && (
            <button
              type="button"
              className="plc-tb-btn"
              onClick={() => setShowInstrPane((v) => !v)}
              title="Mostrar/ocultar catálogo de instrucciones"
            >
              {showInstrPane ? <PanelRightClose size={13} /> : <PanelRightOpen size={13} />}
              <span>{lbl.instrTitle}</span>
            </button>
          )}
        </div>

        {(sclCheckError || liveCompileErr) && (
          <div className="plc-banner error">{sclCheckError || liveCompileErr}</div>
        )}

        {/* 3. Área principal Workstation: Árbol (izq) + Editor (centro) + Instrucciones (der) */}
        <div className="plc-workbench-grid">
          {/* Árbol del Proyecto */}
          <aside className="plc-tree-pane" aria-label={lbl.treeTitle}>
            <div className="plc-pane-head">
              <FolderTree size={13} />
              <span>{lbl.treeTitle}</span>
            </div>
            <div className="plc-tree-scroll">
              <div className="plc-tree-station">
                <span
                  className={`plc-status-dot ${
                    !powered ? 'err' : liveRun ? 'run' : 'stop'
                  }`}
                />
                <span>
                  {comp.refDes} [{def.name}]
                </span>
              </div>

              <button
                type="button"
                className={`plc-tree-node ${view === 'hw' ? 'active' : ''}`}
                onClick={() => setView('hw')}
              >
                <HardDrive size={13} />
                <span>{lbl.hwTitle}</span>
              </button>

              <button
                type="button"
                className={`plc-tree-node ${view === 'online' ? 'active' : ''}`}
                onClick={() => setView('online')}
              >
                <Activity size={13} />
                <span>{lbl.onlineTitle}</span>
              </button>

              <button
                type="button"
                className="plc-tree-folder"
                onClick={() => setBlocksExpanded((v) => !v)}
              >
                {blocksExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                <Layers size={13} />
                <span>{lbl.blocksTitle}</span>
              </button>

              {blocksExpanded && (
                <div className="plc-tree-children">
                  <button
                    type="button"
                    className={`plc-tree-node sub ${view === 'ladder' ? 'active' : ''}`}
                    onClick={() => setView('ladder')}
                  >
                    <span className="plc-lang-pill kop">KOP</span>
                    <span>{lbl.ob1Ladder}</span>
                  </button>
                  <button
                    type="button"
                    className={`plc-tree-node sub ${view === 'scl' && !showAwlBox ? 'active' : ''}`}
                    onClick={() => {
                      setShowAwlBox(false);
                      setView('scl');
                    }}
                  >
                    <span className="plc-lang-pill scl">SCL</span>
                    <span>{lbl.ob1Scl}</span>
                  </button>
                  <button
                    type="button"
                    className={`plc-tree-node sub ${view === 'scl' && showAwlBox ? 'active' : ''}`}
                    onClick={() => {
                      setShowAwlBox(true);
                      setView('scl');
                    }}
                  >
                    <span className="plc-lang-pill awl">AWL</span>
                    <span>{lbl.awlTool}</span>
                  </button>
                </div>
              )}

              <button
                type="button"
                className={`plc-tree-node ${view === 'tags' ? 'active' : ''}`}
                onClick={() => setView('tags')}
              >
                <Table2 size={13} />
                <span>
                  {lbl.tagsTitle} ({tags.length})
                </span>
              </button>

              <button
                type="button"
                className={`plc-tree-node ${view === 'watch' ? 'active' : ''}`}
                onClick={() => setView('watch')}
              >
                <Eye size={13} />
                <span>
                  {lbl.watchTitle} ({allWatchAddresses.length})
                </span>
              </button>
            </div>
          </aside>

          {/* Zona Central de Trabajo */}
          <main className="plc-main-pane">
            {/* VISTA HARDWARE / HW CONFIG */}
            {view === 'hw' && (
              <div className="plc-hw-pane">
                <div className="plc-subhead">
                  <strong>
                    {lbl.hwTitle} — Bastidor {bridgeRack} ({def.name})
                  </strong>
                  <button
                    type="button"
                    className="plc-btn-sm"
                    onClick={() => {
                      const targetId = comp.id;
                      setCompId(null);
                      setPropertiesCompId(targetId);
                    }}
                  >
                    <Settings size={12} /> Añadir / Configurar tarjetas E/S...
                  </button>
                </div>

                <div className="plc-rack-rail">
                  {/* Ranura PS 24V */}
                  <div className="plc-rack-module ps">
                    <div className="plc-mod-slot">Slot 1</div>
                    <div className="plc-mod-name">PS 24VDC</div>
                    <div className="plc-mod-leds">
                      <span className={`plc-mini-led ${powered ? 'green' : 'red'}`} />
                      <span>24V OK</span>
                    </div>
                    <div className="plc-mod-foot">{powered ? '24.0 V' : '0.0 V'}</div>
                  </div>

                  {/* Ranura CPU */}
                  <div className="plc-rack-module cpu">
                    <div className="plc-mod-slot">Slot {bridgeSlot}</div>
                    <div className="plc-mod-name">CPU {def.name}</div>
                    <div className="plc-mod-leds">
                      <span className={`plc-mini-led ${powered && liveRun ? 'green' : 'amber'}`} />
                      <span>{powered ? (liveRun ? 'RUN' : 'STOP') : 'OFF'}</span>
                    </div>
                    <div className="plc-mod-leds">
                      <span className={`plc-mini-led ${liveSf ? 'red' : 'off'}`} />
                      <span>SF</span>
                      <span className={`plc-mini-led ${liveBf ? 'amber' : 'off'}`} />
                      <span>BF</span>
                    </div>
                    <button type="button" className="plc-cpu-switch" onClick={handleToggleRun}>
                      {cpuRun ? 'MRES / STOP' : 'RUN'}
                    </button>
                  </div>

                  {/* Ranuras Tarjetas SM */}
                  {rackModules.map((mod) => (
                    <div className="plc-rack-module sm" key={mod.slot}>
                      <div className="plc-mod-slot">Slot {mod.slot}</div>
                      <div className="plc-mod-name">{mod.title}</div>
                      <div className="plc-mod-channels">
                        {mod.items.map((ch) => {
                          const addr = normalizePlcAddress(ch.address);
                          const isBool = ch.kind === 'di_24v' || ch.kind === 'do_24v';
                          const on = monitoringOn && powered && isBool && isAddrOn(addr);
                          const numVal =
                            ch.kind === 'ai_4_20ma' || ch.kind === 'ai_0_10v'
                              ? memSnap.IW[addr] ?? 0
                              : memSnap.QW[addr] ?? 0;
                          return (
                            <div className="plc-mod-ch-row" key={ch.id}>
                              <span
                                className={`plc-mini-led ${
                                  !powered || !monitoringOn
                                    ? 'off'
                                    : isBool
                                      ? on
                                        ? 'green'
                                        : 'off'
                                      : numVal < 0
                                        ? 'red'
                                        : 'cyan'
                                }`}
                              />
                              <span className="mono">{addr}</span>
                              {!isBool && (
                                <span className="plc-ch-val">
                                  {monitoringOn && powered ? numVal : '—'}
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>

                <table className="plc-grid-table">
                  <thead>
                    <tr>
                      <th>Dirección</th>
                      <th>Símbolo</th>
                      <th>Tipo</th>
                      <th>Etiqueta hardware</th>
                      <th>Estado actual</th>
                    </tr>
                  </thead>
                  <tbody>
                    {channels.map((ch) => {
                      const addr = normalizePlcAddress(ch.address);
                      return (
                        <tr key={ch.id}>
                          <td className="mono">%{addr}</td>
                          <td>{symbolByAddr.get(addr) || ch.symbol || '—'}</td>
                          <td className="mono">{ch.kind.toUpperCase()}</td>
                          <td>{ch.label}</td>
                          <td className="mono">{monitoringOn ? readWatchValue(addr) : 'Offline'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* VISTA LADDER KOP/LAD */}
            {view === 'ladder' && (
              <div className="ladder-pane">
                <div className="plc-subhead">
                  <strong>
                    {lbl.ob1Ladder} — {comp.refDes}
                  </strong>
                  <div className="ladder-actions">
                    <button type="button" className="plc-btn-sm" onClick={addNetwork}>
                      <Plus size={12} /> Nuevo segmento
                    </button>
                    <button
                      type="button"
                      className="plc-btn-sm"
                      onClick={() => {
                        setSclCode(ladderToScl(networks));
                        setExecMode('web_scl');
                        setView('scl');
                        appendLog('ok', 'Segmentos KOP convertidos a bloque SCL.');
                      }}
                    >
                      Convertir KOP → SCL
                    </button>
                    <button
                      type="button"
                      className="plc-btn-sm"
                      onClick={() => {
                        const defNets = cloneDefaultLadderNetworks();
                        setNetworks(defNets);
                        setSelectedNetId(defNets[0]?.id ?? null);
                        appendLog('info', 'Cargada plantilla Arranque/Paro en OB1.');
                      }}
                    >
                      Plantilla Arranque/Paro
                    </button>
                  </div>
                </div>

                {networks.map((net, nIdx) => {
                  const isSelNet = selectedNetId === net.id;
                  const coilOn = Boolean(ladderLive.energizedCoils[net.id]);
                  const blkOn = Boolean(ladderLive.energizedBlocks[net.id]);
                  const blk: LadderBlock = net.block ?? { kind: 'NONE' };
                  const railState: 'hot' | 'cold' | 'offline' = !monitoringOn
                    ? 'offline'
                    : powered && liveRun
                      ? 'hot'
                      : 'cold';
                  const blkState: 'hot' | 'cold' | 'offline' = !monitoringOn
                    ? 'offline'
                    : blkOn
                      ? 'hot'
                      : 'cold';
                  const coilState: 'hot' | 'cold' | 'offline' = !monitoringOn
                    ? 'offline'
                    : coilOn
                      ? 'hot'
                      : 'cold';
                  const coilAddr = normalizePlcAddress(net.coil?.address ?? 'Q0.0');
                  const coilSym = symbolByAddr.get(coilAddr);

                  const timerLive = blk.name ? memSnap.timers[blk.name.toUpperCase()] : undefined;
                  const counterLive = blk.name ? memSnap.counters[blk.name.toUpperCase()] : undefined;

                  return (
                    <div
                      className={`ladder-network ${isSelNet ? 'active-net' : ''}`}
                      key={net.id}
                      onMouseDown={() => setSelectedNetId(net.id)}
                    >
                      <div className="ladder-net-head">
                        <span className="ladder-net-num">Segmento {nIdx + 1}:</span>
                        <input
                          className="ladder-title-input"
                          value={net.title}
                          onChange={(e) =>
                            updateNetwork(net.id, (cur) => ({ ...cur, title: e.target.value }))
                          }
                        />
                        <button
                          type="button"
                          className="plc-btn-sm"
                          onClick={() => addBranch(net.id)}
                          title="Agregar rama paralela OR"
                        >
                          <Plus size={11} /> Rama OR
                        </button>
                        <button
                          type="button"
                          className="plc-icon-del"
                          onClick={() => removeNetwork(net.id)}
                          title="Eliminar segmento"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>

                      <div className="ladder-rung-visual">
                        <div className={`ladder-rail ${railState}`} />
                        <div className="ladder-branches">
                          {net.branches.map((branch, bIdx) => (
                            <div className="ladder-branch-row" key={bIdx}>
                              {branch.map((c, cIdx) => {
                                const hot = Boolean(ladderLive.energizedContacts[c.id]);
                                const cState: 'hot' | 'cold' | 'offline' = !monitoringOn
                                  ? 'offline'
                                  : hot
                                    ? 'hot'
                                    : 'cold';
                                const cAddr = normalizePlcAddress(c.address);
                                const cSym = symbolByAddr.get(cAddr);

                                return (
                                  <div key={c.id} className={`kop-node ${cState}`}>
                                    <div className="kop-tag-top" title={cSym || cAddr}>
                                      {cSym ? `"${cSym}"` : '\u00A0'}
                                    </div>
                                    <div className="kop-addr-top">%{cAddr || 'I0.0'}</div>
                                    <KopContactSvg kind={c.kind} liveState={cState} />
                                    <div className="kop-edit-row">
                                      <select
                                        value={c.kind}
                                        onChange={(e) =>
                                          updateContact(net.id, bIdx, cIdx, {
                                            kind: e.target.value as LadderContact['kind'],
                                          })
                                        }
                                        title="Tipo de contacto"
                                      >
                                        <option value="NO">NA</option>
                                        <option value="NC">NC</option>
                                        <option value="P">P</option>
                                        <option value="N">N</option>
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

                        {/* Bloque IEC estilo Siemens */}
                        <div className={`kop-block-card ${blkState}`}>
                          <div className="kop-block-hdr">
                            <select
                              value={blk.kind}
                              onChange={(e) =>
                                updateNetwork(net.id, (cur) => ({
                                  ...cur,
                                  block: { ...blk, kind: e.target.value as LadderBlock['kind'] },
                                }))
                              }
                            >
                              <option value="NONE">(Paso directo)</option>
                              <option value="TON">TON</option>
                              <option value="TOF">TOF</option>
                              <option value="CTU">CTU</option>
                              <option value="CMP_GT">CMP &gt;</option>
                              <option value="CMP_LT">CMP &lt;</option>
                              <option value="SCALE_AI">FC105 SCALE</option>
                            </select>
                          </div>

                          {(blk.kind === 'TON' || blk.kind === 'TOF') && (
                            <div className="kop-block-body">
                              <div className="kop-block-row">
                                <span>DB</span>
                                <input
                                  value={blk.name ?? 'T1'}
                                  onChange={(e) =>
                                    updateNetwork(net.id, (cur) => ({
                                      ...cur,
                                      block: { ...blk, name: e.target.value },
                                    }))
                                  }
                                />
                              </div>
                              <div className="kop-block-row">
                                <span>PT</span>
                                <input
                                  type="number"
                                  value={blk.ptMs ?? 1000}
                                  onChange={(e) =>
                                    updateNetwork(net.id, (cur) => ({
                                      ...cur,
                                      block: { ...blk, ptMs: Number(e.target.value) },
                                    }))
                                  }
                                />
                                <span>ms</span>
                              </div>
                              {monitoringOn && timerLive && (
                                <div className="kop-live-badge">
                                  ET: {Math.round(timerLive.etMs)} ms
                                </div>
                              )}
                            </div>
                          )}

                          {blk.kind === 'CTU' && (
                            <div className="kop-block-body">
                              <div className="kop-block-row">
                                <span>DB</span>
                                <input
                                  value={blk.name ?? 'C1'}
                                  onChange={(e) =>
                                    updateNetwork(net.id, (cur) => ({
                                      ...cur,
                                      block: { ...blk, name: e.target.value },
                                    }))
                                  }
                                />
                              </div>
                              <div className="kop-block-row">
                                <span>PV</span>
                                <input
                                  type="number"
                                  value={blk.pv ?? 5}
                                  onChange={(e) =>
                                    updateNetwork(net.id, (cur) => ({
                                      ...cur,
                                      block: { ...blk, pv: Number(e.target.value) },
                                    }))
                                  }
                                />
                              </div>
                              {monitoringOn && counterLive && (
                                <div className="kop-live-badge">CV: {counterLive.cv}</div>
                              )}
                            </div>
                          )}

                          {(blk.kind === 'CMP_GT' || blk.kind === 'CMP_LT') && (
                            <div className="kop-block-body">
                              <div className="kop-block-row">
                                <span>IN1</span>
                                <input
                                  value={blk.leftAddr ?? 'IW256'}
                                  onChange={(e) =>
                                    updateNetwork(net.id, (cur) => ({
                                      ...cur,
                                      block: { ...blk, leftAddr: e.target.value },
                                    }))
                                  }
                                />
                              </div>
                              <div className="kop-block-row">
                                <span>IN2</span>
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
                            </div>
                          )}

                          {blk.kind === 'SCALE_AI' && (
                            <div className="kop-block-body">
                              <div className="kop-block-row">
                                <span>IN</span>
                                <input
                                  value={blk.inAddr ?? 'IW256'}
                                  onChange={(e) =>
                                    updateNetwork(net.id, (cur) => ({
                                      ...cur,
                                      block: { ...blk, inAddr: e.target.value },
                                    }))
                                  }
                                />
                              </div>
                              <div className="kop-block-row">
                                <span>OUT</span>
                                <input
                                  value={blk.outAddr ?? 'MD0'}
                                  onChange={(e) =>
                                    updateNetwork(net.id, (cur) => ({
                                      ...cur,
                                      block: { ...blk, outAddr: e.target.value },
                                    }))
                                  }
                                />
                              </div>
                              <div className="kop-block-row">
                                <span>HI</span>
                                <input
                                  type="number"
                                  value={blk.hiLim ?? 400}
                                  onChange={(e) =>
                                    updateNetwork(net.id, (cur) => ({
                                      ...cur,
                                      block: { ...blk, hiLim: Number(e.target.value) },
                                    }))
                                  }
                                />
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Bobina KOP */}
                        <div className={`kop-node ${coilState}`}>
                          <div className="kop-tag-top" title={coilSym || coilAddr}>
                            {coilSym ? `"${coilSym}"` : '\u00A0'}
                          </div>
                          <div className="kop-addr-top">%{coilAddr}</div>
                          <KopCoilSvg kind={net.coil?.kind ?? 'COIL'} liveState={coilState} />
                          <div className="kop-edit-row">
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
                              <option value="COIL">( )</option>
                              <option value="SET">(S)</option>
                              <option value="RESET">(R)</option>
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
                        </div>

                        <div className={`ladder-rail ${coilState}`} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* VISTA SCL / AWL */}
            {view === 'scl' && (
              <div className="scl-pane">
                <div className="plc-subhead">
                  <strong>
                    <FileCode2 size={13} /> {lbl.ob1Scl} — ORGANIZATION_BLOCK &quot;Main&quot;
                  </strong>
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
                      className="plc-btn-sm"
                      onClick={() => sclFileInputRef.current?.click()}
                    >
                      <Upload size={12} /> Importar .scl / .awl
                    </button>
                    <button
                      type="button"
                      className="plc-btn-sm"
                      onClick={() => setShowAwlBox((v) => !v)}
                    >
                      {showAwlBox ? 'Ocultar pegado AWL' : 'Pegar AWL → SCL'}
                    </button>
                    <button type="button" className="plc-btn-sm" onClick={handleExportScl}>
                      <Download size={12} /> Exportar .scl
                    </button>
                    <button
                      type="button"
                      className="plc-btn-sm"
                      onClick={() => setSclCode(DEFAULT_SCL_PROGRAM)}
                    >
                      Plantilla 4–20 mA
                    </button>
                  </div>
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
                      className="plc-tb-btn primary"
                      onClick={() => {
                        const res = transpileAwlToScl(awlDraft);
                        setSclCode(res.scl);
                        setExecMode('web_scl');
                        setShowAwlBox(false);
                        appendLog(
                          'ok',
                          `AWL convertido a SCL (${res.warnings.length} avisos). Pulsa "Cargar en dispositivo".`
                        );
                      }}
                    >
                      Convertir AWL → SCL ahora
                    </button>
                  </div>
                )}

                <div className="scl-editor-shell">
                  <div className="scl-gutter" aria-hidden="true">
                    {sclLines.map((_, idx) => (
                      <div key={idx}>{idx + 1}</div>
                    ))}
                  </div>
                  <textarea
                    className="scl-editor"
                    value={sclCode}
                    onChange={(e) => setSclCode(e.target.value)}
                    spellCheck={false}
                  />
                </div>
                <div className="si-hint">
                  Soporta{' '}
                  <code>
                    :=, IF/ELSIF/ELSE/END_IF, AND, OR, NOT, T1(IN:=..., PT:=T#2s), TON, TOF, TP, CTU, CTD, FC105, FC106, NORM_X, SCALE_X
                  </code>{' '}
                  y direcciones <code>I0.0, Q0.0, M0.0, IW256, QW256, MD0, DB1.DBW2</code>.
                </div>
              </div>
            )}

            {/* VISTA TABLA DE VARIABLES / SÍMBOLOS */}
            {view === 'tags' && (
              <div className="watch-pane">
                <div className="plc-subhead">
                  <strong>{lbl.tagsTitle}</strong>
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
                      className="plc-btn-sm"
                      onClick={() => tagFileInputRef.current?.click()}
                    >
                      <Upload size={12} /> Importar .csv / .sdf
                    </button>
                  </div>
                </div>

                <div className="plc-tag-add-row">
                  <input
                    value={newTagSymbol}
                    onChange={(e) => setNewTagSymbol(e.target.value)}
                    placeholder="Nombre simbólico (ej. Marcha_Motor)"
                  />
                  <select
                    value={newTagType}
                    onChange={(e) => setNewTagType(e.target.value as PlcTag['dataType'])}
                  >
                    <option value="BOOL">BOOL</option>
                    <option value="INT">INT</option>
                    <option value="REAL">REAL</option>
                  </select>
                  <input
                    value={newTagAddress}
                    onChange={(e) => setNewTagAddress(e.target.value)}
                    placeholder="Dirección (I0.0, Q0.0, IW256)"
                  />
                  <button
                    type="button"
                    className="plc-btn-sm"
                    onClick={() => {
                      const sym = newTagSymbol.trim();
                      const addr = normalizePlcAddress(newTagAddress);
                      if (!sym || !addr) return;
                      setTags((prev) => [...prev, { symbol: sym, address: addr, dataType: newTagType }]);
                      setNewTagSymbol('');
                      appendLog('info', `Variable "${sym}" (%${addr}) agregada a la tabla.`);
                    }}
                  >
                    <Plus size={12} /> Agregar variable
                  </button>
                </div>

                <table className="plc-grid-table">
                  <thead>
                    <tr>
                      <th>Nombre</th>
                      <th>Tipo de datos</th>
                      <th>Dirección</th>
                      <th>Valor en vivo</th>
                      <th style={{ width: 50 }}></th>
                    </tr>
                  </thead>
                  <tbody>
                    {channels.map((ch) => {
                      const addr = normalizePlcAddress(ch.address);
                      return (
                        <tr key={`ch_${ch.id}`} className="hw-origin-row">
                          <td>{ch.symbol || ch.label}</td>
                          <td className="mono">
                            {ch.kind === 'di_24v' || ch.kind === 'do_24v' ? 'BOOL' : 'INT'}
                          </td>
                          <td className="mono">%{addr}</td>
                          <td className="mono">{monitoringOn ? readWatchValue(addr) : '—'}</td>
                          <td className="muted-tag">HW</td>
                        </tr>
                      );
                    })}
                    {tags.map((t, idx) => (
                      <tr key={`${t.symbol}_${idx}`}>
                        <td>
                          <input
                            className="plc-cell-input"
                            value={t.symbol}
                            onChange={(e) =>
                              setTags((prev) =>
                                prev.map((x, i) => (i === idx ? { ...x, symbol: e.target.value } : x))
                              )
                            }
                          />
                        </td>
                        <td className="mono">{t.dataType}</td>
                        <td>
                          <input
                            className="plc-cell-input mono"
                            value={t.address}
                            onChange={(e) =>
                              setTags((prev) =>
                                prev.map((x, i) => (i === idx ? { ...x, address: e.target.value } : x))
                              )
                            }
                          />
                        </td>
                        <td className="mono">{monitoringOn ? readWatchValue(t.address) : '—'}</td>
                        <td>
                          <button
                            type="button"
                            className="plc-icon-del"
                            onClick={() => setTags((prev) => prev.filter((_, i) => i !== idx))}
                            title="Eliminar variable"
                          >
                            <Trash2 size={12} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* VISTA WATCH TABLE / VAT */}
            {view === 'watch' && (
              <div className="watch-pane">
                <div className="plc-subhead">
                  <strong>{lbl.watchTitle}</strong>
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
                      className="plc-btn-sm"
                      onClick={() => tagFileInputRef.current?.click()}
                    >
                      <Upload size={12} /> Importar .csv / .sdf
                    </button>
                    <div className="watch-add-box">
                      <input
                        value={newWatchAddr}
                        onChange={(e) => setNewWatchAddr(e.target.value)}
                        placeholder="Ej. M0.1, MD0"
                      />
                      <button
                        type="button"
                        className="plc-btn-sm"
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
                        className="plc-btn-sm"
                        onClick={() => syncForcedToWorker({}, {})}
                      >
                        Liberar forzados
                      </button>
                    )}
                  </div>
                </div>

                <table className="plc-grid-table">
                  <thead>
                    <tr>
                      <th>Dirección</th>
                      <th>Nombre</th>
                      <th>Valor observado</th>
                      <th>Valor de forzado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {allWatchAddresses.map((addr) => {
                      const sym = symbolByAddr.get(addr) ?? '';
                      const isBool = /^[IQM]\d+\.\d+$/.test(addr);
                      const isWord = /^(IW|QW|MW)\d+$/.test(addr);
                      const isForced = isBool ? addr in forcedBool : addr in forcedNum;

                      return (
                        <tr key={addr}>
                          <td className="mono">%{addr}</td>
                          <td>{sym || '—'}</td>
                          <td className="mono">{monitoringOn ? readWatchValue(addr) : 'Offline'}</td>
                          <td className="watch-force-cell">
                            {isBool && (
                              <>
                                <button
                                  type="button"
                                  className="plc-btn-sm"
                                  onClick={() =>
                                    syncForcedToWorker({ ...forcedBool, [addr]: true }, forcedNum)
                                  }
                                >
                                  Forzar 1
                                </button>
                                <button
                                  type="button"
                                  className="plc-btn-sm"
                                  onClick={() =>
                                    syncForcedToWorker({ ...forcedBool, [addr]: false }, forcedNum)
                                  }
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
                                className="plc-btn-sm active"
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

            {/* VISTA ONLINE Y DIAGNÓSTICO */}
            {view === 'online' && (
              <div className="online-pane">
                <div className="plc-subhead">
                  <strong>{lbl.onlineTitle} — Búfer de diagnóstico y Puente Online</strong>
                </div>

                <div className="plc-diag-cards">
                  <div className="plc-diag-card">
                    <span>Estado operativo</span>
                    <strong>{powered ? (liveRun ? 'RUN' : 'STOP') : 'SIN ALIM. 24V'}</strong>
                  </div>
                  <div className="plc-diag-card">
                    <span>Estación / Perfil</span>
                    <strong>
                      {def.name} (R{bridgeRack}/S{bridgeSlot})
                    </strong>
                  </div>
                  <div className="plc-diag-card">
                    <span>Ciclos ejecutados</span>
                    <strong>{powered ? `Scan #${scanCount}` : '—'}</strong>
                  </div>
                  <div className="plc-diag-card">
                    <span>Fallos HW / Bus</span>
                    <strong>
                      SF: {liveSf ? 'ACTIVO' : 'OK'} · BF: {liveBf ? 'ACTIVO' : 'OK'}
                    </strong>
                  </div>
                </div>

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
                      onClick={() => {
                        plcBridgeManager.disconnect(comp.id);
                        appendLog('info', 'Desconectado del puente Online.');
                      }}
                    >
                      <WifiOff size={14} /> Desconectar Online
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="plc-tb-btn primary"
                      onClick={handleConnectBridge}
                      disabled={bridgeInfo?.connecting}
                    >
                      <Wifi size={14} />{' '}
                      {bridgeInfo?.connecting ? 'Conectando...' : 'Establecer conexión Online'}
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
                      <strong>Establecer conexión Online</strong> para probar todo el enlace en tiempo real.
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
          </main>

          {/* Catálogo lateral de Instrucciones KOP */}
          {view === 'ladder' && showInstrPane && (
            <aside className="plc-instr-pane" aria-label={lbl.instrTitle}>
              <div className="plc-pane-head">
                <Wrench size={13} />
                <span>{lbl.instrTitle}</span>
              </div>
              <div className="plc-instr-scroll">
                <div className="plc-instr-group">Operaciones con bits</div>
                <button
                  type="button"
                  className="plc-instr-item"
                  onClick={() => insertFromCatalog({ type: 'contact', kind: 'NO' })}
                >
                  <code>—| |—</code> Contacto NA
                </button>
                <button
                  type="button"
                  className="plc-instr-item"
                  onClick={() => insertFromCatalog({ type: 'contact', kind: 'NC' })}
                >
                  <code>—|/|—</code> Contacto NC
                </button>
                <button
                  type="button"
                  className="plc-instr-item"
                  onClick={() => insertFromCatalog({ type: 'contact', kind: 'P' })}
                >
                  <code>—|P|—</code> Flanco positivo
                </button>
                <button
                  type="button"
                  className="plc-instr-item"
                  onClick={() => insertFromCatalog({ type: 'contact', kind: 'N' })}
                >
                  <code>—|N|—</code> Flanco negativo
                </button>
                <button
                  type="button"
                  className="plc-instr-item"
                  onClick={() => insertFromCatalog({ type: 'coil', kind: 'COIL' })}
                >
                  <code>—( )—</code> Asignación
                </button>
                <button
                  type="button"
                  className="plc-instr-item"
                  onClick={() => insertFromCatalog({ type: 'coil', kind: 'SET' })}
                >
                  <code>—(S)—</code> Poner a 1 (Set)
                </button>
                <button
                  type="button"
                  className="plc-instr-item"
                  onClick={() => insertFromCatalog({ type: 'coil', kind: 'RESET' })}
                >
                  <code>—(R)—</code> Poner a 0 (Reset)
                </button>

                <div className="plc-instr-group">Temporizadores IEC</div>
                <button
                  type="button"
                  className="plc-instr-item"
                  onClick={() => insertFromCatalog({ type: 'block', kind: 'TON' })}
                >
                  <code>TON</code> Retardo conexión
                </button>
                <button
                  type="button"
                  className="plc-instr-item"
                  onClick={() => insertFromCatalog({ type: 'block', kind: 'TOF' })}
                >
                  <code>TOF</code> Retardo desconex.
                </button>

                <div className="plc-instr-group">Contadores</div>
                <button
                  type="button"
                  className="plc-instr-item"
                  onClick={() => insertFromCatalog({ type: 'block', kind: 'CTU' })}
                >
                  <code>CTU</code> Contador ascendente
                </button>

                <div className="plc-instr-group">Comparación y Analógicas</div>
                <button
                  type="button"
                  className="plc-instr-item"
                  onClick={() => insertFromCatalog({ type: 'block', kind: 'CMP_GT' })}
                >
                  <code>CMP &gt;</code> Mayor que
                </button>
                <button
                  type="button"
                  className="plc-instr-item"
                  onClick={() => insertFromCatalog({ type: 'block', kind: 'CMP_LT' })}
                >
                  <code>CMP &lt;</code> Menor que
                </button>
                <button
                  type="button"
                  className="plc-instr-item"
                  onClick={() => insertFromCatalog({ type: 'block', kind: 'SCALE_AI' })}
                >
                  <code>FC105</code> Escalar 0..27648
                </button>
              </div>
            </aside>
          )}
        </div>

        {/* 4. Ventana de Inspección / Mensajes de Compilación */}
        <div className="plc-inspector-pane">
          <div className="plc-inspector-head">
            <Terminal size={12} />
            <span>{lbl.inspectorTitle}</span>
          </div>
          <div className="plc-inspector-logs">
            {logs.map((entry) => (
              <div key={entry.id} className={`plc-log-row ${entry.level}`}>
                <span className="plc-log-time">[{entry.time}]</span>
                <span>{entry.text}</span>
              </div>
            ))}
          </div>
        </div>

        {/* 5. Barra de estado estilo TIA Portal / STEP 7 */}
        <div className="plc-statusbar">
          <span>CPU: {def.name}</span>
          <span>Rack {bridgeRack} / Slot {bridgeSlot}</span>
          <span>
            Estado: {powered ? (liveRun ? 'RUN' : 'STOP') : 'SIN ALIM. 24 VDC'}
            {powered ? ` · Scan #${scanCount}` : ''}
          </span>
          <span>
            {bridgeInfo?.connected
              ? `Online conectado (${bridgeInfo.latencyMs ?? 0} ms)`
              : execMode === 'online_bridge'
                ? 'Online desconectado'
                : 'Simulador interno activo'}
          </span>
          <div className="plc-statusbar-actions">
            <button type="button" className="plc-btn-sm" onClick={() => setCompId(null)}>
              Cerrar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
