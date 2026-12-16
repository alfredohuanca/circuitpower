/**
 * Lienzo principal interactivo Canvas 2D (Editor de esquemas ISIS + animación Falstad en vivo).
 */

import React, { useCallback, useEffect, useRef } from 'react';
import { getControllerLayout } from '../core/controllerLayout';
import { getMcuBoardSpec } from '../mcu/boards';
import { getPlcLayout } from '../plc/layout';
import {
  distanceToSegment,
  getComponentPinPositions,
  isPointOnSegment,
  pointKey,
  routeOrthogonalWire,
  simplifyPolyline,
} from '../core/geometry';
import type { ComponentInstance, Point } from '../core/types';
import { useAppStore } from '../editor/store';
import type { SimController } from '../engine/useSimulationWorker';
import { getDefinitionById } from '../library/registry';
import { renderSchematicCanvas } from '../render/canvasRenderer';

interface Props {
  simCtrl: SimController;
  canvasRef: React.MutableRefObject<HTMLCanvasElement | null>;
}

export const SchematicCanvas: React.FC<Props> = ({ simCtrl, canvasRef }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sizeRef = useRef({ w: 960, h: 560 });

  const project = useAppStore((s) => s.project);
  const sheet = useAppStore((s) => s.getActiveSheet());
  const mode = useAppStore((s) => s.mode);
  const selectedDeviceId = useAppStore((s) => s.selectedDeviceId);
  const placementRotation = useAppStore((s) => s.placementRotation);
  const placementMirrorX = useAppStore((s) => s.placementMirrorX);
  const placementMirrorY = useAppStore((s) => s.placementMirrorY);
  const selectedIds = useAppStore((s) => s.selectedIds);
  const hoveredScopeCompId = useAppStore((s) => s.hoveredScopeComponentId);
  const viewport = useAppStore((s) => s.viewport);
  const cursorGrid = useAppStore((s) => s.cursorGrid);
  const contextMenu = useAppStore((s) => s.contextMenu);
  const presentationMode = useAppStore((s) => s.presentationMode);

  const setMode = useAppStore((s) => s.setMode);
  const setSelectedIds = useAppStore((s) => s.setSelectedIds);
  const setViewport = useAppStore((s) => s.setViewport);
  const setCursorGrid = useAppStore((s) => s.setCursorGrid);
  const setPropertiesCompId = useAppStore((s) => s.setPropertiesCompId);
  const setContextMenu = useAppStore((s) => s.setContextMenu);
  const placeComponent = useAppStore((s) => s.placeComponent);
  const moveComponents = useAppStore((s) => s.moveComponents);
  const addWire = useAppStore((s) => s.addWire);
  const addJunction = useAppStore((s) => s.addJunction);
  const addNetLabel = useAppStore((s) => s.addNetLabel);
  const addTextAnnotation = useAppStore((s) => s.addTextAnnotation);
  const addGraphicShape = useAppStore((s) => s.addGraphicShape);
  const addScopeForComponent = useAppStore((s) => s.addScopeForComponent);
  const rotateSelected = useAppStore((s) => s.rotateSelected);
  const mirrorSelected = useAppStore((s) => s.mirrorSelected);
  const deleteSelected = useAppStore((s) => s.deleteSelected);

  // Estado local de interacción (no requiere re-render React por cada píxel)
  const wirePointsRef = useRef<Point[]>([]);
  const wireHorizFirstRef = useRef(true);
  const wireDraftRef = useRef<Point[]>([]);
  const shapeStartRef = useRef<Point | null>(null);
  const panningRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const draggingCompRef = useRef<{
    startGrid: Point;
    origPositions: Record<string, Point>;
    origWires: Record<string, Point[]>;
    origLabels: Record<string, Point>;
    origTexts: Record<string, Point>;
    origShapes: Record<string, { x1: number; y1: number; x2: number; y2: number }>;
    moved: boolean;
  } | null>(null);
  const selectionBoxRef = useRef<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const spacePressedRef = useRef(false);
  const phaseRef = useRef(0);
  const wireSegmentPhasesRef = useRef<Map<string, number>>(new Map());

  // ResizeObserver sobre el viewport exclusivo del canvas (sin incluir la barra de estado)
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const syncSize = (w: number, h: number) => {
      sizeRef.current = {
        w: Math.max(200, Math.round(w)),
        h: Math.max(200, Math.round(h)),
      };
    };
    syncSize(el.clientWidth, el.clientHeight);
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        syncSize(entry.contentRect.width, entry.contentRect.height);
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Limpiar borradores de cable o forma al cambiar de herramienta
  useEffect(() => {
    if (mode !== 'wire' && mode !== 'bus') {
      wirePointsRef.current = [];
      wireDraftRef.current = [];
    }
    if (mode !== 'shapeLine' && mode !== 'shapeBox' && mode !== 'shapeCircle') {
      shapeStartRef.current = null;
    }
  }, [mode]);

  // Bucle de renderizado 60fps para animación fluida de puntos amarillos Falstad
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();

    const loop = (ts: number) => {
      const dtSec = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;

      const state = useAppStore.getState();
      const activeSheet = state.getActiveSheet();
      if (state.running && state.frame && state.currentSpeed > 0) {
        phaseRef.current += dtSec * 45;
        const speedMult = dtSec * 45 * (state.currentSpeed / 50);
        const phases = wireSegmentPhasesRef.current;
        for (const wire of activeSheet.wires) {
          const segs = state.frame.wireSegmentCurrents?.[wire.id];
          const fallbackI = state.frame.wireCurrents[wire.id] ?? 0;
          for (let i = 0; i < wire.points.length - 1; i++) {
            const iSeg = segs ? segs[i] : fallbackI;
            if (Math.abs(iSeg) > 1e-4) {
              const key = `${wire.id}:${i}`;
              const vScale = Math.sign(iSeg) * Math.min(3.0, Math.pow(Math.abs(iSeg) * 18, 0.42));
              phases.set(key, (phases.get(key) ?? 0) + speedMult * vScale);
            }
          }
        }
      }

      const canvas = canvasRef.current;
      if (canvas) {
        const dpr = Math.max(1, window.devicePixelRatio || 1);
        const cssW = sizeRef.current.w;
        const cssH = sizeRef.current.h;
        const backingW = Math.round(cssW * dpr);
        const backingH = Math.round(cssH * dpr);
        if (canvas.width !== backingW || canvas.height !== backingH) {
          canvas.width = backingW;
          canvas.height = backingH;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          const isPlaceMode =
            state.mode === 'component' ||
            state.mode === 'instrument' ||
            state.mode === 'terminal' ||
            state.mode === 'generator' ||
            state.mode === 'probeV' ||
            state.mode === 'probeI';
          const selDef =
            isPlaceMode && state.selectedDeviceId
              ? getDefinitionById(state.selectedDeviceId)
              : undefined;

          renderSchematicCanvas(ctx, cssW, cssH, {
            project: state.project,
            sheet: activeSheet,
            frame: state.frame,
            colorMode: state.colorMode,
            selectedIds: state.selectedIds,
            hoveredScopeCompId: state.hoveredScopeComponentId,
            viewport: state.viewport,
            currentPhase: phaseRef.current,
            wireSegmentPhases: wireSegmentPhasesRef.current,
            currentSpeed: state.currentSpeed,
            wireDraft: wireDraftRef.current,
            ghostComponent: selDef
              ? {
                  def: selDef,
                  x: state.cursorGrid.x,
                  y: state.cursorGrid.y,
                  rotation: state.placementRotation,
                  mirrorX: state.placementMirrorX,
                  mirrorY: state.placementMirrorY,
                }
              : null,
            selectionBox: selectionBoxRef.current,
          });
        }
      }
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [canvasRef]);

  // Conversión pantalla -> rejilla
  const screenToGrid = useCallback(
    (clientX: number, clientY: number): Point => {
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return { x: 0, y: 0 };
      const u = project.settings.gridSpacingPx;
      const gx = (clientX - rect.left - viewport.offsetX) / (viewport.zoom * u);
      const gy = (clientY - rect.top - viewport.offsetY) / (viewport.zoom * u);
      return { x: gx, y: gy };
    },
    [canvasRef, project.settings.gridSpacingPx, viewport]
  );

  // Hit-testing simple y rápido de componentes y cables
  const hitTestComponent = useCallback(
    (pt: Point): ComponentInstance | null => {
      for (let i = sheet.components.length - 1; i >= 0; i--) {
        const c = sheet.components[i];
        const def = getDefinitionById(c.definitionId);
        if (def?.symbolId === 'industrial_controller') {
          const layout = getControllerLayout(c.params);
          if (Math.abs(pt.x - c.x) <= 4.3 && Math.abs(pt.y - c.y) <= layout.boxHalfH + 0.2) return c;
          continue;
        }
        if (def?.symbolId === 'plc_modular') {
          const layout = getPlcLayout(c.params, def.fixedParams);
          if (Math.abs(pt.x - c.x) <= 5.3 && Math.abs(pt.y - c.y) <= layout.boxHalfH + 0.2) return c;
          continue;
        }
        if (def?.symbolId === 'mcu_board') {
          const spec = getMcuBoardSpec(def.id);
          const halfW = spec ? spec.boxHalfW : 4;
          const halfH = spec ? spec.boxHalfH : 6;
          if (Math.abs(pt.x - c.x) <= halfW + 0.3 && Math.abs(pt.y - c.y) <= halfH + 0.2) return c;
          continue;
        }
        const radius =
          def &&
          (def.pins.length > 6 ||
            def.symbolId === 'sensor_temp_4_20ma' ||
            def.symbolId === 'sensor_fuel_0_10v' ||
            def.symbolId === 'sensor_prox_3w' ||
            def.symbolId === 'sensor_level_3w' ||
            def.symbolId === 'rocker_switch' ||
            def.symbolId === 'relay_dpdt' ||
            def.symbolId === 'dcdc_converter' ||
            def.symbolId === 'sensor_volt' ||
            def.symbolId === 'valve_prop' ||
            def.symbolId === 'valve_onoff')
            ? def.symbolId === 'rocker_switch'
              ? 4.6
              : def.pins.length > 6
                ? 3.5
                : 2.5
            : 1.7;
        if (Math.abs(pt.x - c.x) <= radius && Math.abs(pt.y - c.y) <= radius) {
          return c;
        }
      }
      return null;
    },
    [sheet.components]
  );

  const hitTestWire = useCallback(
    (pt: Point): string | null => {
      for (const w of sheet.wires) {
        for (let i = 0; i < w.points.length - 1; i++) {
          if (distanceToSegment(pt, w.points[i], w.points[i + 1]) < 0.45) {
            return w.id;
          }
        }
      }
      return null;
    },
    [sheet.wires]
  );

  // Atajos de teclado globales estilo ISIS
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.code === 'Space') {
        spacePressedRef.current = true;
        return;
      }

      const st = useAppStore.getState();
      if (
        st.pickDialogOpen ||
        st.propertiesCompId ||
        st.plcIdeCompId ||
        st.mcuIdeCompId ||
        st.datasheetDefId
      ) {
        return;
      }

      if (e.ctrlKey || e.metaKey) {
        const k = e.key.toLowerCase();
        if (k === 'z') {
          e.preventDefault();
          st.undo();
        } else if (k === 'y') {
          e.preventDefault();
          st.redo();
        } else if (k === 'c') {
          e.preventDefault();
          st.copySelected();
        } else if (k === 'x') {
          e.preventDefault();
          st.cutSelected();
        } else if (k === 'v') {
          e.preventDefault();
          st.pasteClipboard();
        } else if (k === 'a') {
          e.preventDefault();
          st.selectAll();
        } else if (e.key === '+' || e.key === '=' || e.key === '-') {
          e.preventDefault();
          const canvas = canvasRef.current;
          const rect = canvas?.getBoundingClientRect();
          const cx = rect ? rect.width / 2 : 300;
          const cy = rect ? rect.height / 2 : 200;
          const vp = st.viewport;
          const factor = e.key === '-' ? 0.89 : 1.12;
          const nextZoom = Math.max(0.25, Math.min(4.0, vp.zoom * factor));
          const ratio = nextZoom / vp.zoom;
          st.setViewport({
            zoom: nextZoom,
            offsetX: cx - (cx - vp.offsetX) * ratio,
            offsetY: cy - (cy - vp.offsetY) * ratio,
          });
        }
        return;
      }

      switch (e.key.toLowerCase()) {
        case 'p':
          e.preventDefault();
          st.setPickDialogOpen(true);
          break;
        case 'r':
        case '+':
          e.preventDefault();
          st.rotateSelected(90);
          break;
        case '-':
          e.preventDefault();
          st.rotateSelected(-90);
          break;
        case 'x':
          e.preventDefault();
          st.mirrorSelected('x');
          break;
        case 'y':
          e.preventDefault();
          st.mirrorSelected('y');
          break;
        case 'w':
          st.setMode('wire');
          break;
        case 'j':
          st.setMode('junction');
          break;
        case 'l':
          st.setMode('netLabel');
          break;
        case 't':
          st.setMode('text');
          break;
        case 'tab':
          if ((st.mode === 'wire' || st.mode === 'bus') && wirePointsRef.current.length > 0) {
            e.preventDefault();
            wireHorizFirstRef.current = !wireHorizFirstRef.current;
            const lastPt = wirePointsRef.current[wirePointsRef.current.length - 1];
            const routed = routeOrthogonalWire(lastPt, st.cursorGrid, wireHorizFirstRef.current);
            wireDraftRef.current = simplifyPolyline([
              ...wirePointsRef.current.slice(0, -1),
              ...routed,
            ]);
          }
          break;
        case 'escape':
          if (st.presentationMode) {
            e.preventDefault();
            st.setPresentationMode(false);
            break;
          }
          wirePointsRef.current = [];
          wireDraftRef.current = [];
          shapeStartRef.current = null;
          st.setMode('select');
          st.setContextMenu(null);
          break;
        case 'delete':
        case 'backspace':
          if (!st.presentationMode) st.deleteSelected();
          break;
        case 'f8':
          e.preventDefault();
          st.setViewport({ offsetX: 80, offsetY: 60, zoom: 1.15 });
          break;
        case 'f9':
          e.preventDefault();
          st.togglePresentationMode();
          break;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') spacePressedRef.current = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    setContextMenu(null);
    const pt = screenToGrid(e.clientX, e.clientY);
    const snap = { x: Math.round(pt.x), y: Math.round(pt.y) };

    // Pan con botón central o Espacio+clic izquierdo
    if (e.button === 1 || (e.button === 0 && spacePressedRef.current)) {
      panningRef.current = {
        startX: e.clientX,
        startY: e.clientY,
        origX: viewport.offsetX,
        origY: viewport.offsetY,
      };
      return;
    }

    if (e.button !== 0) return;

    // Modo colocación de componente / instrumento / terminal / generador (múltiples copias hasta Esc)
    const isPlaceMode =
      mode === 'component' ||
      mode === 'instrument' ||
      mode === 'terminal' ||
      mode === 'generator' ||
      mode === 'probeV' ||
      mode === 'probeI';
    if (isPlaceMode && selectedDeviceId) {
      placeComponent(selectedDeviceId, snap.x, snap.y);
      return;
    }

    // Modo Cable / Bus ortogonal continuo estilo Proteus (Tab alterna esquina L, clic derecho/doble clic finaliza)
    if (mode === 'wire' || mode === 'bus') {
      const isTerminationTarget = (target: Point): boolean => {
        const tKey = pointKey(target);
        for (const c of sheet.components) {
          const def = getDefinitionById(c.definitionId);
          if (!def) continue;
          for (const pinPt of getComponentPinPositions(c, def)) {
            if (pointKey(pinPt) === tKey) return true;
          }
        }
        for (const j of sheet.junctions) {
          if (pointKey(j) === tKey) return true;
        }
        for (const lbl of sheet.netLabels) {
          if (pointKey(lbl) === tKey) return true;
        }
        for (const w of sheet.wires) {
          for (let i = 0; i < w.points.length - 1; i++) {
            if (isPointOnSegment(target, w.points[i], w.points[i + 1], true)) return true;
          }
        }
        return false;
      };

      if (wirePointsRef.current.length === 0) {
        wirePointsRef.current = [snap];
        wireDraftRef.current = [snap, snap];
      } else {
        const lastPt = wirePointsRef.current[wirePointsRef.current.length - 1];
        if (lastPt.x === snap.x && lastPt.y === snap.y) {
          if (wirePointsRef.current.length >= 2) {
            addWire(simplifyPolyline(wirePointsRef.current), mode === 'bus');
          }
          wirePointsRef.current = [];
          wireDraftRef.current = [];
        } else {
          const routed = routeOrthogonalWire(lastPt, snap, wireHorizFirstRef.current);
          const nextPts = simplifyPolyline([
            ...wirePointsRef.current.slice(0, -1),
            ...routed,
          ]);
          if (isTerminationTarget(snap)) {
            if (nextPts.length >= 2) addWire(nextPts, mode === 'bus');
            wirePointsRef.current = [];
            wireDraftRef.current = [];
          } else {
            wirePointsRef.current = nextPts;
            wireDraftRef.current = nextPts;
          }
        }
      }
      return;
    }

    if (mode === 'junction') {
      addJunction(snap);
      return;
    }

    if (mode === 'netLabel') {
      const name = prompt('Nombre de etiqueta de red (ej. VCC, PWM_H, OUT):', 'NET1');
      if (name) addNetLabel(name, snap);
      return;
    }

    if (mode === 'text') {
      const txt = prompt('Texto de anotación:', 'Etapa de potencia');
      if (txt) addTextAnnotation(txt, snap);
      return;
    }

    if (mode === 'shapeLine' || mode === 'shapeBox' || mode === 'shapeCircle') {
      if (!shapeStartRef.current) {
        shapeStartRef.current = snap;
      } else {
        const kind = mode === 'shapeLine' ? 'line' : mode === 'shapeBox' ? 'box' : 'circle';
        addGraphicShape({
          kind,
          x1: shapeStartRef.current.x,
          y1: shapeStartRef.current.y,
          x2: snap.x,
          y2: snap.y,
        });
        shapeStartRef.current = null;
      }
      return;
    }

    // Modo Selección
    const hitComp = hitTestComponent(pt);
    if (hitComp) {
      const def = getDefinitionById(hitComp.definitionId);
      // Interacción en vivo con interruptores, pulsadores y entradas lógicas
      if (
        def &&
        (def.modelType === 'switch_spst' || def.modelType === 'pushbutton') &&
        !e.ctrlKey &&
        !e.shiftKey
      ) {
        const cur = Boolean(hitComp.liveState?.closed ?? hitComp.params.closed ?? false);
        simCtrl.sendLiveState(hitComp.id, { closed: !cur });
      } else if (def && def.modelType === 'switch_spdt' && !e.ctrlKey) {
        const cur = Boolean(hitComp.liveState?.position ?? hitComp.params.position ?? false);
        simCtrl.sendLiveState(hitComp.id, { position: !cur });
      } else if (def && def.modelType === 'logic_input' && !e.ctrlKey) {
        const cur = Boolean(hitComp.liveState?.state ?? hitComp.params.state ?? false);
        simCtrl.sendLiveState(hitComp.id, { state: !cur });
      } else if (def && def.modelType === 'sensor_prox_3w' && !e.ctrlKey && !e.shiftKey) {
        const cur = Boolean(hitComp.liveState?.active ?? hitComp.params.active ?? false);
        simCtrl.sendLiveState(hitComp.id, { active: !cur });
      } else if (
        def &&
        def.modelType === 'sensor_switch_2w' &&
        def.fixedParams?.switchMode === 'binary' &&
        !e.ctrlKey &&
        !e.shiftKey
      ) {
        const cur = Boolean(hitComp.liveState?.closed ?? hitComp.params.closed ?? false);
        simCtrl.sendLiveState(hitComp.id, { closed: !cur });
      } else if (def && def.modelType === 'rocker_switch' && !e.ctrlKey && !e.shiftKey) {
        const variant = String(def.fixedParams?.rockerVariant ?? '1p_onoff');
        const cur = Number(hitComp.liveState?.pos ?? hitComp.params.pos ?? 0);
        const nextPos =
          variant === '2w_mom' || variant === 'wiper_dpdt'
            ? cur === 0
              ? 1
              : cur === 1
                ? -1
                : 0
            : cur === 0
              ? 1
              : 0;
        simCtrl.sendLiveState(hitComp.id, { pos: nextPos });
      }

      const startDrag = (sel: string[]) => {
        const origPositions: Record<string, Point> = {};
        const origWires: Record<string, Point[]> = {};
        const origLabels: Record<string, Point> = {};
        const origTexts: Record<string, Point> = {};
        const origShapes: Record<string, { x1: number; y1: number; x2: number; y2: number }> = {};
        for (const c of sheet.components) {
          if (sel.includes(c.id)) origPositions[c.id] = { x: c.x, y: c.y };
        }
        for (const w of sheet.wires) {
          if (sel.includes(w.id)) origWires[w.id] = w.points.map((p) => ({ x: p.x, y: p.y }));
        }
        for (const l of sheet.netLabels) {
          if (sel.includes(l.id)) origLabels[l.id] = { x: l.x, y: l.y };
        }
        for (const t of sheet.texts) {
          if (sel.includes(t.id)) origTexts[t.id] = { x: t.x, y: t.y };
        }
        for (const sh of sheet.shapes) {
          if (sel.includes(sh.id)) {
            origShapes[sh.id] = { x1: sh.x1, y1: sh.y1, x2: sh.x2, y2: sh.y2 };
          }
        }
        draggingCompRef.current = {
          startGrid: snap,
          origPositions,
          origWires,
          origLabels,
          origTexts,
          origShapes,
          moved: false,
        };
      };

      const nextSel = e.ctrlKey
        ? selectedIds.includes(hitComp.id)
          ? selectedIds.filter((id) => id !== hitComp.id)
          : [...selectedIds, hitComp.id]
        : selectedIds.includes(hitComp.id)
          ? selectedIds
          : [hitComp.id];
      setSelectedIds(nextSel);
      startDrag(nextSel);
      return;
    }

    const hitW = hitTestWire(pt);
    if (hitW) {
      const nextSel = e.ctrlKey
        ? selectedIds.includes(hitW)
          ? selectedIds.filter((id) => id !== hitW)
          : [...selectedIds, hitW]
        : selectedIds.includes(hitW)
          ? selectedIds
          : [hitW];
      setSelectedIds(nextSel);

      const origPositions: Record<string, Point> = {};
      const origWires: Record<string, Point[]> = {};
      const origLabels: Record<string, Point> = {};
      const origTexts: Record<string, Point> = {};
      const origShapes: Record<string, { x1: number; y1: number; x2: number; y2: number }> = {};
      for (const c of sheet.components) {
        if (nextSel.includes(c.id)) origPositions[c.id] = { x: c.x, y: c.y };
      }
      for (const w of sheet.wires) {
        if (nextSel.includes(w.id)) origWires[w.id] = w.points.map((p) => ({ x: p.x, y: p.y }));
      }
      for (const l of sheet.netLabels) {
        if (nextSel.includes(l.id)) origLabels[l.id] = { x: l.x, y: l.y };
      }
      for (const t of sheet.texts) {
        if (nextSel.includes(t.id)) origTexts[t.id] = { x: t.x, y: t.y };
      }
      for (const sh of sheet.shapes) {
        if (nextSel.includes(sh.id)) {
          origShapes[sh.id] = { x1: sh.x1, y1: sh.y1, x2: sh.x2, y2: sh.y2 };
        }
      }
      draggingCompRef.current = {
        startGrid: snap,
        origPositions,
        origWires,
        origLabels,
        origTexts,
        origShapes,
        moved: false,
      };
      return;
    }

    // Iniciar ventana de selección
    setSelectedIds([]);
    selectionBoxRef.current = { x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y };
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const pt = screenToGrid(e.clientX, e.clientY);
    const snap = { x: Math.round(pt.x), y: Math.round(pt.y) };
    if (snap.x !== cursorGrid.x || snap.y !== cursorGrid.y) {
      setCursorGrid(snap);
    }

    if (panningRef.current) {
      const dx = e.clientX - panningRef.current.startX;
      const dy = e.clientY - panningRef.current.startY;
      setViewport({
        offsetX: panningRef.current.origX + dx,
        offsetY: panningRef.current.origY + dy,
      });
      return;
    }

    if (wirePointsRef.current.length > 0) {
      const lastPt = wirePointsRef.current[wirePointsRef.current.length - 1];
      const routed = routeOrthogonalWire(lastPt, snap, wireHorizFirstRef.current);
      wireDraftRef.current = simplifyPolyline([
        ...wirePointsRef.current.slice(0, -1),
        ...routed,
      ]);
      return;
    }

    if (draggingCompRef.current) {
      const drag = draggingCompRef.current;
      const dx = snap.x - drag.startGrid.x;
      const dy = snap.y - drag.startGrid.y;
      if (dx !== 0 || dy !== 0) {
        drag.moved = true;
        const moves: Record<string, Point> = {};
        for (const [id, orig] of Object.entries(drag.origPositions)) {
          moves[id] = { x: orig.x + dx, y: orig.y + dy };
        }
        const wireMoves: Record<string, Point[]> = {};
        for (const [id, pts] of Object.entries(drag.origWires)) {
          wireMoves[id] = pts.map((p) => ({ x: p.x + dx, y: p.y + dy }));
        }
        const labelMoves: Record<string, Point> = {};
        for (const [id, orig] of Object.entries(drag.origLabels)) {
          labelMoves[id] = { x: orig.x + dx, y: orig.y + dy };
        }
        const textMoves: Record<string, Point> = {};
        for (const [id, orig] of Object.entries(drag.origTexts)) {
          textMoves[id] = { x: orig.x + dx, y: orig.y + dy };
        }
        const shapeMoves: Record<string, { x1: number; y1: number; x2: number; y2: number }> = {};
        for (const [id, orig] of Object.entries(drag.origShapes)) {
          shapeMoves[id] = {
            x1: orig.x1 + dx,
            y1: orig.y1 + dy,
            x2: orig.x2 + dx,
            y2: orig.y2 + dy,
          };
        }
        moveComponents(moves, false, wireMoves, labelMoves, textMoves, shapeMoves);
      }
      return;
    }

    if (selectionBoxRef.current) {
      selectionBoxRef.current = { ...selectionBoxRef.current, x2: pt.x, y2: pt.y };
    }
  };

  const handleMouseUp = () => {
    panningRef.current = null;
    if (draggingCompRef.current) {
      const drag = draggingCompRef.current;
      if (drag.moved) {
        // Confirmar en historial Undo/Redo y recargar topología en el worker
        const curSheet = useAppStore.getState().getActiveSheet();
        const finalMoves: Record<string, Point> = {};
        for (const id of Object.keys(drag.origPositions)) {
          const c = curSheet.components.find((item) => item.id === id);
          if (c) finalMoves[id] = { x: c.x, y: c.y };
        }
        const finalWires: Record<string, Point[]> = {};
        for (const id of Object.keys(drag.origWires)) {
          const w = curSheet.wires.find((item) => item.id === id);
          if (w) finalWires[id] = w.points.map((p) => ({ x: p.x, y: p.y }));
        }
        const finalLabels: Record<string, Point> = {};
        for (const id of Object.keys(drag.origLabels)) {
          const l = curSheet.netLabels.find((item) => item.id === id);
          if (l) finalLabels[id] = { x: l.x, y: l.y };
        }
        const finalTexts: Record<string, Point> = {};
        for (const id of Object.keys(drag.origTexts)) {
          const t = curSheet.texts.find((item) => item.id === id);
          if (t) finalTexts[id] = { x: t.x, y: t.y };
        }
        const finalShapes: Record<string, { x1: number; y1: number; x2: number; y2: number }> = {};
        for (const id of Object.keys(drag.origShapes)) {
          const sh = curSheet.shapes.find((item) => item.id === id);
          if (sh) finalShapes[id] = { x1: sh.x1, y1: sh.y1, x2: sh.x2, y2: sh.y2 };
        }
        moveComponents(finalMoves, true, finalWires, finalLabels, finalTexts, finalShapes);
      }
      draggingCompRef.current = null;
    }
    if (selectionBoxRef.current) {
      const sb = selectionBoxRef.current;
      const minX = Math.min(sb.x1, sb.x2);
      const maxX = Math.max(sb.x1, sb.x2);
      const minY = Math.min(sb.y1, sb.y2);
      const maxY = Math.max(sb.y1, sb.y2);
      if (maxX - minX > 0.3 || maxY - minY > 0.3) {
        const ptInBox = (p: Point) => p.x >= minX && p.x <= maxX && p.y >= minY && p.y <= maxY;
        const segIntersectsBox = (a: Point, b: Point) => {
          if (ptInBox(a) || ptInBox(b)) return true;
          const sMinX = Math.min(a.x, b.x);
          const sMaxX = Math.max(a.x, b.x);
          const sMinY = Math.min(a.y, b.y);
          const sMaxY = Math.max(a.y, b.y);
          if (sMaxX < minX || sMinX > maxX || sMaxY < minY || sMinY > maxY) return false;
          // Segmento horizontal o vertical atravesando el área
          if (Math.abs(a.y - b.y) < 0.01) return a.y >= minY && a.y <= maxY;
          if (Math.abs(a.x - b.x) < 0.01) return a.x >= minX && a.x <= maxX;
          return true;
        };

        const compIds = sheet.components
          .filter((c) => c.x >= minX && c.x <= maxX && c.y >= minY && c.y <= maxY)
          .map((c) => c.id);
        const wireIds = sheet.wires
          .filter((w) => {
            if (w.points.some(ptInBox)) return true;
            for (let i = 0; i < w.points.length - 1; i++) {
              if (segIntersectsBox(w.points[i], w.points[i + 1])) return true;
            }
            return false;
          })
          .map((w) => w.id);
        const labelIds = sheet.netLabels.filter(ptInBox).map((l) => l.id);
        const textIds = sheet.texts.filter(ptInBox).map((t) => t.id);
        const shapeIds = sheet.shapes
          .filter(
            (sh) =>
              Math.max(sh.x1, sh.x2) >= minX &&
              Math.min(sh.x1, sh.x2) <= maxX &&
              Math.max(sh.y1, sh.y2) >= minY &&
              Math.min(sh.y1, sh.y2) <= maxY
          )
          .map((sh) => sh.id);

        setSelectedIds([...compIds, ...wireIds, ...labelIds, ...textIds, ...shapeIds]);
      }
      selectionBoxRef.current = null;
    }
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (presentationMode) return;
    const pt = screenToGrid(e.clientX, e.clientY);
    const hitComp = hitTestComponent(pt);
    if (hitComp) {
      setPropertiesCompId(hitComp.id);
    }
  };

  const handleContextMenu = (e: React.MouseEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    if (presentationMode) return;
    if ((mode === 'wire' || mode === 'bus') && wirePointsRef.current.length > 0) {
      if (wirePointsRef.current.length >= 2) {
        addWire(simplifyPolyline(wirePointsRef.current), mode === 'bus');
      }
      wirePointsRef.current = [];
      wireDraftRef.current = [];
      return;
    }
    const pt = screenToGrid(e.clientX, e.clientY);
    const hitComp = hitTestComponent(pt);
    if (hitComp) {
      setSelectedIds([hitComp.id]);
      setContextMenu({ x: e.clientX, y: e.clientY, targetCompId: hitComp.id });
    } else {
      const hitW = hitTestWire(pt);
      if (hitW) {
        setSelectedIds([hitW]);
        setContextMenu({ x: e.clientX, y: e.clientY, targetWireId: hitW });
      }
    }
  };

  // Listener nativo no pasivo para hacer zoom exclusivo al lienzo del circuito
  // (incluye rueda del mouse y pinch/Ctrl+rueda en trackpad sin escalar toda la página)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const dy =
        e.deltaMode === 1
          ? e.deltaY * 16
          : e.deltaMode === 2
            ? e.deltaY * 400
            : e.deltaY;
      if (dy === 0) return;

      const state = useAppStore.getState();
      const vp = state.viewport;
      const sensitivity = e.ctrlKey ? 0.008 : 0.0012;
      const factor = Math.max(0.75, Math.min(1.35, Math.exp(-dy * sensitivity)));
      const nextZoom = Math.max(0.25, Math.min(4.0, vp.zoom * factor));
      const ratio = nextZoom / vp.zoom;
      state.setViewport({
        zoom: nextZoom,
        offsetX: mx - (mx - vp.offsetX) * ratio,
        offsetY: my - (my - vp.offsetY) * ratio,
      });
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      canvas.removeEventListener('wheel', onWheel);
    };
  }, [canvasRef]);

  return (
    <div className="canvas-stage">
      <div className="canvas-viewport" ref={containerRef}>
        <canvas
          ref={canvasRef}
          className={`schematic-canvas mode-${mode}`}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onDoubleClick={handleDoubleClick}
          onContextMenu={handleContextMenu}
        />
      </div>

      {/* Menú contextual (clic derecho sobre componente/cable) */}
      {contextMenu && (
        <div
          className="context-menu"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          onMouseLeave={() => setContextMenu(null)}
        >
          {contextMenu.targetCompId && (
            <>
              <button
                onClick={() => {
                  addScopeForComponent(contextMenu.targetCompId!);
                  setContextMenu(null);
                }}
              >
                📈 Ver en Scope
              </button>
              <button
                onClick={() => {
                  setPropertiesCompId(contextMenu.targetCompId!);
                  setContextMenu(null);
                }}
              >
                ⚙️ Editar propiedades...
              </button>
              {(() => {
                const target = sheet.components.find((c) => c.id === contextMenu.targetCompId);
                const tDef = target ? getDefinitionById(target.definitionId) : undefined;
                if (tDef?.modelType === 'plc_modular') {
                  return (
                    <button
                      onClick={() => {
                        useAppStore.getState().setPlcIdeCompId(target!.id);
                        setContextMenu(null);
                      }}
                    >
                      💻 Programar PLC / Online...
                    </button>
                  );
                }
                if (tDef?.modelType === 'mcu_board') {
                  return (
                    <button
                      onClick={() => {
                        useAppStore.getState().setMcuIdeCompId(target!.id);
                        setContextMenu(null);
                      }}
                    >
                      💻 Programar MCU (IDE / Monitor Serie)...
                    </button>
                  );
                }
                return null;
              })()}
              <button
                onClick={() => {
                  const target = sheet.components.find((c) => c.id === contextMenu.targetCompId);
                  if (target) {
                    useAppStore.getState().setDatasheetDefId(target.definitionId);
                  }
                  setContextMenu(null);
                }}
              >
                📘 Ver hoja de datos / Manual
              </button>
              <hr />
              <button
                onClick={() => {
                  rotateSelected(90);
                  setContextMenu(null);
                }}
              >
                ↻ Rotar 90° horario
              </button>
              <button
                onClick={() => {
                  mirrorSelected('x');
                  setContextMenu(null);
                }}
              >
                ⇄ Espejar horizontal
              </button>
              <button
                onClick={() => {
                  mirrorSelected('y');
                  setContextMenu(null);
                }}
              >
                ⇅ Espejar vertical
              </button>
              <hr />
            </>
          )}
          <button
            className="danger"
            onClick={() => {
              deleteSelected();
              setContextMenu(null);
            }}
          >
            🗑 Eliminar
          </button>
        </div>
      )}

      {/* Barra de estado estilo ISIS con coordenadas en rejilla / mm / pulgadas */}
      {!presentationMode && (
        <div className="status-bar">
          <span>
            X: {(cursorGrid.x * 2.54).toFixed(2)} mm ({(cursorGrid.x * 0.1).toFixed(1)} in) | Y:{' '}
            {(cursorGrid.y * 2.54).toFixed(2)} mm ({(cursorGrid.y * 0.1).toFixed(1)} in)
          </span>
          <span>Modo: {mode.toUpperCase()}</span>
          <span>Zoom: {Math.round(viewport.zoom * 100)}%</span>
          <span>Norma: {project.settings.standard === 'IEC' ? 'IEC 60617' : 'ANSI/IEEE 315'}</span>
          <span>
            Componentes: {sheet.components.length} | Cables: {sheet.wires.length}
          </span>
        </div>
      )}
    </div>
  );
};
