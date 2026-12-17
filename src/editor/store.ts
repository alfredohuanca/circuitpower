/**
 * Estado global de CircuitMay con Zustand + historial ilimitado de Deshacer/Rehacer.
 */

import { create } from 'zustand';
import { runERC } from '../core/erc';
import { getComponentPinPositions, mergeCollinearWire, pointKey } from '../core/geometry';
import {
  createEmptyProject,
  deserializeProject,
  saveProjectToIndexedDB,
} from '../core/serialization';
import type {
  ColorMode,
  ComponentInstance,
  EditorMode,
  ERCMessage,
  GraphicShape,
  IntegrationMethod,
  NetLabel,
  Point,
  Project,
  Rotation,
  ScopeConfig,
  ScopeSample,
  Sheet,
  SimulationFrame,
  TextAnnotation,
  Wire,
} from '../core/types';
import { EXAMPLE_CIRCUITS } from '../examples/examples';
import { buildDefaultParams, getDefinitionById } from '../library/registry';

const MAX_SCOPE_POINTS = 500;
const REALTIME_DT_STEPS = [1e-6, 4e-6, 10e-6, 20e-6, 50e-6, 100e-6, 200e-6, 500e-6, 1e-3];

export interface SheetTimingAnalysis {
  maxFreqHz: number;
  safeRealTimeDt: number;
  safeRealTimeSteps: number;
  hasMcu: boolean;
}

/**
 * Analiza las frecuencias periódicas de la hoja para elegir un dt de Tiempo Real seguro
 * sin aliasing estroboscópico (ej. PWM 5 kHz -> dt <= 4 µs en lugar de 1 ms).
 */
export function analyzeSheetTiming(sheet: Sheet): SheetTimingAnalysis {
  let maxFreqHz = 0;
  let hasMcu = false;

  for (const c of sheet.components) {
    const def = getDefinitionById(c.definitionId);
    if (!def) continue;
    let f = 0;
    switch (def.modelType) {
      case 'vsource_pwm':
        f = Number(c.params.frequency ?? 5000);
        break;
      case 'vsource_ac':
      case 'vsource_3phase':
        f = Number(c.params.frequency ?? 60);
        break;
      case 'clock':
        f = Number(c.params.frequency ?? 1);
        break;
      case 'timer555':
        f = Number(c.params.frequency ?? 1000);
        break;
      case 'industrial_controller':
        f = Number(c.params.pwmFreq ?? 160);
        break;
      case 'mcu_board':
        hasMcu = true;
        break;
      default:
        break;
    }
    if (Number.isFinite(f) && f > maxFreqHz) {
      maxFreqHz = f;
    }
  }

  let safeRealTimeDt: number;
  if (maxFreqHz > 0) {
    const limit = 1 / (25 * maxFreqHz);
    safeRealTimeDt = REALTIME_DT_STEPS[0];
    for (const candidate of REALTIME_DT_STEPS) {
      if (candidate <= limit + 1e-12) {
        safeRealTimeDt = candidate;
      }
    }
  } else {
    safeRealTimeDt = hasMcu ? 500e-6 : 1e-3;
  }

  const safeRealTimeSteps = Math.max(1, Math.min(120, Math.round(0.03 / safeRealTimeDt)));
  return { maxFreqHz, safeRealTimeDt, safeRealTimeSteps, hasMcu };
}

function cloneProject(p: Project): Project {
  return JSON.parse(JSON.stringify(p)) as Project;
}

function getNextRefDes(sheet: Sheet, prefix: string): string {
  const used = new Set(sheet.components.map((c) => c.refDes));
  if (prefix === 'GND' || prefix === 'PE' || prefix === 'VCC') {
    return prefix;
  }
  let n = 1;
  while (used.has(`${prefix}${n}`)) n++;
  return `${prefix}${n}`;
}

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export interface ContextMenuState {
  x: number;
  y: number;
  targetCompId?: string;
  targetWireId?: string;
}

export interface AppState {
  project: Project;
  past: Project[];
  future: Project[];

  // Estado del editor ISIS
  mode: EditorMode;
  selectedDeviceId: string | null;
  placementRotation: Rotation;
  placementMirrorX: boolean;
  placementMirrorY: boolean;
  selectedIds: string[];
  hoveredScopeComponentId: string | null;
  clipboard: { components: ComponentInstance[]; wires: Wire[] } | null;
  viewport: { offsetX: number; offsetY: number; zoom: number };
  cursorGrid: Point;
  pickDialogOpen: boolean;
  propertiesCompId: string | null;
  plcIdeCompId: string | null;
  mcuIdeCompId: string | null;
  datasheetDefId: string | null;
  ercPanelOpen: boolean;
  contextMenu: ContextMenuState | null;
  favorites: string[];
  recentDevices: string[];
  showLeftPanel: boolean;
  showRightPanel: boolean;
  presentationMode: boolean;

  // Estado de simulación Falstad
  running: boolean;
  colorMode: ColorMode;
  simSpeed: number;
  currentSpeed: number;
  dt: number;
  baseDt: number;
  baseSimSpeed: number;
  realTimeMode: boolean;
  prevRealTimeTiming: { dt: number; simSpeed: number } | null;
  integration: IntegrationMethod;
  frame: SimulationFrame | null;
  scopeBuffers: Record<string, ScopeSample[]>;
  ercMessages: ERCMessage[];
  circuitRevision: number; // Incrementa cuando cambia la topología para recargar el worker

  // Acciones
  getActiveSheet: () => Sheet;
  setMode: (mode: EditorMode) => void;
  setSelectedDeviceId: (defId: string | null, keepMode?: boolean) => void;
  rotatePlacement: (delta: 90 | -90) => void;
  mirrorPlacement: (axis: 'x' | 'y') => void;
  setSelectedIds: (ids: string[]) => void;
  setHoveredScopeComponentId: (id: string | null) => void;
  setViewport: (patch: Partial<{ offsetX: number; offsetY: number; zoom: number }>) => void;
  setCursorGrid: (pt: Point) => void;
  setPickDialogOpen: (open: boolean) => void;
  setPropertiesCompId: (id: string | null) => void;
  setPlcIdeCompId: (id: string | null) => void;
  setMcuIdeCompId: (id: string | null) => void;
  setDatasheetDefId: (id: string | null) => void;
  setErcPanelOpen: (open: boolean) => void;
  setContextMenu: (cm: ContextMenuState | null) => void;
  toggleFavorite: (defId: string) => void;
  setShowLeftPanel: (show: boolean) => void;
  toggleLeftPanel: () => void;
  setShowRightPanel: (show: boolean) => void;
  toggleRightPanel: () => void;
  setPresentationMode: (enabled: boolean) => void;
  togglePresentationMode: () => void;

  // Paleta DEVICES
  addDeviceToPalette: (defId: string) => void;
  removeDeviceFromPalette: (defId: string) => void;

  // Edición de esquema (con Undo/Redo)
  placeComponent: (defId: string, x: number, y: number) => ComponentInstance | null;
  moveComponents: (
    moves: Record<string, Point>,
    recordHistory?: boolean,
    wireMoves?: Record<string, Point[]>,
    labelMoves?: Record<string, Point>,
    textMoves?: Record<string, Point>,
    shapeMoves?: Record<string, { x1: number; y1: number; x2: number; y2: number }>
  ) => void;
  updateComponentParams: (compId: string, refDes: string, params: Record<string, number | string | boolean>) => void;
  updateComponentLiveState: (compId: string, patch: Record<string, number | boolean | string>) => void;
  rotateSelected: (delta: 90 | -90) => void;
  mirrorSelected: (axis: 'x' | 'y') => void;
  deleteSelected: () => void;
  copySelected: () => void;
  cutSelected: () => void;
  pasteClipboard: () => void;
  selectAll: () => void;
  addWire: (points: Point[], isBus?: boolean) => void;
  addJunction: (pt: Point) => void;
  addNetLabel: (name: string, pt: Point) => void;
  addTextAnnotation: (text: string, pt: Point) => void;
  addGraphicShape: (shape: Omit<GraphicShape, 'id'>) => void;
  undo: () => void;
  redo: () => void;

  // Configuración y proyecto
  updateSettings: (patch: Partial<Project['settings']>) => void;
  updateMetadata: (patch: Partial<Project['metadata']>) => void;
  newProject: () => void;
  loadProject: (proj: Project, dt?: number, stepsPerFrame?: number) => void;
  loadExample: (exampleId: string) => void;
  importProjectJson: (json: string) => void;

  // Simulación y Scopes
  setRunning: (running: boolean) => void;
  setColorMode: (mode: ColorMode) => void;
  setSimSpeed: (speed: number) => void;
  setCurrentSpeed: (speed: number) => void;
  setDt: (dt: number) => void;
  toggleRealTime: () => void;
  setIntegration: (method: IntegrationMethod) => void;
  ingestFrame: (frame: SimulationFrame) => void;
  clearScopeBuffers: () => void;
  addScopeForComponent: (compId: string) => void;
  removeScope: (scopeId: string) => void;
  updateScope: (scopeId: string, patch: Partial<ScopeConfig>) => void;
  refreshERC: () => void;
}

const initialExample = EXAMPLE_CIRCUITS.find((e) => e.id === 'igbt_half_bridge') ?? EXAMPLE_CIRCUITS[0];
const initialProject = initialExample.build();

export const useAppStore = create<AppState>((set, get) => {
  const commitProject = (mutator: (proj: Project) => void, topologyChanged = true) => {
    const state = get();
    const prevSnapshot = cloneProject(state.project);
    const nextProj = cloneProject(state.project);
    mutator(nextProj);
    const sheet = nextProj.sheets.find((s) => s.id === nextProj.activeSheetId) ?? nextProj.sheets[0];
    const ercMessages = runERC(sheet, getDefinitionById);
    set({
      project: nextProj,
      past: [...state.past.slice(-99), prevSnapshot],
      future: [],
      ercMessages,
      circuitRevision: topologyChanged ? state.circuitRevision + 1 : state.circuitRevision,
    });
    void saveProjectToIndexedDB(nextProj);
  };

  return {
    project: initialProject,
    past: [],
    future: [],

    mode: 'select',
    selectedDeviceId: initialProject.devicesPalette[0] ?? null,
    placementRotation: 0,
    placementMirrorX: false,
    placementMirrorY: false,
    selectedIds: [],
    hoveredScopeComponentId: null,
    clipboard: null,
    viewport: { offsetX: 80, offsetY: 60, zoom: 1.15 },
    cursorGrid: { x: 0, y: 0 },
    pickDialogOpen: false,
    propertiesCompId: null,
    plcIdeCompId: null,
    mcuIdeCompId: null,
    datasheetDefId: null,
    ercPanelOpen: false,
    contextMenu: null,
    favorites: ['res_generic', 'cap_ceramic', 'ind_generic', 'igbt_irg4pc50', 'igbt_half_bridge_mod'],
    recentDevices: ['res_generic', 'cap_ceramic', 'vsrc_dc', 'gnd'],
    showLeftPanel: true,
    showRightPanel: true,
    presentationMode: false,

    running: true,
    colorMode: 'voltage',
    simSpeed: initialExample.stepsPerFrame,
    currentSpeed: 50,
    dt: initialExample.dt,
    baseDt: initialExample.dt,
    baseSimSpeed: initialExample.stepsPerFrame,
    realTimeMode: false,
    prevRealTimeTiming: null,
    integration: 'trapezoidal',
    frame: null,
    scopeBuffers: {},
    ercMessages: runERC(initialProject.sheets[0], getDefinitionById),
    circuitRevision: 1,

    getActiveSheet: () => {
      const { project } = get();
      return project.sheets.find((s) => s.id === project.activeSheetId) ?? project.sheets[0];
    },

    setMode: (mode) =>
      set((s) => ({
        mode,
        contextMenu: null,
        showLeftPanel:
          mode === 'instrument' || mode === 'terminal' || mode === 'generator'
            ? true
            : s.showLeftPanel,
        selectedDeviceId:
          mode === 'instrument' || mode === 'terminal' || mode === 'generator'
            ? null
            : s.selectedDeviceId,
      })),
    setShowLeftPanel: (show) => set({ showLeftPanel: show }),
    toggleLeftPanel: () => set((s) => ({ showLeftPanel: !s.showLeftPanel })),
    setShowRightPanel: (show) => set({ showRightPanel: show }),
    toggleRightPanel: () => set((s) => ({ showRightPanel: !s.showRightPanel })),
    setPresentationMode: (enabled) => set({ presentationMode: enabled, contextMenu: null }),
    togglePresentationMode: () =>
      set((s) => ({ presentationMode: !s.presentationMode, contextMenu: null })),
    setSelectedDeviceId: (defId, keepMode = false) =>
      set((s) => ({
        selectedDeviceId: defId,
        mode: keepMode ? s.mode : defId ? 'component' : 'select',
        placementRotation: 0,
        placementMirrorX: false,
        placementMirrorY: false,
      })),

    rotatePlacement: (delta) =>
      set((s) => ({
        placementRotation: (((s.placementRotation + delta) % 360 + 360) % 360) as Rotation,
      })),

    mirrorPlacement: (axis) =>
      set((s) =>
        axis === 'x'
          ? { placementMirrorX: !s.placementMirrorX }
          : { placementMirrorY: !s.placementMirrorY }
      ),

    setSelectedIds: (ids) => set({ selectedIds: ids }),
    setHoveredScopeComponentId: (id) => set({ hoveredScopeComponentId: id }),
    setViewport: (patch) => set((s) => ({ viewport: { ...s.viewport, ...patch } })),
    setCursorGrid: (pt) => set({ cursorGrid: pt }),
    setPickDialogOpen: (open) => set({ pickDialogOpen: open }),
    setPropertiesCompId: (id) => set({ propertiesCompId: id }),
    setPlcIdeCompId: (id) => set({ plcIdeCompId: id }),
    setMcuIdeCompId: (id) => set({ mcuIdeCompId: id }),
    setDatasheetDefId: (id) => set({ datasheetDefId: id }),
    setErcPanelOpen: (open) => set({ ercPanelOpen: open }),
    setContextMenu: (cm) => set({ contextMenu: cm }),

    toggleFavorite: (defId) =>
      set((s) => ({
        favorites: s.favorites.includes(defId)
          ? s.favorites.filter((id) => id !== defId)
          : [...s.favorites, defId],
      })),

    addDeviceToPalette: (defId) => {
      const def = getDefinitionById(defId);
      if (!def || (def.stage && def.stage > 1)) return;
      const state = get();
      const recent = [defId, ...state.recentDevices.filter((id) => id !== defId)].slice(0, 15);
      if (!state.project.devicesPalette.includes(defId)) {
        commitProject((p) => {
          p.devicesPalette.push(defId);
        }, false);
      }
      set({ recentDevices: recent, selectedDeviceId: defId });
    },

    removeDeviceFromPalette: (defId) => {
      commitProject((p) => {
        p.devicesPalette = p.devicesPalette.filter((id) => id !== defId);
      }, false);
      if (get().selectedDeviceId === defId) {
        set({ selectedDeviceId: get().project.devicesPalette[0] ?? null });
      }
    },

    placeComponent: (defId, x, y) => {
      const def = getDefinitionById(defId);
      if (!def || (def.stage && def.stage > 1)) return null;
      const { placementRotation, placementMirrorX, placementMirrorY, project } = get();
      let created: ComponentInstance | null = null;
      commitProject((p) => {
        const sheet = p.sheets.find((s) => s.id === p.activeSheetId) ?? p.sheets[0];
        const prefix =
          project.settings.designationFormat === 'IEC81346' ? def.iec81346Prefix : def.refPrefix;
        const refDes = getNextRefDes(sheet, prefix);
        created = {
          id: uid('c'),
          definitionId: def.id,
          refDes,
          x: Math.round(x),
          y: Math.round(y),
          rotation: placementRotation,
          mirrorX: placementMirrorX,
          mirrorY: placementMirrorY,
          params: buildDefaultParams(def),
        };
        sheet.components.push(created);
      }, true);
      return created;
    },

    moveComponents: (
      moves,
      recordHistory = true,
      wireMoves,
      labelMoves,
      textMoves,
      shapeMoves
    ) => {
      const applyMoves = (sheet: Sheet) => {
        for (const comp of sheet.components) {
          if (moves[comp.id]) {
            comp.x = Math.round(moves[comp.id].x);
            comp.y = Math.round(moves[comp.id].y);
          }
        }
        if (wireMoves) {
          for (const wire of sheet.wires) {
            if (wireMoves[wire.id]) {
              wire.points = wireMoves[wire.id].map((pt) => ({
                x: Math.round(pt.x),
                y: Math.round(pt.y),
              }));
            }
          }
        }
        if (labelMoves) {
          for (const lbl of sheet.netLabels) {
            if (labelMoves[lbl.id]) {
              lbl.x = Math.round(labelMoves[lbl.id].x);
              lbl.y = Math.round(labelMoves[lbl.id].y);
            }
          }
        }
        if (textMoves) {
          for (const tx of sheet.texts) {
            if (textMoves[tx.id]) {
              tx.x = Math.round(textMoves[tx.id].x);
              tx.y = Math.round(textMoves[tx.id].y);
            }
          }
        }
        if (shapeMoves) {
          for (const sh of sheet.shapes) {
            if (shapeMoves[sh.id]) {
              sh.x1 = Math.round(shapeMoves[sh.id].x1);
              sh.y1 = Math.round(shapeMoves[sh.id].y1);
              sh.x2 = Math.round(shapeMoves[sh.id].x2);
              sh.y2 = Math.round(shapeMoves[sh.id].y2);
            }
          }
        }
      };

      if (recordHistory) {
        commitProject((p) => {
          const sheet = p.sheets.find((s) => s.id === p.activeSheetId) ?? p.sheets[0];
          applyMoves(sheet);
        }, true);
      } else {
        set((s) => {
          const next = cloneProject(s.project);
          const sheet = next.sheets.find((sh) => sh.id === next.activeSheetId) ?? next.sheets[0];
          applyMoves(sheet);
          return { project: next };
        });
      }
    },

    updateComponentParams: (compId, refDes, params) => {
      commitProject((p) => {
        const sheet = p.sheets.find((s) => s.id === p.activeSheetId) ?? p.sheets[0];
        const comp = sheet.components.find((c) => c.id === compId);
        if (comp) {
          comp.refDes = refDes.trim() || comp.refDes;
          comp.params = { ...comp.params, ...params };
        }
      }, true);
    },

    updateComponentLiveState: (compId, patch) => {
      set((s) => {
        const next = cloneProject(s.project);
        const sheet = next.sheets.find((sh) => sh.id === next.activeSheetId) ?? next.sheets[0];
        const comp = sheet.components.find((c) => c.id === compId);
        if (comp) {
          comp.liveState = { ...(comp.liveState ?? {}), ...patch };
        }
        return { project: next };
      });
    },

    rotateSelected: (delta) => {
      const { selectedIds, mode } = get();
      if (mode === 'component' || selectedIds.length === 0) {
        get().rotatePlacement(delta);
        return;
      }
      commitProject((p) => {
        const sheet = p.sheets.find((s) => s.id === p.activeSheetId) ?? p.sheets[0];
        for (const comp of sheet.components) {
          if (selectedIds.includes(comp.id)) {
            comp.rotation = (((comp.rotation + delta) % 360 + 360) % 360) as Rotation;
          }
        }
      }, true);
    },

    mirrorSelected: (axis) => {
      const { selectedIds, mode } = get();
      if (mode === 'component' || selectedIds.length === 0) {
        get().mirrorPlacement(axis);
        return;
      }
      commitProject((p) => {
        const sheet = p.sheets.find((s) => s.id === p.activeSheetId) ?? p.sheets[0];
        for (const comp of sheet.components) {
          if (selectedIds.includes(comp.id)) {
            if (axis === 'x') comp.mirrorX = !comp.mirrorX;
            else comp.mirrorY = !comp.mirrorY;
          }
        }
      }, true);
    },

    deleteSelected: () => {
      const { selectedIds } = get();
      if (selectedIds.length === 0) return;
      commitProject((p) => {
        const sheet = p.sheets.find((s) => s.id === p.activeSheetId) ?? p.sheets[0];
        sheet.components = sheet.components.filter((c) => !selectedIds.includes(c.id));
        sheet.wires = sheet.wires.filter((w) => !selectedIds.includes(w.id));
        sheet.netLabels = sheet.netLabels.filter((l) => !selectedIds.includes(l.id));
        sheet.texts = sheet.texts.filter((t) => !selectedIds.includes(t.id));
        sheet.shapes = sheet.shapes.filter((sh) => !selectedIds.includes(sh.id));
        p.scopes = p.scopes.filter((sc) => !selectedIds.includes(sc.componentId));
      }, true);
      set({ selectedIds: [] });
    },

    copySelected: () => {
      const { selectedIds } = get();
      const sheet = get().getActiveSheet();
      const components = sheet.components
        .filter((c) => selectedIds.includes(c.id))
        .map((c) => JSON.parse(JSON.stringify(c)) as ComponentInstance);
      const wires = sheet.wires
        .filter((w) => selectedIds.includes(w.id))
        .map((w) => JSON.parse(JSON.stringify(w)) as Wire);
      if (components.length > 0 || wires.length > 0) {
        set({ clipboard: { components, wires } });
      }
    },

    cutSelected: () => {
      get().copySelected();
      get().deleteSelected();
    },

    pasteClipboard: () => {
      const { clipboard } = get();
      if (!clipboard) return;
      const newIds: string[] = [];
      commitProject((p) => {
        const sheet = p.sheets.find((s) => s.id === p.activeSheetId) ?? p.sheets[0];
        for (const comp of clipboard.components) {
          const def = getDefinitionById(comp.definitionId);
          const prefix = def?.refPrefix ?? 'U';
          const clone: ComponentInstance = {
            ...JSON.parse(JSON.stringify(comp)),
            id: uid('c'),
            refDes: getNextRefDes(sheet, prefix),
            x: comp.x + 2,
            y: comp.y + 2,
          };
          sheet.components.push(clone);
          newIds.push(clone.id);
        }
        for (const wire of clipboard.wires) {
          const clone: Wire = {
            ...JSON.parse(JSON.stringify(wire)),
            id: uid('w'),
            points: wire.points.map((pt) => ({ x: pt.x + 2, y: pt.y + 2 })),
          };
          sheet.wires.push(clone);
          newIds.push(clone.id);
        }
      }, true);
      set({ selectedIds: newIds });
    },

    selectAll: () => {
      const sheet = get().getActiveSheet();
      set({
        selectedIds: [
          ...sheet.components.map((c) => c.id),
          ...sheet.wires.map((w) => w.id),
          ...sheet.netLabels.map((l) => l.id),
        ],
      });
    },

    addWire: (points, isBus = false) => {
      if (points.length < 2) return;
      commitProject((p) => {
        const sheet = p.sheets.find((s) => s.id === p.activeSheetId) ?? p.sheets[0];
        const protectedKeys = new Set<string>();
        for (const c of sheet.components) {
          const def = getDefinitionById(c.definitionId);
          if (!def) continue;
          for (const pinPt of getComponentPinPositions(c, def)) {
            protectedKeys.add(pointKey(pinPt));
          }
        }
        for (const j of sheet.junctions) protectedKeys.add(pointKey(j));
        for (const lbl of sheet.netLabels) protectedKeys.add(pointKey(lbl));
        sheet.wires = mergeCollinearWire(sheet.wires, points, isBus, uid('w'), protectedKeys);
      }, true);
    },

    addJunction: (pt) => {
      commitProject((p) => {
        const sheet = p.sheets.find((s) => s.id === p.activeSheetId) ?? p.sheets[0];
        sheet.junctions.push({ x: Math.round(pt.x), y: Math.round(pt.y) });
      }, true);
    },

    addNetLabel: (name, pt) => {
      if (!name.trim()) return;
      commitProject((p) => {
        const sheet = p.sheets.find((s) => s.id === p.activeSheetId) ?? p.sheets[0];
        const label: NetLabel = {
          id: uid('nl'),
          name: name.trim(),
          x: Math.round(pt.x),
          y: Math.round(pt.y),
        };
        sheet.netLabels.push(label);
      }, true);
    },

    addTextAnnotation: (text, pt) => {
      if (!text.trim()) return;
      commitProject((p) => {
        const sheet = p.sheets.find((s) => s.id === p.activeSheetId) ?? p.sheets[0];
        const ann: TextAnnotation = {
          id: uid('tx'),
          text: text.trim(),
          x: Math.round(pt.x),
          y: Math.round(pt.y),
        };
        sheet.texts.push(ann);
      }, false);
    },

    addGraphicShape: (shape) => {
      commitProject((p) => {
        const sheet = p.sheets.find((s) => s.id === p.activeSheetId) ?? p.sheets[0];
        sheet.shapes.push({ id: uid('sh'), ...shape });
      }, false);
    },

    undo: () => {
      const { past, project, future } = get();
      if (past.length === 0) return;
      const prev = past[past.length - 1];
      const sheet = prev.sheets.find((s) => s.id === prev.activeSheetId) ?? prev.sheets[0];
      set({
        project: prev,
        past: past.slice(0, -1),
        future: [cloneProject(project), ...future.slice(0, 99)],
        selectedIds: [],
        ercMessages: runERC(sheet, getDefinitionById),
        circuitRevision: get().circuitRevision + 1,
      });
    },

    redo: () => {
      const { past, project, future } = get();
      if (future.length === 0) return;
      const next = future[0];
      const sheet = next.sheets.find((s) => s.id === next.activeSheetId) ?? next.sheets[0];
      set({
        project: next,
        past: [...past, cloneProject(project)],
        future: future.slice(1),
        selectedIds: [],
        ercMessages: runERC(sheet, getDefinitionById),
        circuitRevision: get().circuitRevision + 1,
      });
    },

    updateSettings: (patch) => {
      commitProject((p) => {
        p.settings = { ...p.settings, ...patch };
      }, false);
      if (patch.theme && typeof document !== 'undefined') {
        document.body.className = patch.theme === 'light' ? 'theme-light' : 'theme-dark';
      }
    },

    updateMetadata: (patch) => {
      commitProject((p) => {
        p.metadata = { ...p.metadata, ...patch };
      }, false);
    },

    newProject: () => {
      const proj = createEmptyProject();
      set({
        project: proj,
        past: [],
        future: [],
        selectedIds: [],
        scopeBuffers: {},
        frame: null,
        realTimeMode: false,
        prevRealTimeTiming: null,
        ercMessages: [],
        circuitRevision: get().circuitRevision + 1,
      });
    },

    loadProject: (proj, dt, stepsPerFrame) => {
      const sheet = proj.sheets.find((s) => s.id === proj.activeSheetId) ?? proj.sheets[0];
      const nextDt = dt ?? get().dt;
      const nextSpeed = stepsPerFrame ?? get().simSpeed;
      set({
        project: cloneProject(proj),
        past: [],
        future: [],
        selectedIds: [],
        scopeBuffers: {},
        frame: null,
        dt: nextDt,
        simSpeed: nextSpeed,
        baseDt: nextDt,
        baseSimSpeed: nextSpeed,
        realTimeMode: false,
        prevRealTimeTiming: null,
        ercMessages: runERC(sheet, getDefinitionById),
        circuitRevision: get().circuitRevision + 1,
      });
    },

    loadExample: (exampleId) => {
      const ex = EXAMPLE_CIRCUITS.find((e) => e.id === exampleId);
      if (!ex) return;
      get().loadProject(ex.build(), ex.dt, ex.stepsPerFrame);
      set({ running: true });
    },

    importProjectJson: (json) => {
      const proj = deserializeProject(json);
      get().loadProject(proj);
    },

    setRunning: (running) => set({ running }),
    setColorMode: (colorMode) => set({ colorMode }),
    setSimSpeed: (simSpeed) => set({ simSpeed, realTimeMode: false }),
    setCurrentSpeed: (currentSpeed) => set({ currentSpeed }),
    setDt: (dt) => set({ dt, realTimeMode: false }),
    toggleRealTime: () => {
      const s = get();
      if (s.realTimeMode) {
        const target = s.prevRealTimeTiming ?? { dt: s.baseDt, simSpeed: s.baseSimSpeed };
        set({
          dt: target.dt,
          simSpeed: target.simSpeed,
          realTimeMode: false,
          prevRealTimeTiming: null,
          scopeBuffers: {},
        });
      } else {
        const cfg = analyzeSheetTiming(s.getActiveSheet());
        set({
          prevRealTimeTiming: { dt: s.dt, simSpeed: s.simSpeed },
          dt: cfg.safeRealTimeDt,
          simSpeed: cfg.safeRealTimeSteps,
          realTimeMode: true,
          scopeBuffers: {},
        });
      }
    },
    setIntegration: (integration) => set({ integration }),

    ingestFrame: (frame) => {
      set((s) => {
        const nextBuffers = { ...s.scopeBuffers };
        for (const [compId, samples] of Object.entries(frame.scopeSamples)) {
          if (samples.length === 0) continue;
          const prev = nextBuffers[compId] ?? [];
          const merged = prev.concat(samples);
          nextBuffers[compId] =
            merged.length > MAX_SCOPE_POINTS ? merged.slice(merged.length - MAX_SCOPE_POINTS) : merged;
        }
        return { frame, scopeBuffers: nextBuffers };
      });
    },

    clearScopeBuffers: () => set({ scopeBuffers: {} }),

    addScopeForComponent: (compId) => {
      const sheet = get().getActiveSheet();
      const comp = sheet.components.find((c) => c.id === compId);
      if (!comp) return;
      if (get().project.scopes.length >= 4) return;
      const def = getDefinitionById(comp.definitionId);
      commitProject((p) => {
        p.scopes.push({
          id: uid('sc'),
          title: `${comp.refDes} (${def?.name ?? ''})`,
          componentId: compId,
          showVoltage: true,
          showCurrent: true,
          xyMode: false,
          autoScale: true,
          vScale: 5,
          iScale: 0.1,
          timeWindowMs: 20,
        });
      }, false);
    },

    removeScope: (scopeId) => {
      commitProject((p) => {
        p.scopes = p.scopes.filter((sc) => sc.id !== scopeId);
      }, false);
    },

    updateScope: (scopeId, patch) => {
      commitProject((p) => {
        const sc = p.scopes.find((item) => item.id === scopeId);
        if (sc) Object.assign(sc, patch);
      }, false);
    },

    refreshERC: () => {
      const sheet = get().getActiveSheet();
      set({ ercMessages: runERC(sheet, getDefinitionById) });
    },
  };
});
