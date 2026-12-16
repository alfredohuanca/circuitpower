/**
 * Lienzo principal interactivo Canvas 2D (Editor de esquemas ISIS + animación Falstad en vivo).
 */

import React, { useCallback, useEffect, useRef } from 'react';
import { distanceToSegment, routeOrthogonalWire } from '../core/geometry';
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
  const wireStartRef = useRef<Point | null>(null);
  const wireDraftRef = useRef<Point[]>([]);
  const shapeStartRef = useRef<Point | null>(null);
  const panningRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const draggingCompRef = useRef<{
    startGrid: Point;
    origPositions: Record<string, Point>;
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
          const selDef =
            state.mode === 'component' && state.selectedDeviceId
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
          if (Math.abs(pt.x - c.x) <= 4.3 && Math.abs(pt.y - c.y) <= 4.7) return c;
          continue;
        }
        const radius =
          def &&
          (def.pins.length > 6 ||
            def.symbolId === 'sensor_temp_4_20ma' ||
            def.symbolId === 'sensor_volt' ||
            def.symbolId === 'valve_prop' ||
            def.symbolId === 'valve_onoff')
            ? def.pins.length > 6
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
        case 'escape':
          if (st.presentationMode) {
            e.preventDefault();
            st.setPresentationMode(false);
            break;
          }
          wireStartRef.current = null;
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

    // Modo colocación de componente (múltiples copias consecutivas hasta Esc)
    if (mode === 'component' && selectedDeviceId) {
      placeComponent(selectedDeviceId, snap.x, snap.y);
      return;
    }

    // Modo Cable / Bus ortogonal con auto-router
    if (mode === 'wire' || mode === 'bus') {
      if (!wireStartRef.current) {
        wireStartRef.current = snap;
        wireDraftRef.current = [snap, snap];
      } else {
        const routed = routeOrthogonalWire(wireStartRef.current, snap, true);
        addWire(routed, mode === 'bus');
        wireStartRef.current = null;
        wireDraftRef.current = [];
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
      }

      const nextSel = e.ctrlKey
        ? selectedIds.includes(hitComp.id)
          ? selectedIds.filter((id) => id !== hitComp.id)
          : [...selectedIds, hitComp.id]
        : selectedIds.includes(hitComp.id)
          ? selectedIds
          : [hitComp.id];
      setSelectedIds(nextSel);

      const origPositions: Record<string, Point> = {};
      for (const c of sheet.components) {
        if (nextSel.includes(c.id)) origPositions[c.id] = { x: c.x, y: c.y };
      }
      draggingCompRef.current = { startGrid: snap, origPositions, moved: false };
      return;
    }

    const hitW = hitTestWire(pt);
    if (hitW) {
      setSelectedIds(e.ctrlKey ? [...selectedIds, hitW] : [hitW]);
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

    if (wireStartRef.current) {
      wireDraftRef.current = routeOrthogonalWire(wireStartRef.current, snap, true);
      return;
    }

    if (draggingCompRef.current) {
      const dx = snap.x - draggingCompRef.current.startGrid.x;
      const dy = snap.y - draggingCompRef.current.startGrid.y;
      if (dx !== 0 || dy !== 0) {
        draggingCompRef.current.moved = true;
        const moves: Record<string, Point> = {};
        for (const [id, orig] of Object.entries(draggingCompRef.current.origPositions)) {
          moves[id] = { x: orig.x + dx, y: orig.y + dy };
        }
        moveComponents(moves, false);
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
      if (draggingCompRef.current.moved) {
        // Confirmar en historial Undo/Redo y recargar topología en el worker
        const curSheet = useAppStore.getState().getActiveSheet();
        const finalMoves: Record<string, Point> = {};
        for (const id of Object.keys(draggingCompRef.current.origPositions)) {
          const c = curSheet.components.find((item) => item.id === id);
          if (c) finalMoves[id] = { x: c.x, y: c.y };
        }
        moveComponents(finalMoves, true);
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
        const ids = sheet.components
          .filter((c) => c.x >= minX && c.x <= maxX && c.y >= minY && c.y <= maxY)
          .map((c) => c.id);
        setSelectedIds(ids);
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
    if (mode === 'wire' && wireStartRef.current) {
      wireStartRef.current = null;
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

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    const nextZoom = Math.max(0.3, Math.min(3.5, viewport.zoom * factor));
    const ratio = nextZoom / viewport.zoom;
    setViewport({
      zoom: nextZoom,
      offsetX: mx - (mx - viewport.offsetX) * ratio,
      offsetY: my - (my - viewport.offsetY) * ratio,
    });
  };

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
          onWheel={handleWheel}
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
