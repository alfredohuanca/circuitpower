/**
 * Motor de renderizado Canvas 2D del esquema (estilo ISIS + visualización Falstad).
 * Dibuja rejilla, marco y cajetín, cables coloreados por voltaje con saltos en cruces,
 * puntos amarillos animados de corriente, puntos de unión reales, componentes IEC/ANSI,
 * pines desconectados en círculo rojo, valores flotantes y vista previa de colocación.
 */

import { getControllerLayout } from '../core/controllerLayout';
import { getMcuBoardSpec } from '../mcu/boards';
import { getPlcLayout } from '../plc/layout';
import { computeWireJumps, getComponentPinPositions } from '../core/geometry';
import { extractNetlist, type NetlistResult } from '../core/netlist';
import { formatCurrent, formatPower, formatSI, formatVoltage } from '../core/si';
import type {
  ColorMode,
  ComponentDefinition,
  ComponentInstance,
  Point,
  Project,
  Rotation,
  Sheet,
  SimulationFrame,
} from '../core/types';
import { buildDefaultParams, getDefinitionById } from '../library/registry';
import { drawComponentSymbol } from '../symbols/drawSymbol';
import { powerToColor, voltageToColor } from './falstadColors';

export interface RenderOptions {
  project: Project;
  sheet: Sheet;
  frame: SimulationFrame | null;
  colorMode: ColorMode;
  selectedIds: string[];
  hoveredScopeCompId: string | null;
  viewport: { offsetX: number; offsetY: number; zoom: number };
  currentPhase: number; // fase fallback si no se pasan fases por segmento
  wireSegmentPhases?: Map<string, number>; // fase integrada por segmento (evita saltos/reversas)
  currentSpeed: number;
  wireDraft?: Point[];
  ghostComponent?: {
    def: ComponentDefinition;
    x: number;
    y: number;
    rotation: Rotation;
    mirrorX: boolean;
    mirrorY: boolean;
  } | null;
  selectionBox?: { x1: number; y1: number; x2: number; y2: number } | null;
  isOverview?: boolean;
}

const SHEET_DIMENSIONS: Record<'A4' | 'A3' | 'A2', { w: number; h: number }> = {
  A4: { w: 46, h: 30 },
  A3: { w: 64, h: 44 },
  A2: { w: 88, h: 60 },
};

const UI_FONT = "'Segoe UI', system-ui, -apple-system, sans-serif";
const MONO_FONT = "'Cascadia Mono', 'Consolas', ui-monospace, monospace";

const VERTICAL_CIRCLE_SYMBOLS = new Set([
  'vsource_dc',
  'vsource_ac',
  'vsource_pwm',
  'isource_dc',
  'battery',
  'motor_dc',
]);

type WireJumpsMap = ReturnType<typeof computeWireJumps>;
interface CachedSheetTopo {
  netlist: NetlistResult;
  wireJumps: WireJumpsMap;
}

const sheetTopoCache = new WeakMap<Sheet, CachedSheetTopo>();
const EMPTY_WIRE_JUMPS: WireJumpsMap = new Map();

function getCachedSheetTopology(sheet: Sheet): CachedSheetTopo {
  let cached = sheetTopoCache.get(sheet);
  if (!cached) {
    const netlist = extractNetlist(sheet, getDefinitionById);
    const wireJumps = computeWireJumps(sheet.wires, netlist.wireNodes);
    cached = { netlist, wireJumps };
    sheetTopoCache.set(sheet, cached);
  }
  return cached;
}

export function renderSchematicCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  opts: RenderOptions
): void {
  const { project, sheet, frame, colorMode, selectedIds, viewport } = opts;
  const isDark = project.settings.theme === 'dark';
  const u = project.settings.gridSpacingPx;

  // Fondo (negro Falstad por defecto en tema oscuro)
  ctx.save();
  ctx.fillStyle = isDark ? '#0b0e12' : '#f7f8fa';
  ctx.fillRect(0, 0, width, height);

  ctx.translate(viewport.offsetX, viewport.offsetY);
  ctx.scale(viewport.zoom, viewport.zoom);

  // 1. Rejilla de puntos (si no es Overview)
  if (project.settings.showGrid && !opts.isOverview) {
    const startX = Math.floor(-viewport.offsetX / (viewport.zoom * u)) - 1;
    const endX = Math.ceil((width - viewport.offsetX) / (viewport.zoom * u)) + 1;
    const startY = Math.floor(-viewport.offsetY / (viewport.zoom * u)) - 1;
    const endY = Math.ceil((height - viewport.offsetY) / (viewport.zoom * u)) + 1;

    ctx.fillStyle = isDark ? 'rgba(130, 155, 185, 0.25)' : 'rgba(60, 80, 110, 0.25)';
    for (let gx = startX; gx <= endX; gx++) {
      for (let gy = startY; gy <= endY; gy++) {
        ctx.fillRect(gx * u - 1, gy * u - 1, 2, 2);
      }
    }
  }

  // 2. Marco de hoja y cajetín normalizado (opcional)
  if (project.settings.showTitleBlock) {
    const dim = SHEET_DIMENSIONS[project.settings.sheetSize] ?? SHEET_DIMENSIONS.A4;
    ctx.strokeStyle = isDark ? 'rgba(90, 130, 180, 0.45)' : 'rgba(40, 60, 100, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(0, 0, dim.w * u, dim.h * u);

    if (!opts.isOverview) {
      const tbW = 14 * u;
      const tbH = 3.5 * u;
      const tbX = dim.w * u - tbW;
      const tbY = dim.h * u - tbH;
      ctx.fillStyle = isDark ? 'rgba(15, 22, 32, 0.8)' : 'rgba(240, 244, 250, 0.9)';
      ctx.fillRect(tbX, tbY, tbW, tbH);
      ctx.strokeRect(tbX, tbY, tbW, tbH);
      ctx.fillStyle = isDark ? '#9db4cc' : '#2c3e50';
      ctx.font = `700 12px ${UI_FONT}`;
      ctx.fillText(project.metadata.title, tbX + 8, tbY + 18);
      ctx.font = `500 10px ${UI_FONT}`;
      ctx.fillText(
        `Autor: ${project.metadata.author} | Rev: ${project.metadata.revision}`,
        tbX + 8,
        tbY + 36
      );
      ctx.fillText(
        `Fecha: ${project.metadata.date} | Hoja ${sheet.number}/${project.sheets.length} (${project.settings.sheetSize} / ${project.settings.standard})`,
        tbX + 8,
        tbY + 54
      );
    }
  }

  // Extraer netlist y saltos de cruce con caché por referencia de hoja
  const { netlist, wireJumps: cachedJumps } = getCachedSheetTopology(sheet);
  const wireJumps = opts.isOverview ? EMPTY_WIRE_JUMPS : cachedJumps;

  // 3. Figuras 2D decorativas
  ctx.strokeStyle = isDark ? '#5a7899' : '#4a607a';
  ctx.lineWidth = 1.5;
  for (const sh of sheet.shapes) {
    if (sh.kind === 'line') {
      ctx.beginPath();
      ctx.moveTo(sh.x1 * u, sh.y1 * u);
      ctx.lineTo(sh.x2 * u, sh.y2 * u);
      ctx.stroke();
    } else if (sh.kind === 'box') {
      ctx.strokeRect(sh.x1 * u, sh.y1 * u, (sh.x2 - sh.x1) * u, (sh.y2 - sh.y1) * u);
    } else if (sh.kind === 'circle') {
      const r = Math.hypot(sh.x2 - sh.x1, sh.y2 - sh.y1) * u;
      ctx.beginPath();
      ctx.arc(sh.x1 * u, sh.y1 * u, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // 4. Cables (coloreados por voltaje estilo Falstad + saltos en cruces + puntos amarillos de corriente)
  const maxV = frame?.maxAbsVoltage ?? 5;
  const maxP = frame?.maxAbsPower ?? 1;

  for (const wire of sheet.wires) {
    const isSel = selectedIds.includes(wire.id);
    const vWire = frame?.wireVoltages[wire.id] ?? 0;
    const iWire = frame?.wireCurrents[wire.id] ?? 0;
    const wireCol = isSel
      ? '#00d4ff'
      : frame
        ? voltageToColor(vWire, maxV, project.settings.theme)
        : isDark
          ? '#6ee787'
          : '#1b6e35';

    ctx.strokeStyle = wireCol;
    ctx.lineWidth = wire.isBus ? 4.5 : isSel ? 3.2 : 2.3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const jumpsForWire = wireJumps.get(wire.id) ?? [];

    for (let i = 0; i < wire.points.length - 1; i++) {
      const a = wire.points[i];
      const b = wire.points[i + 1];

      // Dibujar segmento con saltos (arcos) si cruza un cable vertical de otro nodo
      const segJumps = jumpsForWire.filter(
        (jp: Point) =>
          Math.abs(a.y - b.y) < 0.01 &&
          Math.abs(jp.y - a.y) < 0.05 &&
          jp.x > Math.min(a.x, b.x) &&
          jp.x < Math.max(a.x, b.x)
      );

      if (segJumps.length === 0) {
        ctx.beginPath();
        ctx.moveTo(a.x * u, a.y * u);
        ctx.lineTo(b.x * u, b.y * u);
        ctx.stroke();
      } else {
        const dir = b.x >= a.x ? 1 : -1;
        segJumps.sort((p1: Point, p2: Point) => (p1.x - p2.x) * dir);
        const rJump = 0.28;
        ctx.beginPath();
        ctx.moveTo(a.x * u, a.y * u);
        for (const jp of segJumps) {
          ctx.lineTo((jp.x - dir * rJump) * u, jp.y * u);
          ctx.arc(jp.x * u, jp.y * u, rJump * u, dir > 0 ? Math.PI : 0, dir > 0 ? 0 : Math.PI, dir < 0);
        }
        ctx.lineTo(b.x * u, b.y * u);
        ctx.stroke();
      }

      // Puntos amarillos animados de corriente (Falstad) con sentido físico exacto KCL por segmento
      const iSeg = frame?.wireSegmentCurrents?.[wire.id]?.[i] ?? iWire;
      if (!opts.isOverview && frame && Math.abs(iSeg) > 1e-4 && opts.currentSpeed > 0) {
        const dx = (b.x - a.x) * u;
        const dy = (b.y - a.y) * u;
        const len = Math.hypot(dx, dy);
        if (len > 4) {
          const spacing = 22;
          const segKey = `${wire.id}:${i}`;
          const rawPhase = opts.wireSegmentPhases?.get(segKey) ?? 0;
          const offset = ((rawPhase % spacing) + spacing) % spacing;
          ctx.fillStyle = '#ffee33';
          for (let d = offset; d < len; d += spacing) {
            const px = a.x * u + (dx * d) / len;
            const py = a.y * u + (dy * d) / len;
            ctx.beginPath();
            ctx.arc(px, py, 2.7, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }
  }

  // 5. Puntos de unión reales (solo donde hay 3+ ramas o unión T)
  for (const jpt of netlist.computedJunctions) {
    ctx.fillStyle = isDark ? '#e8f0f8' : '#111827';
    ctx.beginPath();
    ctx.arc(jpt.x * u, jpt.y * u, 3.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // 6. Componentes
  for (const comp of sheet.components) {
    const def = getDefinitionById(comp.definitionId);
    if (!def) continue;

    const isSel = selectedIds.includes(comp.id);
    const isScopeHover = opts.hoveredScopeCompId === comp.id;
    const pVs = frame?.pinVoltages[comp.id];
    const pCols = pVs
      ? pVs.map((v) => voltageToColor(v, maxV, project.settings.theme))
      : undefined;

    let bodyColor: string | undefined;
    if (isScopeHover) {
      bodyColor = '#ffee00';
    } else if (isSel) {
      bodyColor = '#00d4ff';
    } else if (frame && colorMode === 'power') {
      const pw = frame.componentPowers[comp.id] ?? 0;
      bodyColor = powerToColor(pw, maxP, project.settings.theme);
    }

    // Resaltado luminoso si el mouse está sobre el scope de este componente
    ctx.save();
    ctx.translate(comp.x * u, comp.y * u);
    if (isScopeHover) {
      ctx.shadowColor = '#ffee00';
      ctx.shadowBlur = 14;
    }

    ctx.save();
    ctx.rotate((comp.rotation * Math.PI) / 180);
    ctx.scale(comp.mirrorX ? -1 : 1, comp.mirrorY ? -1 : 1);

    drawComponentSymbol(ctx, def, {
      standard: project.settings.standard,
      strokeColor: isDark ? '#dce6f2' : '#1e293b',
      bodyColor,
      pinColors: isSel || isScopeHover ? undefined : pCols,
      params: comp.params,
      liveState: comp.liveState,
      visualState: frame?.visualStates[comp.id],
      measuredV: pVs && pVs.length >= 2 ? pVs[0] - pVs[1] : pVs?.[0] ?? 0,
      measuredI: frame?.componentCurrents[comp.id] ?? 0,
      measuredP: frame?.componentPowers[comp.id] ?? 0,
      unitPx: u,
    });
    ctx.restore();

    // Etiquetas de referencia y valor (no rotadas para lectura cómoda)
    if (!opts.isOverview && def.modelType !== 'ground') {
      const labelHalo = isDark ? 'rgba(11, 14, 18, 0.88)' : 'rgba(247, 248, 250, 0.9)';
      const drawCrispLabel = (text: string, x: number, y: number) => {
        ctx.lineWidth = 3;
        ctx.lineJoin = 'round';
        ctx.strokeStyle = labelHalo;
        ctx.strokeText(text, x, y);
        ctx.fillText(text, x, y);
      };

      ctx.font = `700 11px ${UI_FONT}`;
      ctx.fillStyle = isSel ? '#00d4ff' : isDark ? '#e2e8f0' : '#0f172a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      const isUpright = comp.rotation === 0 || comp.rotation === 180;
      const isRotatedVert = comp.rotation === 90 || comp.rotation === 270;
      const isVertCircle = isUpright && VERTICAL_CIRCLE_SYMBOLS.has(def.symbolId);
      const valSummary = getComponentValueLabel(comp, def);
      let labelX = 0;
      let labelY = -1.2 * u;
      let valOffsetY = 12;

      if (def.symbolId === 'igbt_half_bridge') {
        labelY = -1.55 * u;
      } else if (def.symbolId === 'igbt_3phase') {
        labelY = -2.1 * u;
      } else if (def.symbolId === 'sensor_temp_4_20ma') {
        labelY = -1.9 * u;
      } else if (def.symbolId === 'sensor_fuel_0_10v') {
        labelX = -1.6 * u;
        labelY = -1.65 * u;
      } else if (def.symbolId === 'sensor_prox_3w' || def.symbolId === 'sensor_level_3w') {
        ctx.textAlign = 'right';
        labelX = -1.9 * u;
        labelY = 0;
      } else if (
        def.symbolId === 'sw_contam' ||
        def.symbolId === 'sw_thermostat' ||
        def.symbolId === 'sw_pressure' ||
        def.symbolId === 'sw_seat'
      ) {
        ctx.textAlign = 'right';
        labelX = -2.0 * u;
        labelY = -0.15 * u;
      } else if (def.symbolId === 'rocker_switch') {
        labelY = -3.35 * u;
      } else if (def.symbolId === 'relay_dpdt') {
        labelY = -2.25 * u;
      } else if (def.symbolId === 'relay_spst' || def.symbolId === 'diode_dual' || def.symbolId === 'dcdc_converter') {
        labelY = -1.95 * u;
      } else if (def.symbolId === 'wattmeter' || def.symbolId === 'oscilloscope') {
        labelY = -1.85 * u;
      } else if (def.symbolId === 'logic_analyzer') {
        labelY = -2.8 * u;
      } else if (def.symbolId === 'sensor_volt') {
        labelX = -1.75 * u;
        labelY = -1.5 * u;
      } else if (def.symbolId === 'valve_prop' || def.symbolId === 'valve_onoff') {
        ctx.textAlign = 'right';
        labelX = -1.25 * u;
        labelY = 0.18 * u;
      } else if (def.symbolId === 'industrial_controller') {
        const ctrlLayout = getControllerLayout(comp.params);
        labelX = -2.4 * u;
        labelY = -(ctrlLayout.boxHalfH + 0.3) * u;
      } else if (def.symbolId === 'plc_modular') {
        const plcLayout = getPlcLayout(comp.params, def.fixedParams);
        labelX = -3.0 * u;
        labelY = -(plcLayout.boxHalfH + 0.3) * u;
      } else if (def.symbolId === 'mcu_board') {
        const spec = getMcuBoardSpec(def.id);
        const halfH = spec ? spec.boxHalfH : 5;
        labelX = -(spec ? spec.boxHalfW - 0.8 : 2.8) * u;
        labelY = -(halfH + 0.3) * u;
      } else if (isVertCircle) {
        // Componentes verticales con bornes arriba/abajo: etiqueta al costado izquierdo
        ctx.textAlign = 'right';
        labelX = def.symbolId === 'motor_dc' ? -1.35 * u : -1.15 * u;
        labelY = valSummary ? -0.15 * u : 0.18 * u;
      } else if (isRotatedVert) {
        // Componentes rotados 90°/270° (interruptores, resistencias, diodos, etc.): etiqueta al costado izquierdo
        ctx.textAlign = 'right';
        labelX = -0.95 * u;
        labelY = valSummary ? -0.15 * u : 0.18 * u;
      }

      drawCrispLabel(comp.refDes, labelX, labelY);
      if (valSummary) {
        ctx.font = `500 10px ${UI_FONT}`;
        ctx.fillStyle = isDark ? '#94a3b8' : '#475569';
        drawCrispLabel(valSummary, labelX, labelY + valOffsetY);
      }

      // Valores flotantes V / I / P (activables desde menú Ver)
      if (project.settings.showFloatingValues && frame) {
        ctx.textAlign = 'center';
        const iVal = frame.componentCurrents[comp.id] ?? 0;
        const pVal = frame.componentPowers[comp.id] ?? 0;
        const vVal = pVs && pVs.length >= 2 ? pVs[0] - pVs[1] : pVs?.[0] ?? 0;
        ctx.font = `600 9.5px ${MONO_FONT}`;
        ctx.fillStyle = '#38bdf8';
        drawCrispLabel(
          `${formatVoltage(vVal)} | ${formatCurrent(iVal)} | ${formatPower(pVal)}`,
          0,
          1.7 * u
        );
      }
    }

    ctx.restore();

    // Resaltado de pines desconectados con círculo rojo (estilo Falstad/ISIS)
    if (!opts.isOverview) {
      const nodes = netlist.componentPinNodes[comp.id] ?? [];
      const pinPos = getComponentPinPositions(comp, def);
      for (let i = 0; i < nodes.length; i++) {
        const nid = nodes[i];
        if (nid !== 0 && (netlist.nodePinCounts[nid] ?? 0) <= 1) {
          ctx.strokeStyle = '#ff3b3b';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(pinPos[i].x * u, pinPos[i].y * u, 4.5, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }
  }

  // 7. Etiquetas de red (Net Labels)
  if (!opts.isOverview) {
    for (const lbl of sheet.netLabels) {
      const isSel = selectedIds.includes(lbl.id);
      ctx.save();
      ctx.translate(lbl.x * u, lbl.y * u);
      ctx.fillStyle = isSel ? '#00d4ff' : '#f59e0b';
      ctx.beginPath();
      ctx.arc(0, 0, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = `700 11px ${UI_FONT}`;
      ctx.fillText(lbl.name, 6, -4);
      ctx.restore();
    }

    // Textos libres
    for (const tx of sheet.texts) {
      ctx.fillStyle = isDark ? '#e2e8f0' : '#1e293b';
      ctx.font = `${tx.fontSize ?? 13}px ${UI_FONT}`;
      ctx.fillText(tx.text, tx.x * u, tx.y * u);
    }
  }

  // 8. Borrador de cable en curso
  if (opts.wireDraft && opts.wireDraft.length >= 2) {
    ctx.strokeStyle = '#00d4ff';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(opts.wireDraft[0].x * u, opts.wireDraft[0].y * u);
    for (let i = 1; i < opts.wireDraft.length; i++) {
      ctx.lineTo(opts.wireDraft[i].x * u, opts.wireDraft[i].y * u);
    }
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // 9. Vista previa fantasma de componente antes de colocar (con rotación/espejo actual)
  if (opts.ghostComponent) {
    const g = opts.ghostComponent;
    ctx.save();
    ctx.globalAlpha = 0.72;
    ctx.translate(g.x * u, g.y * u);
    ctx.rotate((g.rotation * Math.PI) / 180);
    ctx.scale(g.mirrorX ? -1 : 1, g.mirrorY ? -1 : 1);
    drawComponentSymbol(ctx, g.def, {
      standard: project.settings.standard,
      strokeColor: '#38bdf8',
      params: buildDefaultParams(g.def),
      unitPx: u,
    });
    ctx.restore();
  }

  // 10. Ventana de selección
  if (opts.selectionBox) {
    const sb = opts.selectionBox;
    ctx.fillStyle = 'rgba(0, 180, 255, 0.12)';
    ctx.strokeStyle = '#00b4ff';
    ctx.lineWidth = 1;
    ctx.fillRect(sb.x1 * u, sb.y1 * u, (sb.x2 - sb.x1) * u, (sb.y2 - sb.y1) * u);
    ctx.strokeRect(sb.x1 * u, sb.y1 * u, (sb.x2 - sb.x1) * u, (sb.y2 - sb.y1) * u);
  }

  ctx.restore();
}

function getComponentValueLabel(comp: ComponentInstance, def: ComponentDefinition): string {
  const p = comp.params;
  switch (def.modelType) {
    case 'resistor':
      return formatSI(Number(p.resistance ?? 1000), 'Ω');
    case 'potentiometer': {
      const pos = Math.round(Number(comp.liveState?.position ?? p.position ?? 0.5) * 100);
      return `${formatSI(Number(p.resistance ?? 10000), 'Ω')} (${pos}%)`;
    }
    case 'capacitor':
      return formatSI(Number(p.capacitance ?? 1e-6), 'F');
    case 'inductor':
      return formatSI(Number(p.inductance ?? 1e-3), 'H');
    case 'vsource_dc':
      return formatVoltage(Number(p.voltage ?? 5));
    case 'vsource_ac':
      return `${formatVoltage(Number(p.amplitude ?? 10))} / ${formatSI(Number(p.frequency ?? 60), 'Hz')}`;
    case 'vsource_pwm':
      return `PWM ${formatSI(Number(p.frequency ?? 5000), 'Hz')} ${Math.round(Number(p.duty ?? 0.5) * 100)}%`;
    case 'isource_dc':
      return formatCurrent(Number(p.current ?? 0.01));
    case 'clock':
      return formatSI(Number(p.frequency ?? 2), 'Hz');
    case 'zener':
      return `${p.vz ?? 5.1}V`;
    case 'regulator':
      return `${p.vOut ?? 5}V`;
    default:
      return '';
  }
}
