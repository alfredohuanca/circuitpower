/**
 * Panel izquierdo estilo Proteus ISIS:
 * - Ventana de Vista General (Overview): muestra miniatura arrastrable de la hoja o,
 *   en modo Componente, la vista previa del dispositivo seleccionado con su rotación/espejo actual.
 * - Selector de Objetos (DEVICES): botón "P" para abrir Pick Devices, lista de dispositivos
 *   del proyecto y botones de rotación/espejado previo a la colocación.
 */

import React, { useCallback, useEffect, useRef } from 'react';
import {
  FlipHorizontal2,
  FlipVertical2,
  PanelLeftClose,
  RotateCcw,
  RotateCw,
  Trash2,
} from 'lucide-react';
import { useAppStore } from '../editor/store';
import { buildDefaultParams, getDefinitionById } from '../library/registry';
import { getMcuBoardSpec } from '../mcu/boards';
import { renderSchematicCanvas } from '../render/canvasRenderer';
import { drawComponentSymbol } from '../symbols/drawSymbol';

const VIRTUAL_INSTRUMENT_IDS = [
  'inst_oscilloscope',
  'inst_logic_analyzer',
  'inst_multimeter',
  'inst_voltmeter',
  'inst_voltmeter_ac',
  'inst_ammeter',
  'inst_ammeter_ac',
  'inst_wattmeter',
  'inst_ohmmeter',
  'inst_freq_counter',
  'inst_sig_gen',
  'inst_pwm_gen',
  'probe_voltage',
  'probe_current',
  'inst_testpoint',
];

const TERMINAL_IDS = ['gnd', 'gnd_chassis', 'vcc_5v', 'vcc_12v', 'vcc_24v', 'term_io'];

const GENERATOR_IDS = [
  'vsrc_dc',
  'vsrc_ac',
  'vsrc_pwm',
  'vsrc_3phase',
  'vsrc_funcgen',
  'vsrc_pulse',
  'isrc_dc',
  'inst_sig_gen',
  'inst_pwm_gen',
];

export const LeftDock: React.FC = () => {
  const project = useAppStore((s) => s.project);
  const sheet = useAppStore((s) => s.getActiveSheet());
  const mode = useAppStore((s) => s.mode);
  const selectedDeviceId = useAppStore((s) => s.selectedDeviceId);
  const setSelectedDeviceId = useAppStore((s) => s.setSelectedDeviceId);
  const placementRotation = useAppStore((s) => s.placementRotation);
  const placementMirrorX = useAppStore((s) => s.placementMirrorX);
  const placementMirrorY = useAppStore((s) => s.placementMirrorY);
  const rotateSelected = useAppStore((s) => s.rotateSelected);
  const mirrorSelected = useAppStore((s) => s.mirrorSelected);
  const setPickDialogOpen = useAppStore((s) => s.setPickDialogOpen);
  const removeDeviceFromPalette = useAppStore((s) => s.removeDeviceFromPalette);
  const viewport = useAppStore((s) => s.viewport);
  const setViewport = useAppStore((s) => s.setViewport);
  const colorMode = useAppStore((s) => s.colorMode);
  const toggleLeftPanel = useAppStore((s) => s.toggleLeftPanel);

  const overviewRef = useRef<HTMLCanvasElement | null>(null);
  const draggingOverview = useRef(false);
  const listRef = useRef<HTMLDivElement | null>(null);
  const itemRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const selectedDef = selectedDeviceId ? getDefinitionById(selectedDeviceId) : undefined;
  const isPlacementMode =
    mode === 'component' ||
    mode === 'instrument' ||
    mode === 'terminal' ||
    mode === 'generator' ||
    mode === 'probeV' ||
    mode === 'probeI';
  const showDevicePreview = isPlacementMode && Boolean(selectedDef);

  const listTitle =
    mode === 'instrument'
      ? 'INSTRUMENTOS'
      : mode === 'terminal'
        ? 'TERMINALES'
        : mode === 'generator'
          ? 'GENERADORES'
          : 'DEVICES';

  const activeListIds =
    mode === 'instrument'
      ? VIRTUAL_INSTRUMENT_IDS
      : mode === 'terminal'
        ? TERMINAL_IDS
        : mode === 'generator'
          ? GENERATOR_IDS
          : project.devicesPalette;

  const isCustomPalette = listTitle === 'DEVICES';
  const validListIds = activeListIds.filter((id) => Boolean(getDefinitionById(id)));

  const handleListKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (validListIds.length === 0) return;
    const curIdx = selectedDeviceId ? validListIds.indexOf(selectedDeviceId) : -1;
    let nextIdx: number | null = null;
    if (e.key === 'ArrowDown') {
      nextIdx = curIdx < 0 ? 0 : Math.min(validListIds.length - 1, curIdx + 1);
    } else if (e.key === 'ArrowUp') {
      nextIdx = curIdx < 0 ? 0 : Math.max(0, curIdx - 1);
    } else if (e.key === 'Home') {
      nextIdx = 0;
    } else if (e.key === 'End') {
      nextIdx = validListIds.length - 1;
    }
    if (nextIdx !== null) {
      e.preventDefault();
      const nextId = validListIds[nextIdx];
      setSelectedDeviceId(nextId, !isCustomPalette);
      itemRefs.current[nextId]?.scrollIntoView({ block: 'nearest' });
    }
  };

  const drawOverview = useCallback(() => {
    const canvas = overviewRef.current;
    if (!canvas) return;
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    const w = 216;
    const h = 136;
    const backingW = Math.round(w * dpr);
    const backingH = Math.round(h * dpr);
    if (canvas.width !== backingW || canvas.height !== backingH) {
      canvas.width = backingW;
      canvas.height = backingH;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (showDevicePreview && selectedDef) {
      ctx.fillStyle = project.settings.theme === 'dark' ? '#0b0e12' : '#f8fafc';
      ctx.fillRect(0, 0, w, h);
      ctx.save();
      ctx.translate(w / 2, h / 2);
      ctx.rotate((placementRotation * Math.PI) / 180);
      ctx.scale(placementMirrorX ? -1 : 1, placementMirrorY ? -1 : 1);
      const scale =
        selectedDef.symbolId === 'mcu_board'
          ? (() => {
              const spec = getMcuBoardSpec(selectedDef.id);
              return spec
                ? Math.min(16, Math.floor(w / (spec.boxHalfW * 2.9)), Math.floor(h / (spec.boxHalfH * 2.4)))
                : 8;
            })()
          : selectedDef.symbolId === 'plc_modular'
            ? 7.5
            : selectedDef.symbolId === 'industrial_controller'
              ? 10
              : selectedDef.pins.length > 6
                ? 13
                : 20;
      drawComponentSymbol(ctx, selectedDef, {
        standard: project.settings.standard,
        strokeColor: '#38bdf8',
        params: buildDefaultParams(selectedDef),
        unitPx: scale,
      });
      ctx.restore();
      ctx.fillStyle = '#94a3b8';
      ctx.font = '10px monospace';
      ctx.fillText(
        `${selectedDef.name} (${placementRotation}°${placementMirrorX ? ' MX' : ''}${placementMirrorY ? ' MY' : ''})`,
        6,
        h - 6
      );
      return;
    }

    // Miniatura de la hoja completa (lee el último frame sin suscribir LeftDock a 33 fps)
    const miniZoom = 0.2;
    const latestFrame = useAppStore.getState().frame;
    renderSchematicCanvas(ctx, w, h, {
      project,
      sheet,
      frame: latestFrame,
      colorMode,
      selectedIds: [],
      hoveredScopeCompId: null,
      viewport: { offsetX: 8, offsetY: 8, zoom: miniZoom },
      currentPhase: 0,
      currentSpeed: 0,
      isOverview: true,
    });

    // Rectángulo de la vista actual
    const viewX = (-viewport.offsetX / viewport.zoom) * miniZoom + 8;
    const viewY = (-viewport.offsetY / viewport.zoom) * miniZoom + 8;
    const viewW = (900 / viewport.zoom) * miniZoom;
    const viewH = (600 / viewport.zoom) * miniZoom;
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(viewX, viewY, viewW, viewH);
  }, [
    project,
    sheet,
    colorMode,
    viewport,
    showDevicePreview,
    selectedDef,
    placementRotation,
    placementMirrorX,
    placementMirrorY,
  ]);

  useEffect(() => {
    drawOverview();
  }, [drawOverview]);

  // Refresco de baja frecuencia (~4 fps) de colores en la miniatura solo cuando corre la simulación
  useEffect(() => {
    if (showDevicePreview) return;
    const id = window.setInterval(() => {
      if (useAppStore.getState().running) drawOverview();
    }, 250);
    return () => window.clearInterval(id);
  }, [showDevicePreview, drawOverview]);

  const handleOverviewPan = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (showDevicePreview) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const mx = e.clientX - rect.left - 8;
    const my = e.clientY - rect.top - 8;
    const worldX = mx / 0.2;
    const worldY = my / 0.2;
    setViewport({
      offsetX: -worldX * viewport.zoom + 420,
      offsetY: -worldY * viewport.zoom + 260,
    });
  };

  return (
    <aside className="left-dock">
      {/* Ventana Overview */}
      <div className="dock-section">
        <div className="dock-title dock-title-row">
          <span>{showDevicePreview ? 'Vista Previa' : 'Vista General'}</span>
          <button
            className="dock-collapse-btn"
            onClick={toggleLeftPanel}
            title="Ocultar panel izquierdo"
            aria-label="Ocultar panel izquierdo"
          >
            <PanelLeftClose size={14} />
          </button>
        </div>
        <canvas
          ref={overviewRef}
          style={{ width: 216, height: 136 }}
          className="overview-canvas"
          onMouseDown={(e) => {
            draggingOverview.current = true;
            handleOverviewPan(e);
          }}
          onMouseMove={(e) => {
            if (draggingOverview.current) handleOverviewPan(e);
          }}
          onMouseUp={() => {
            draggingOverview.current = false;
          }}
          onMouseLeave={() => {
            draggingOverview.current = false;
          }}
        />
      </div>

      {/* Selector de Objetos contextual (DEVICES / INSTRUMENTOS / TERMINALES / GENERADORES) */}
      <div className="dock-section devices-section">
        <div className="dock-title devices-header">
          <span>{listTitle}</span>
          {isCustomPalette && (
            <button
              className="pick-p-btn"
              onClick={() => setPickDialogOpen(true)}
              title="Elegir Dispositivos (tecla P)"
            >
              P
            </button>
          )}
        </div>

        <div
          ref={listRef}
          className="devices-list"
          tabIndex={0}
          onKeyDown={handleListKeyDown}
          title="Usa ↑/↓ para recorrer la lista de dispositivos"
        >
          {validListIds.map((defId) => {
            const def = getDefinitionById(defId);
            if (!def) return null;
            const isActive = isPlacementMode && selectedDeviceId === defId;
            return (
              <div
                key={defId}
                ref={(el) => {
                  itemRefs.current[defId] = el;
                }}
                className={`device-item ${isActive ? 'active' : ''}`}
                onClick={() => {
                  setSelectedDeviceId(defId, !isCustomPalette);
                  listRef.current?.focus();
                }}
                onContextMenu={(e) => {
                  if (!isCustomPalette) return;
                  e.preventDefault();
                  removeDeviceFromPalette(defId);
                }}
                title={
                  isCustomPalette
                    ? `${def.description} (Clic derecho para quitar de DEVICES)`
                    : def.description
                }
              >
                <span className="device-name">{def.name}</span>
                {isCustomPalette && (
                  <button
                    className="device-del-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      removeDeviceFromPalette(defId);
                    }}
                    title="Quitar de DEVICES"
                  >
                    <Trash2 size={11} />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* Botones de Rotar / Espejar antes de colocar (ISIS) */}
        <div className="orient-bar">
          <button
            className="orient-btn"
            onClick={() => rotateSelected(90)}
            title="Rotar 90° horario (R)"
          >
            <RotateCw size={14} />
          </button>
          <button
            className="orient-btn"
            onClick={() => rotateSelected(-90)}
            title="Rotar 90° antihorario"
          >
            <RotateCcw size={14} />
          </button>
          <button
            className="orient-btn"
            onClick={() => mirrorSelected('x')}
            title="Espejar horizontal (X)"
          >
            <FlipHorizontal2 size={14} />
          </button>
          <button
            className="orient-btn"
            onClick={() => mirrorSelected('y')}
            title="Espejar vertical (Y)"
          >
            <FlipVertical2 size={14} />
          </button>
        </div>
      </div>
    </aside>
  );
};
