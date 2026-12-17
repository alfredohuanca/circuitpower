/**
 * Biblioteca de símbolos vectoriales propios con soporte dual:
 * - IEC 60617 (por defecto)
 * - ANSI / IEEE 315
 * Coordenadas en unidades de rejilla (grid units); se escalan por `u` (px por unidad).
 */

import { getControllerLayout } from '../core/controllerLayout';
import { getMcuBoardSpec } from '../mcu/boards';
import { getPlcLayout, normalizePlcAddress } from '../plc/layout';
import { formatCurrent, formatFreq, formatPower, formatSI, formatVoltage } from '../core/si';
import type { ComponentDefinition, SymbolStandard } from '../core/types';

const UI_FONT = "'Segoe UI', system-ui, -apple-system, sans-serif";
const MONO_FONT = "'Cascadia Mono', 'Consolas', ui-monospace, monospace";

export interface SymbolDrawOptions {
  standard: SymbolStandard;
  strokeColor: string;
  bodyColor?: string;
  fillBg?: string;
  pinColors?: string[];
  params?: Record<string, number | string | boolean>;
  liveState?: Record<string, number | boolean | string>;
  visualState?: Record<string, number | boolean | string>;
  measuredV?: number;
  measuredI?: number;
  measuredP?: number;
  unitPx: number;
  showPinNames?: boolean;
}

const SEVEN_SEG_MAP: Record<number, number[]> = {
  0: [1, 1, 1, 1, 1, 1, 0],
  1: [0, 1, 1, 0, 0, 0, 0],
  2: [1, 1, 0, 1, 1, 0, 1],
  3: [1, 1, 1, 1, 0, 0, 1],
  4: [0, 1, 1, 0, 0, 1, 1],
  5: [1, 0, 1, 1, 0, 1, 1],
  6: [1, 0, 1, 1, 1, 1, 1],
  7: [1, 1, 1, 0, 0, 0, 0],
  8: [1, 1, 1, 1, 1, 1, 1],
  9: [1, 1, 1, 1, 0, 1, 1],
  10: [1, 1, 1, 0, 1, 1, 1], // A
  11: [0, 0, 1, 1, 1, 1, 1], // b
  12: [1, 0, 0, 1, 1, 1, 0], // C
  13: [0, 1, 1, 1, 1, 0, 1], // d
  14: [1, 0, 0, 1, 1, 1, 1], // E
  15: [1, 0, 0, 0, 1, 1, 1], // F
};

/**
 * Dibuja el símbolo centrado en (0, 0) en el contexto ya transformado.
 */
export function drawComponentSymbol(
  ctx: CanvasRenderingContext2D,
  def: ComponentDefinition,
  opts: SymbolDrawOptions
): void {
  const u = opts.unitPx;
  const isIEC = opts.standard === 'IEC';
  const stroke = opts.bodyColor ?? opts.strokeColor;
  const pCol = (idx: number) => opts.pinColors?.[idx] ?? stroke;
  const effectiveParams: Record<string, number | string | boolean> = {};
  for (const p of def.params) {
    effectiveParams[p.key] = p.defaultValue;
  }
  if (opts.params) {
    Object.assign(effectiveParams, opts.params);
  }

  ctx.save();
  ctx.lineWidth = Math.max(1.5, u * 0.1);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = stroke;
  ctx.fillStyle = stroke;

  const line = (x1: number, y1: number, x2: number, y2: number, col?: string) => {
    ctx.beginPath();
    if (col) ctx.strokeStyle = col;
    ctx.moveTo(x1 * u, y1 * u);
    ctx.lineTo(x2 * u, y2 * u);
    ctx.stroke();
    ctx.strokeStyle = stroke;
  };

  const circle = (cx: number, cy: number, r: number, fill = false, col?: string) => {
    ctx.beginPath();
    ctx.arc(cx * u, cy * u, r * u, 0, Math.PI * 2);
    if (fill) {
      if (col) ctx.fillStyle = col;
      ctx.fill();
      ctx.fillStyle = stroke;
    } else {
      if (col) ctx.strokeStyle = col;
      ctx.stroke();
      ctx.strokeStyle = stroke;
    }
  };

  switch (def.symbolId) {
    case 'resistor':
    case 'resistor_var': {
      line(-2, 0, -1, 0, pCol(0));
      line(1, 0, 2, 0, pCol(1));
      if (isIEC) {
        ctx.strokeRect(-1 * u, -0.4 * u, 2 * u, 0.8 * u);
      } else {
        ctx.beginPath();
        ctx.moveTo(-1 * u, 0);
        const pts = [-0.8, -0.5, -0.2, 0.1, 0.4, 0.7, 1.0];
        pts.forEach((px, i) => {
          const py = i === pts.length - 1 ? 0 : i % 2 === 0 ? -0.4 : 0.4;
          ctx.lineTo(px * u, py * u);
        });
        ctx.stroke();
      }
      if (def.symbolId === 'resistor_var') {
        line(-0.8, 0.7, 0.8, -0.7);
      }
      break;
    }

    case 'potentiometer': {
      line(-2, 0, -1, 0, pCol(0));
      line(1, 0, 2, 0, pCol(1));
      if (isIEC) {
        ctx.strokeRect(-1 * u, -0.4 * u, 2 * u, 0.8 * u);
      } else {
        ctx.beginPath();
        ctx.moveTo(-1 * u, 0);
        [-0.75, -0.45, -0.15, 0.15, 0.45, 0.75, 1].forEach((px, i) => {
          ctx.lineTo(px * u, (i === 6 ? 0 : i % 2 === 0 ? -0.35 : 0.35) * u);
        });
        ctx.stroke();
      }
      // Posición visual del cursor en vivo
      const pos = Number(opts.liveState?.position ?? effectiveParams.position ?? 0.5);
      const wx = -0.8 + pos * 1.6;
      line(0, -2, 0, -1.1, pCol(2));
      line(0, -1.1, wx, -1.1, pCol(2));
      line(wx, -1.1, wx, -0.45, pCol(2));
      // Flecha del cursor
      ctx.beginPath();
      ctx.moveTo(wx * u, -0.42 * u);
      ctx.lineTo((wx - 0.18) * u, -0.75 * u);
      ctx.lineTo((wx + 0.18) * u, -0.75 * u);
      ctx.closePath();
      ctx.fillStyle = pCol(2);
      ctx.fill();
      break;
    }

    case 'capacitor':
    case 'capacitor_pol':
    case 'capacitor_var': {
      line(-2, 0, -0.25, 0, pCol(0));
      line(0.25, 0, 2, 0, pCol(1));
      line(-0.25, -0.75, -0.25, 0.75, pCol(0));
      if (def.symbolId === 'capacitor_pol' && !isIEC) {
        ctx.beginPath();
        ctx.strokeStyle = pCol(1);
        ctx.arc(0.95 * u, 0, 0.9 * u, Math.PI * 0.72, Math.PI * 1.28);
        ctx.stroke();
      } else {
        line(0.25, -0.75, 0.25, 0.75, pCol(1));
      }
      if (def.symbolId === 'capacitor_pol') {
        // Signo +
        line(-0.85, -0.55, -0.55, -0.55);
        line(-0.7, -0.7, -0.7, -0.4);
      }
      if (def.symbolId === 'capacitor_var') {
        line(-0.7, 0.7, 0.7, -0.7);
      }
      break;
    }

    case 'inductor': {
      line(-2, 0, -1.2, 0, pCol(0));
      line(1.2, 0, 2, 0, pCol(1));
      ctx.beginPath();
      for (let i = 0; i < 4; i++) {
        const cx = -0.9 + i * 0.6;
        ctx.arc(cx * u, 0, 0.3 * u, Math.PI, 0, false);
      }
      ctx.stroke();
      break;
    }

    case 'transformer': {
      line(-2, -1, -0.8, -1, pCol(0));
      line(-2, 1, -0.8, 1, pCol(1));
      line(0.8, -1, 2, -1, pCol(2));
      line(0.8, 1, 2, 1, pCol(3));
      // Bobina primaria
      ctx.beginPath();
      for (let i = 0; i < 4; i++) {
        ctx.arc(-0.8 * u, (-0.75 + i * 0.5) * u, 0.25 * u, -Math.PI / 2, Math.PI / 2, false);
      }
      ctx.stroke();
      // Núcleo
      line(-0.15, -1.1, -0.15, 1.1);
      line(0.15, -1.1, 0.15, 1.1);
      // Bobina secundaria
      ctx.beginPath();
      for (let i = 0; i < 4; i++) {
        ctx.arc(0.8 * u, (-0.75 + i * 0.5) * u, 0.25 * u, Math.PI / 2, -Math.PI / 2, false);
      }
      ctx.stroke();
      break;
    }

    case 'vsource_dc':
    case 'vsource_ac':
    case 'vsource_pwm':
    case 'isource_dc': {
      line(0, -2, 0, -0.9, pCol(0));
      line(0, 0.9, 0, 2, pCol(1));
      circle(0, 0, 0.9);
      if (def.symbolId === 'vsource_dc') {
        line(-0.22, -0.42, 0.22, -0.42);
        line(0, -0.64, 0, -0.2);
        line(-0.22, 0.45, 0.22, 0.45);
      } else if (def.symbolId === 'vsource_ac') {
        ctx.beginPath();
        ctx.moveTo(-0.5 * u, 0);
        ctx.bezierCurveTo(-0.25 * u, -0.55 * u, -0.05 * u, -0.55 * u, 0, 0);
        ctx.bezierCurveTo(0.05 * u, 0.55 * u, 0.25 * u, 0.55 * u, 0.5 * u, 0);
        ctx.stroke();
      } else if (def.symbolId === 'vsource_pwm') {
        ctx.beginPath();
        ctx.moveTo(-0.55 * u, 0.25 * u);
        ctx.lineTo(-0.3 * u, 0.25 * u);
        ctx.lineTo(-0.3 * u, -0.3 * u);
        ctx.lineTo(0.15 * u, -0.3 * u);
        ctx.lineTo(0.15 * u, 0.25 * u);
        ctx.lineTo(0.55 * u, 0.25 * u);
        ctx.stroke();
      } else {
        line(0, 0.45, 0, -0.45);
        line(-0.22, -0.2, 0, -0.48);
        line(0.22, -0.2, 0, -0.48);
      }
      break;
    }

    case 'battery': {
      line(0, -2, 0, -0.4, pCol(0));
      line(0, 0.4, 0, 2, pCol(1));
      line(-0.65, -0.4, 0.65, -0.4, pCol(0));
      ctx.lineWidth = Math.max(2.5, u * 0.16);
      line(-0.35, -0.08, 0.35, -0.08);
      ctx.lineWidth = Math.max(1.5, u * 0.1);
      line(-0.65, 0.12, 0.65, 0.12);
      ctx.lineWidth = Math.max(2.5, u * 0.16);
      line(-0.35, 0.4, 0.35, 0.4, pCol(1));
      break;
    }

    case 'vsource_3phase': {
      ctx.strokeRect(-1.2 * u, -2.3 * u, 2.4 * u, 4.6 * u);
      line(1.2, -2, 2, -2, pCol(0));
      line(1.2, 0, 2, 0, pCol(1));
      line(1.2, 2, 2, 2, pCol(2));
      line(-2, 0, -1.2, 0, pCol(3));
      ctx.font = `700 ${Math.round(u * 0.56)}px ${UI_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('3~', 0, 0);
      break;
    }

    case 'controlled_src': {
      line(-2, -1, -1, -1, pCol(0));
      line(-2, 1, -1, 1, pCol(1));
      line(1, -1, 2, -1, pCol(2));
      line(1, 1, 2, 1, pCol(3));
      ctx.beginPath();
      ctx.moveTo(0, -1.2 * u);
      ctx.lineTo(1.1 * u, 0);
      ctx.lineTo(0, 1.2 * u);
      ctx.lineTo(-1.1 * u, 0);
      ctx.closePath();
      ctx.stroke();
      break;
    }

    case 'diode':
    case 'diode_schottky':
    case 'zener':
    case 'led': {
      line(-2, 0, -0.5, 0, pCol(0));
      line(0.5, 0, 2, 0, pCol(1));
      ctx.beginPath();
      ctx.moveTo(-0.5 * u, -0.55 * u);
      ctx.lineTo(0.5 * u, 0);
      ctx.lineTo(-0.5 * u, 0.55 * u);
      ctx.closePath();
      if (def.symbolId === 'led') {
        const bright = Number(opts.visualState?.brightness ?? 0);
        const ledCol = String(def.fixedParams?.ledColor ?? '#ff3333');
        if (bright > 0.05) {
          ctx.save();
          ctx.shadowColor = ledCol;
          ctx.shadowBlur = 18 * bright;
          ctx.fillStyle = ledCol;
          ctx.fill();
          ctx.restore();
        }
      }
      ctx.stroke();
      line(0.5, -0.55, 0.5, 0.55);
      if (def.symbolId === 'zener') {
        line(0.5, -0.55, 0.2, -0.75);
        line(0.5, 0.55, 0.8, 0.75);
      } else if (def.symbolId === 'diode_schottky') {
        line(0.5, -0.55, 0.75, -0.55);
        line(0.75, -0.55, 0.75, -0.35);
        line(0.5, 0.55, 0.25, 0.55);
        line(0.25, 0.55, 0.25, 0.35);
      } else if (def.symbolId === 'led') {
        line(0.1, -0.75, 0.55, -1.2);
        line(0.45, -0.65, 0.9, -1.1);
      }
      break;
    }

    case 'bridge_rectifier': {
      line(-2, -1, -1.1, -1, pCol(0));
      line(-2, 1, -1.1, 1, pCol(1));
      line(1.1, -1, 2, -1, pCol(2));
      line(1.1, 1, 2, 1, pCol(3));
      ctx.strokeRect(-1.1 * u, -1.4 * u, 2.2 * u, 2.8 * u);
      ctx.font = `700 ${Math.round(u * 0.52)}px ${UI_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('~', -0.65 * u, -0.85 * u);
      ctx.fillText('~', -0.65 * u, 0.85 * u);
      ctx.fillText('+', 0.65 * u, -0.85 * u);
      ctx.fillText('−', 0.65 * u, 0.85 * u);
      break;
    }

    case 'bjt_npn':
    case 'bjt_pnp': {
      circle(0.2, 0, 1.15);
      line(-2, 0, -0.25, 0, pCol(0));
      ctx.lineWidth = Math.max(2.2, u * 0.14);
      line(-0.25, -0.7, -0.25, 0.7);
      ctx.lineWidth = Math.max(1.5, u * 0.1);
      line(-0.25, -0.35, 1, -1.2, pCol(1));
      line(1, -1.2, 1, -2, pCol(1));
      line(-0.25, 0.35, 1, 1.2, pCol(2));
      line(1, 1.2, 1, 2, pCol(2));
      // Flecha emisor
      ctx.beginPath();
      if (def.symbolId === 'bjt_npn') {
        ctx.moveTo(0.85 * u, 1.1 * u);
        ctx.lineTo(0.35 * u, 1.02 * u);
        ctx.lineTo(0.55 * u, 0.65 * u);
      } else {
        ctx.moveTo(-0.1 * u, 0.45 * u);
        ctx.lineTo(0.42 * u, 0.55 * u);
        ctx.lineTo(0.22 * u, 0.92 * u);
      }
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'mosfet_n':
    case 'mosfet_p':
    case 'jfet_n':
    case 'igbt': {
      circle(0.2, 0, 1.25);
      line(-2, 0, -0.5, 0, pCol(0));
      line(-0.5, -0.65, -0.5, 0.65, pCol(0)); // Compuerta aislada
      if (def.symbolId === 'igbt') {
        // Canal vertical + colector/emisor tipo BJT
        ctx.lineWidth = Math.max(2.2, u * 0.14);
        line(-0.15, -0.7, -0.15, 0.7);
        ctx.lineWidth = Math.max(1.5, u * 0.1);
        line(-0.15, -0.35, 1, -1.2, pCol(1));
        line(1, -1.2, 1, -2, pCol(1));
        line(-0.15, 0.35, 1, 1.2, pCol(2));
        line(1, 1.2, 1, 2, pCol(2));
        // Flecha emisor IGBT
        ctx.beginPath();
        ctx.moveTo(0.85 * u, 1.1 * u);
        ctx.lineTo(0.38 * u, 1.02 * u);
        ctx.lineTo(0.55 * u, 0.68 * u);
        ctx.closePath();
        ctx.fill();

        // Diodo antiparalelo integrado (Emisor -> Colector)
        const hasDiode = Boolean(effectiveParams.hasDiode ?? def.fixedParams?.hasDiode ?? false);
        if (hasDiode) {
          const dx = 1.85;
          line(1, 1.3, dx, 1.3, pCol(2));
          line(dx, 1.3, dx, 0.22, pCol(2));
          line(dx, -0.22, dx, -1.3, pCol(1));
          line(dx, -1.3, 1, -1.3, pCol(1));
          circle(1, 1.3, 0.08, true, pCol(2));
          circle(1, -1.3, 0.08, true, pCol(1));
          ctx.fillStyle = stroke;
          ctx.beginPath();
          ctx.moveTo(dx * u, -0.22 * u);
          ctx.lineTo((dx - 0.24) * u, 0.22 * u);
          ctx.lineTo((dx + 0.24) * u, 0.22 * u);
          ctx.closePath();
          ctx.fill();
          line(dx - 0.26, -0.22, dx + 0.26, -0.22, pCol(1));
        }
      } else {
        line(-0.15, -0.7, -0.15, -0.25);
        line(-0.15, -0.15, -0.15, 0.15);
        line(-0.15, 0.25, -0.15, 0.7);
        line(-0.15, -0.5, 1, -0.5, pCol(1));
        line(1, -0.5, 1, -2, pCol(1));
        line(-0.15, 0.5, 1, 0.5, pCol(2));
        line(1, 0.5, 1, 2, pCol(2));
        line(-0.15, 0, 1, 0, pCol(2));
        line(1, 0, 1, 0.5, pCol(2));

        // Diodo parásito de cuerpo en MOSFET (N-ch: S->D, P-ch: D->S)
        const hasBodyDiode =
          def.symbolId !== 'jfet_n' && Boolean(effectiveParams.hasBodyDiode ?? false);
        if (hasBodyDiode) {
          const dx = 1.75;
          const isP = def.symbolId === 'mosfet_p';
          line(1, 1.15, dx, 1.15, pCol(2));
          line(dx, 1.15, dx, 0.2, pCol(2));
          line(dx, -0.2, dx, -1.15, pCol(1));
          line(dx, -1.15, 1, -1.15, pCol(1));
          circle(1, 1.15, 0.08, true, pCol(2));
          circle(1, -1.15, 0.08, true, pCol(1));
          ctx.fillStyle = stroke;
          ctx.beginPath();
          if (isP) {
            ctx.moveTo(dx * u, 0.2 * u);
            ctx.lineTo((dx - 0.22) * u, -0.2 * u);
            ctx.lineTo((dx + 0.22) * u, -0.2 * u);
          } else {
            ctx.moveTo(dx * u, -0.2 * u);
            ctx.lineTo((dx - 0.22) * u, 0.2 * u);
            ctx.lineTo((dx + 0.22) * u, 0.2 * u);
          }
          ctx.closePath();
          ctx.fill();
          const barY = isP ? 0.2 : -0.2;
          line(dx - 0.24, barY, dx + 0.24, barY, isP ? pCol(2) : pCol(1));
        }
      }
      break;
    }

    case 'igbt_half_bridge': {
      ctx.strokeRect(-2.2 * u, -2.5 * u, 4.4 * u, 5 * u);
      line(0, -3, 0, -2.5, pCol(0));
      line(0, 2.5, 0, 3, pCol(1));
      line(2.2, 0, 3, 0, pCol(2));
      line(-3, -2, -2.2, -2, pCol(3));
      line(-3, 2, -2.2, 2, pCol(4));
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const title = def.name === 'IGBT-HALF-BRIDGE' ? 'IGBT 1/2' : def.name;
      ctx.font = `700 ${Math.round(u * (title.length > 9 ? 0.36 : 0.54))}px ${UI_FONT}`;
      ctx.fillText(title, -0.2 * u, -0.35 * u, 3.8 * u);
      ctx.font = `600 ${Math.round(u * 0.42)}px ${UI_FONT}`;
      ctx.fillText(def.name === 'IGBT-HALF-BRIDGE' ? 'BRIDGE' : '2×IGBT+D', -0.2 * u, 0.36 * u);
      ctx.font = `600 ${Math.round(u * 0.4)}px ${UI_FONT}`;
      ctx.textAlign = 'left';
      ctx.fillText('GH', -2.0 * u, -2 * u);
      ctx.fillText('GL', -2.0 * u, 2 * u);
      ctx.textAlign = 'right';
      ctx.fillText('OUT', 2.0 * u, 0);
      break;
    }

    case 'igbt_3phase': {
      ctx.strokeRect(-3 * u, -3.5 * u, 6 * u, 7 * u);
      line(0, -4, 0, -3.5, pCol(0));
      line(0, 3.5, 0, 4, pCol(1));
      line(3, -2, 4, -2, pCol(2));
      line(3, 0, 4, 0, pCol(3));
      line(3, 2, 4, 2, pCol(4));
      for (let i = 0; i < 6; i++) {
        line(-4, -3 + i, -3, -3 + i, pCol(5 + i));
      }
      ctx.font = `700 ${Math.round(u * 0.58)}px ${UI_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('3-PHASE', 0, -0.35 * u);
      ctx.fillText('IGBT INV', 0, 0.45 * u);
      break;
    }

    case 'scr':
    case 'triac':
    case 'diac': {
      if (def.symbolId === 'diac') {
        line(-2, 0, -0.5, 0, pCol(0));
        line(0.5, 0, 2, 0, pCol(1));
        ctx.strokeRect(-0.5 * u, -0.5 * u, 1 * u, 1 * u);
      } else {
        line(1, -2, 1, -0.5, pCol(1));
        line(1, 0.5, 1, 2, pCol(2));
        line(-2, 0, 0.4, 0.5, pCol(0));
        ctx.beginPath();
        ctx.moveTo(0.4 * u, -0.5 * u);
        ctx.lineTo(1.6 * u, -0.5 * u);
        ctx.lineTo(1 * u, 0.5 * u);
        ctx.closePath();
        ctx.stroke();
        line(0.4, 0.5, 1.6, 0.5);
      }
      break;
    }

    case 'optocoupler': {
      ctx.strokeRect(-1.2 * u, -1.5 * u, 2.4 * u, 3 * u);
      line(-2, -1, -1.2, -1, pCol(0));
      line(-2, 1, -1.2, 1, pCol(1));
      line(1.2, -1, 2, -1, pCol(2));
      line(1.2, 1, 2, 1, pCol(3));
      ctx.font = `600 ${Math.round(u * 0.44)}px ${UI_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('OPTO', 0, 0);
      break;
    }

    case 'opamp': {
      line(-2, -1, -1.2, -1, pCol(0));
      line(-2, 1, -1.2, 1, pCol(1));
      line(1.2, 0, 2, 0, pCol(2));
      ctx.beginPath();
      ctx.moveTo(-1.2 * u, -1.5 * u);
      ctx.lineTo(1.2 * u, 0);
      ctx.lineTo(-1.2 * u, 1.5 * u);
      ctx.closePath();
      ctx.stroke();
      ctx.font = `700 ${Math.round(u * 0.54)}px ${UI_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('+', -0.78 * u, -0.95 * u);
      ctx.fillText('−', -0.78 * u, 0.95 * u);
      break;
    }

    case 'regulator': {
      ctx.strokeRect(-1.2 * u, -0.9 * u, 2.4 * u, 1.8 * u);
      line(-2, 0, -1.2, 0, pCol(0));
      line(1.2, 0, 2, 0, pCol(1));
      line(0, 0.9, 0, 2, pCol(2));
      ctx.font = `700 ${Math.round(u * 0.46)}px ${UI_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('REG', 0, 0);
      break;
    }

    case 'switch_spst':
    case 'pushbutton_no':
    case 'pushbutton_nc': {
      const closed = Boolean(
        opts.liveState?.closed ??
          (opts.params?.closed !== undefined
            ? opts.params.closed
            : effectiveParams.closed ?? def.symbolId === 'pushbutton_nc')
      );
      line(-2, 0, -0.8, 0, pCol(0));
      line(0.8, 0, 2, 0, pCol(1));
      circle(-0.8, 0, 0.15, true, pCol(0));
      circle(0.8, 0, 0.15, true, pCol(1));
      if (closed) {
        line(-0.8, 0, 0.8, 0, pCol(0));
      } else {
        line(-0.8, 0, 0.7, -0.65);
      }
      if (def.symbolId.startsWith('pushbutton')) {
        line(0, -0.45, 0, -1.0);
        line(-0.4, -1.0, 0.4, -1.0);
      }
      break;
    }

    case 'switch_spdt': {
      const pos = Boolean(opts.liveState?.position ?? effectiveParams.position ?? false);
      line(-2, 0, -0.8, 0, pCol(0));
      line(0.8, -1, 2, -1, pCol(1));
      line(0.8, 1, 2, 1, pCol(2));
      circle(-0.8, 0, 0.14, true);
      circle(0.8, -1, 0.14, true);
      circle(0.8, 1, 0.14, true);
      line(-0.8, 0, 0.8, pos ? -1 : 1);
      break;
    }

    case 'relay': {
      const closed = Boolean(opts.visualState?.closed ?? false);
      ctx.strokeRect(-1.3 * u, -1.2 * u, 1.0 * u, 2.4 * u);
      line(-2, -1, -1.3, -1, pCol(0));
      line(-2, 1, -1.3, 1, pCol(1));
      line(-0.3, 0, 0.6, 0); // Enlace mecánico
      line(1.2, 0, 2, 0, pCol(2));
      line(1.2, -2, 2, -2, pCol(3));
      line(1.2, 2, 2, 2, pCol(4));
      line(1.2, 0, 0.7, closed ? -1.8 : 1.8);
      break;
    }

    case 'contactor': {
      const closed = Boolean(opts.visualState?.closed ?? false);
      ctx.strokeRect(-3.4 * u, -1.5 * u, 6.8 * u, 3 * u);
      for (const pin of def.pins) {
        const yIn = pin.y < 0 ? -1.5 : 1.5;
        line(pin.x, pin.y, pin.x, yIn);
      }
      ctx.font = `700 ${Math.round(u * 0.52)}px ${UI_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(closed ? 'KM [ON]' : 'KM [OFF]', 0, 0);
      break;
    }

    case 'fuse': {
      const blown = Boolean(opts.visualState?.blown ?? false);
      line(-2, 0, -1, 0, pCol(0));
      line(1, 0, 2, 0, pCol(1));
      ctx.strokeRect(-1 * u, -0.4 * u, 2 * u, 0.8 * u);
      if (!blown) {
        line(-1, 0, 1, 0);
      } else {
        ctx.strokeStyle = '#ff3333';
        line(-0.4, -0.35, 0.4, 0.35, '#ff3333');
        line(-0.4, 0.35, 0.4, -0.35, '#ff3333');
      }
      break;
    }

    case 'motor_dc': {
      line(0, -2, 0, -1.1, pCol(0));
      line(0, 1.1, 0, 2, pCol(1));
      circle(0, 0, 1.1);
      ctx.font = `700 ${Math.round(u * 0.75)}px ${UI_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('M', 0, -0.05 * u);
      const rpm = opts.visualState?.rpm;
      if (rpm !== undefined) {
        ctx.font = `600 ${Math.round(u * 0.4)}px ${MONO_FONT}`;
        ctx.fillText(`${rpm} rpm`, 0, 0.65 * u);
      }
      break;
    }

    case 'lamp': {
      const bright = Number(opts.visualState?.brightness ?? 0);
      line(-2, 0, -0.8, 0, pCol(0));
      line(0.8, 0, 2, 0, pCol(1));
      if (bright > 0.05) {
        ctx.save();
        ctx.fillStyle = `rgba(255, 220, 60, ${Math.min(0.9, bright)})`;
        ctx.shadowColor = '#ffdd44';
        ctx.shadowBlur = 20 * bright;
        circle(0, 0, 0.8, true);
        ctx.restore();
      }
      circle(0, 0, 0.8);
      line(-0.55, -0.55, 0.55, 0.55);
      line(-0.55, 0.55, 0.55, -0.55);
      break;
    }

    case 'gate_and':
    case 'gate_or':
    case 'gate_nand':
    case 'gate_nor':
    case 'gate_xor':
    case 'gate_xnor':
    case 'gate_not':
    case 'gate_buffer': {
      const is1 = def.symbolId === 'gate_not' || def.symbolId === 'gate_buffer';
      const hasBubble = ['gate_not', 'gate_nand', 'gate_nor', 'gate_xnor'].includes(def.symbolId);
      if (is1) {
        line(-2, 0, -1, 0, pCol(0));
        line(hasBubble ? 1.3 : 1, 0, 2, 0, pCol(1));
      } else {
        line(-2, -1, -1, -1, pCol(0));
        line(-2, 1, -1, 1, pCol(1));
        line(hasBubble ? 1.3 : 1, 0, 2, 0, pCol(2));
      }

      if (isIEC) {
        ctx.strokeRect(-1 * u, -1.2 * u, 2 * u, 2.4 * u);
        const symMap: Record<string, string> = {
          gate_and: '&',
          gate_nand: '&',
          gate_or: '≥1',
          gate_nor: '≥1',
          gate_xor: '=1',
          gate_xnor: '=1',
          gate_not: '1',
          gate_buffer: '1',
        };
        ctx.font = `700 ${Math.round(u * 0.62)}px ${UI_FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(symMap[def.symbolId] ?? '', 0, 0);
      } else if (is1) {
        ctx.beginPath();
        ctx.moveTo(-1 * u, -0.9 * u);
        ctx.lineTo(0.95 * u, 0);
        ctx.lineTo(-1 * u, 0.9 * u);
        ctx.closePath();
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(-1 * u, -1.1 * u);
        ctx.lineTo(0, -1.1 * u);
        ctx.arc(0, 0, 1.1 * u, -Math.PI / 2, Math.PI / 2);
        ctx.lineTo(-1 * u, 1.1 * u);
        ctx.closePath();
        ctx.stroke();
      }
      if (hasBubble) circle(1.15, 0, 0.18);
      break;
    }

    case 'ff_d':
    case 'ff_jk':
    case 'counter_4bit':
    case 'ic_block': {
      const h = def.symbolId === 'counter_4bit' ? 2.5 : 1.8;
      ctx.strokeRect(-1.3 * u, -h * u, 2.6 * u, h * 2 * u);
      ctx.textBaseline = 'middle';
      let hasLeftMid = false;
      let hasRightMid = false;
      def.pins.forEach((pin, idx) => {
        const xEdge = pin.x < 0 ? -1.3 : pin.x > 0 ? 1.3 : pin.x;
        const yEdge = pin.y < -h ? -h : pin.y > h ? h : pin.y;
        line(pin.x, pin.y, xEdge, yEdge, pCol(idx));
        if (pin.x < 0 && Math.abs(pin.y) < 0.5) hasLeftMid = true;
        if (pin.x > 0 && Math.abs(pin.y) < 0.5) hasRightMid = true;
        ctx.font = `600 ${Math.round(u * 0.36)}px ${UI_FONT}`;
        ctx.textAlign = pin.x < 0 ? 'left' : pin.x > 0 ? 'right' : 'center';
        ctx.fillText(
          pin.name,
          (pin.x < 0 ? -1.18 : pin.x > 0 ? 1.18 : 0) * u,
          (pin.y < -h ? -h + 0.35 : pin.y > h ? h - 0.35 : pin.y) * u
        );
      });
      ctx.font = `700 ${Math.round(u * 0.4)}px ${UI_FONT}`;
      ctx.textAlign = 'center';
      const titleX = hasRightMid && !hasLeftMid ? -0.28 * u : hasLeftMid && !hasRightMid ? 0.28 * u : 0;
      const titleMaxW = hasLeftMid || hasRightMid ? 1.35 * u : 2.1 * u;
      ctx.fillText(def.name.slice(0, 8), titleX, 0, titleMaxW);
      break;
    }

    case 'seven_seg': {
      ctx.strokeRect(-1.2 * u, -2.5 * u, 2.8 * u, 5 * u);
      def.pins.forEach((pin, idx) => {
        line(pin.x, pin.y, -1.2, pin.y, pCol(idx));
      });
      const val = Number(opts.visualState?.value ?? 0) & 0xf;
      const segs = SEVEN_SEG_MAP[val] ?? SEVEN_SEG_MAP[0];
      const onCol = '#ff2222';
      const offCol = 'rgba(120, 40, 40, 0.25)';
      ctx.lineWidth = Math.max(3, u * 0.2);
      const segCoords: [number, number, number, number][] = [
        [-0.4, -1.6, 0.8, -1.6], // a
        [0.85, -1.5, 0.85, -0.1], // b
        [0.85, 0.1, 0.85, 1.5], // c
        [-0.4, 1.6, 0.8, 1.6], // d
        [-0.45, 0.1, -0.45, 1.5], // e
        [-0.45, -1.5, -0.45, -0.1], // f
        [-0.4, 0, 0.8, 0], // g
      ];
      segCoords.forEach(([x1, y1, x2, y2], idx) => {
        line(x1, y1, x2, y2, segs[idx] ? onCol : offCol);
      });
      break;
    }

    case 'logic_input': {
      const state = Boolean(opts.liveState?.state ?? effectiveParams.state ?? false);
      line(0.4, 0, 1, 0, pCol(0));
      ctx.strokeRect(-0.8 * u, -0.6 * u, 1.2 * u, 1.2 * u);
      ctx.fillStyle = state ? '#22ee55' : '#888';
      ctx.font = `700 ${Math.round(u * 0.7)}px ${MONO_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(state ? '1' : '0', -0.2 * u, 0.03 * u);
      break;
    }

    case 'logic_probe': {
      const logic = Number(opts.visualState?.logic ?? 0);
      line(-1, 0, -0.4, 0, pCol(0));
      circle(0.2, 0, 0.6);
      ctx.fillStyle = logic ? '#22ee55' : '#ff4444';
      ctx.font = `700 ${Math.round(u * 0.65)}px ${MONO_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(logic), 0.2 * u, 0.03 * u);
      break;
    }

    case 'clock': {
      line(0.4, 0, 1, 0, pCol(0));
      ctx.strokeRect(-0.9 * u, -0.65 * u, 1.3 * u, 1.3 * u);
      ctx.beginPath();
      ctx.moveTo(-0.7 * u, 0.25 * u);
      ctx.lineTo(-0.45 * u, 0.25 * u);
      ctx.lineTo(-0.45 * u, -0.25 * u);
      ctx.lineTo(-0.05 * u, -0.25 * u);
      ctx.lineTo(-0.05 * u, 0.25 * u);
      ctx.lineTo(0.2 * u, 0.25 * u);
      ctx.stroke();
      break;
    }

    case 'voltmeter':
    case 'voltmeter_ac':
    case 'ammeter':
    case 'ammeter_ac':
    case 'ohmmeter': {
      line(-2, 0, -0.98, 0, pCol(0));
      line(0.98, 0, 2, 0, pCol(1));
      circle(0, 0, 0.98);
      const letter =
        def.symbolId === 'voltmeter'
          ? 'V'
          : def.symbolId === 'voltmeter_ac'
            ? 'V~'
            : def.symbolId === 'ammeter'
              ? 'A'
              : def.symbolId === 'ammeter_ac'
                ? 'A~'
                : 'Ω';
      ctx.font = `700 ${Math.round(u * 0.52)}px ${UI_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(letter, 0, -0.3 * u);
      let valText = '';
      if (def.symbolId === 'voltmeter') {
        valText = formatVoltage(opts.measuredV ?? 0);
      } else if (def.symbolId === 'voltmeter_ac') {
        valText = formatVoltage(Number(opts.visualState?.rms ?? 0));
      } else if (def.symbolId === 'ammeter') {
        valText = formatCurrent(opts.measuredI ?? 0);
      } else if (def.symbolId === 'ammeter_ac') {
        valText = formatCurrent(Number(opts.visualState?.rms ?? 0));
      } else {
        const ohms = Number(opts.visualState?.ohms ?? -1);
        valText = ohms < 0 || ohms > 5e7 ? 'OL' : formatSI(ohms, 'Ω', 2);
      }
      ctx.font = `600 ${Math.round(u * 0.38)}px ${MONO_FONT}`;
      ctx.fillText(valText, 0, 0.36 * u, 1.8 * u);
      break;
    }

    case 'wattmeter': {
      ctx.strokeRect(-1.35 * u, -1.45 * u, 2.7 * u, 2.9 * u);
      line(-2, -1, -1.35, -1, pCol(0));
      line(1.35, -1, 2, -1, pCol(1));
      line(-2, 1, -1.35, 1, pCol(2));
      line(1.35, 1, 2, 1, pCol(3));
      ctx.textBaseline = 'middle';
      ctx.font = `600 ${Math.round(u * 0.3)}px ${UI_FONT}`;
      ctx.textAlign = 'left';
      ctx.fillText('I+', -1.22 * u, -1 * u);
      ctx.fillText('V+', -1.22 * u, 1 * u);
      ctx.textAlign = 'right';
      ctx.fillText('I−', 1.22 * u, -1 * u);
      ctx.fillText('V−', 1.22 * u, 1 * u);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#38bdf8';
      ctx.font = `700 ${Math.round(u * 0.5)}px ${UI_FONT}`;
      ctx.fillText('W', 0, -0.35 * u);
      const pVal =
        opts.visualState?.pAvg !== undefined
          ? Number(opts.visualState.pAvg)
          : (opts.measuredP ?? 0);
      ctx.fillStyle = '#22c55e';
      ctx.font = `600 ${Math.round(u * 0.38)}px ${MONO_FONT}`;
      ctx.fillText(formatPower(pVal), 0, 0.35 * u, 2.4 * u);
      break;
    }

    case 'freq_counter': {
      line(-2, 0, -1.3, 0, pCol(0));
      line(1.3, 0, 2, 0, pCol(1));
      ctx.strokeRect(-1.3 * u, -1.0 * u, 2.6 * u, 2.0 * u);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#38bdf8';
      ctx.font = `700 ${Math.round(u * 0.38)}px ${UI_FONT}`;
      ctx.fillText('FREQ / PWM', 0, -0.58 * u, 2.4 * u);
      const hz = Number(opts.visualState?.freqHz ?? 0);
      const dutyPct = Number(opts.visualState?.dutyPct ?? 0);
      ctx.fillStyle = '#22c55e';
      ctx.font = `700 ${Math.round(u * 0.42)}px ${MONO_FONT}`;
      ctx.fillText(hz > 0.1 ? formatFreq(hz) : '0 Hz', 0, 0.02 * u, 2.4 * u);
      ctx.fillStyle = '#94a3b8';
      ctx.font = `600 ${Math.round(u * 0.34)}px ${MONO_FONT}`;
      ctx.fillText(`D: ${dutyPct}%`, 0, 0.58 * u, 2.4 * u);
      break;
    }

    case 'multimeter': {
      line(-2, 0, -1.25, 0, pCol(0));
      line(1.25, 0, 2, 0, pCol(1));
      ctx.strokeRect(-1.25 * u, -1.05 * u, 2.5 * u, 2.1 * u);
      const mode = String(opts.visualState?.mode ?? effectiveParams.mode ?? 'v_dc');
      const modeLbl: Record<string, string> = {
        v_dc: 'DMM V=',
        v_ac: 'DMM V~',
        i_dc: 'DMM A=',
        i_ac: 'DMM A~',
        ohm: 'DMM Ω',
      };
      let readTxt = '0';
      if (mode === 'v_dc') readTxt = formatVoltage(opts.measuredV ?? 0);
      else if (mode === 'v_ac') readTxt = formatVoltage(Number(opts.visualState?.rms ?? 0));
      else if (mode === 'i_dc') readTxt = formatCurrent(opts.measuredI ?? 0);
      else if (mode === 'i_ac') readTxt = formatCurrent(Number(opts.visualState?.rms ?? 0));
      else {
        const ohms = Number(opts.visualState?.ohms ?? -1);
        readTxt = ohms < 0 || ohms > 5e7 ? 'OL' : formatSI(ohms, 'Ω', 2);
      }
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#f59e0b';
      ctx.font = `700 ${Math.round(u * 0.38)}px ${UI_FONT}`;
      ctx.fillText(modeLbl[mode] ?? 'DMM', 0, -0.52 * u, 2.3 * u);
      ctx.fillStyle = '#22c55e';
      ctx.font = `700 ${Math.round(u * 0.44)}px ${MONO_FONT}`;
      ctx.fillText(readTxt, 0, 0.25 * u, 2.3 * u);
      break;
    }

    case 'oscilloscope': {
      ctx.strokeRect(-1.4 * u, -1.55 * u, 3.2 * u, 3.1 * u);
      line(-2, -1, -1.4, -1, pCol(0));
      line(-2, 0, -1.4, 0, pCol(1));
      line(-2, 1, -1.4, 1, pCol(2));
      // Pantalla miniatura verde/oscura
      ctx.fillStyle = '#071118';
      ctx.fillRect(-0.8 * u, -1.25 * u, 2.35 * u, 1.55 * u);
      ctx.strokeRect(-0.8 * u, -1.25 * u, 2.35 * u, 1.55 * u);
      // Onda decorativa
      ctx.beginPath();
      ctx.strokeStyle = '#00ff44';
      ctx.moveTo(-0.65 * u, -0.45 * u);
      ctx.bezierCurveTo(-0.2 * u, -1.1 * u, 0.25 * u, 0.15 * u, 0.8 * u, -0.55 * u);
      ctx.lineTo(1.35 * u, -0.45 * u);
      ctx.stroke();
      ctx.strokeStyle = stroke;

      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillStyle = stroke;
      ctx.font = `600 ${Math.round(u * 0.32)}px ${UI_FONT}`;
      ctx.fillText('A', -1.28 * u, -1 * u);
      ctx.fillText('B', -1.28 * u, 0);
      ctx.fillText('G', -1.28 * u, 1 * u);

      const vA = Number(opts.visualState?.vA ?? 0);
      const vB = Number(opts.visualState?.vB ?? 0);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#00ff44';
      ctx.font = `600 ${Math.round(u * 0.34)}px ${MONO_FONT}`;
      ctx.fillText(`A:${formatVoltage(vA)}`, 0.38 * u, 0.68 * u, 2.3 * u);
      ctx.fillStyle = '#ffee22';
      ctx.fillText(`B:${formatVoltage(vB)}`, 0.38 * u, 1.18 * u, 2.3 * u);
      break;
    }

    case 'logic_analyzer': {
      ctx.strokeRect(-1.4 * u, -2.5 * u, 3.0 * u, 5.0 * u);
      const ys = [-2, -1, 1, 2];
      const bits = [
        Number(opts.visualState?.d0 ?? 0),
        Number(opts.visualState?.d1 ?? 0),
        Number(opts.visualState?.d2 ?? 0),
        Number(opts.visualState?.d3 ?? 0),
      ];
      ctx.textBaseline = 'middle';
      for (let idx = 0; idx < 4; idx++) {
        line(-2, ys[idx], -1.4, ys[idx], pCol(idx));
        ctx.textAlign = 'left';
        ctx.fillStyle = stroke;
        ctx.font = `600 ${Math.round(u * 0.34)}px ${UI_FONT}`;
        ctx.fillText(`D${idx}`, -1.22 * u, ys[idx] * u);
        circle(0.95, ys[idx], 0.24, true, bits[idx] ? '#22c55e' : '#334155');
      }
      ctx.textAlign = 'center';
      ctx.fillStyle = '#38bdf8';
      ctx.font = `700 ${Math.round(u * 0.4)}px ${MONO_FONT}`;
      ctx.fillText(`0x${String(opts.visualState?.hex ?? '0')}`, 0.1 * u, 0);
      break;
    }

    case 'probe_v':
    case 'probe_i': {
      if (def.symbolId === 'probe_i') {
        line(-2, 0, 2, 0, pCol(0));
      }
      circle(0, 0, 0.35, true, '#00ccff');
      ctx.font = `700 ${Math.round(u * 0.44)}px ${MONO_FONT}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#00ccff';
      const txt =
        def.symbolId === 'probe_v'
          ? formatVoltage(opts.measuredV ?? 0)
          : formatCurrent(opts.measuredI ?? 0);
      ctx.fillText(txt, 0.5 * u, -0.45 * u);
      break;
    }

    case 'ground':
    case 'ground_chassis': {
      line(0, 0, 0, 0.65, pCol(0));
      line(-0.65, 0.65, 0.65, 0.65, pCol(0));
      line(-0.4, 0.95, 0.4, 0.95, pCol(0));
      line(-0.18, 1.25, 0.18, 1.25, pCol(0));
      break;
    }

    case 'vcc':
    case 'terminal': {
      line(0, 0, 0, -0.7, pCol(0));
      if (def.symbolId === 'vcc') {
        line(-0.5, -0.7, 0.5, -0.7, pCol(0));
      } else {
        circle(0, -0.9, 0.22);
      }
      break;
    }

    case 'sensor_fuel_0_10v': {
      // Sensor nivel de combustible 4 pines (1:+24V arriba, 2:0V, 3:0-10V, 4:FULL abajo)
      ctx.strokeRect(-2.4 * u, -1.4 * u, 4.8 * u, 2.8 * u);
      line(0, -2, 0, -1.4, pCol(0));
      line(-2, 1.4, -2, 2, pCol(1));
      line(0, 1.4, 0, 2, pCol(2));
      line(2, 1.4, 2, 2, pCol(3));

      const levelPct = Number(opts.visualState?.value ?? opts.liveState?.value ?? effectiveParams.value ?? 50);
      const vOut = Number(opts.visualState?.vOut ?? 0);
      const powered = Boolean(opts.visualState?.powered ?? false);
      const fullClosed = Boolean(opts.visualState?.fullClosed ?? false);
      const hasLive = opts.visualState !== undefined;

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = stroke;
      ctx.font = `600 ${Math.round(u * 0.34)}px ${UI_FONT}`;
      ctx.fillText('1:+24V', 0, -1.02 * u);
      ctx.fillText('2:0V', -1.85 * u, 1.04 * u);
      ctx.fillText('3:OUT', 0, 1.04 * u);
      ctx.fillText('4:LL', 1.85 * u, 1.04 * u);

      // Barra lateral de nivel combustible
      ctx.strokeRect(-2.15 * u, -0.75 * u, 0.38 * u, 1.35 * u);
      const fillH = Math.max(0, Math.min(1, levelPct / 100)) * (1.35 * u - 2);
      if (fillH > 0.5) {
        ctx.fillStyle = fullClosed ? '#22c55e' : '#38bdf8';
        ctx.fillRect(-2.15 * u + 1, 0.6 * u - 1 - fillH, 0.38 * u - 2, fillH);
      }

      ctx.fillStyle = '#38bdf8';
      ctx.font = `700 ${Math.round(u * 0.48)}px ${UI_FONT}`;
      ctx.fillText(`FUEL ${Math.round(levelPct)}%`, 0.2 * u, -0.34 * u);

      if (hasLive) {
        ctx.fillStyle = powered ? (fullClosed ? '#22c55e' : '#38bdf8') : '#f59e0b';
        ctx.font = `600 ${Math.round(u * 0.4)}px ${MONO_FONT}`;
        ctx.fillText(
          powered ? `${vOut.toFixed(2)} V${fullClosed ? ' [LLENO]' : ''}` : 'SIN +24V',
          0.2 * u,
          0.32 * u,
          3.4 * u
        );
      } else {
        ctx.fillStyle = stroke;
        ctx.font = `500 ${Math.round(u * 0.36)}px ${UI_FONT}`;
        ctx.fillText('0–10 VDC', 0.2 * u, 0.32 * u);
      }
      break;
    }

    case 'sensor_prox_3w': {
      // Sensor inductivo de proximidad 3 hilos PNP (1:+24V, 3:0V, 4:OUT)
      ctx.strokeRect(-1.7 * u, -1.25 * u, 3.4 * u, 2.5 * u);
      line(-1, -2, -1, -1.25, pCol(0));
      line(1, -2, 1, -1.25, pCol(1));
      line(0, 1.25, 0, 2, pCol(2));

      const active = Boolean(opts.visualState?.active ?? opts.liveState?.active ?? effectiveParams.active ?? false);
      const powered = Boolean(opts.visualState?.powered ?? false);
      const hasLive = opts.visualState !== undefined;
      const rangeMm = Number(def.fixedParams?.rangeMm ?? 0);

      // Diamante inductivo IEC a la izquierda
      ctx.beginPath();
      ctx.moveTo(-1.05 * u, -0.35 * u);
      ctx.lineTo(-0.55 * u, 0);
      ctx.lineTo(-1.05 * u, 0.35 * u);
      ctx.lineTo(-1.55 * u, 0);
      ctx.closePath();
      ctx.stroke();

      // Contacto interno animado
      line(0.1, -0.55, 0.1, -0.2);
      line(0.1, 0.25, 0.1, 0.65);
      if (active && (!hasLive || powered)) {
        line(0.1, -0.2, 0.1, 0.25, '#22c55e');
      } else {
        line(0.1, 0.25, -0.22, -0.18);
      }

      // LED indicador integrado
      circle(1.18, 0.62, 0.2, true, hasLive ? (powered && active ? '#f97316' : powered ? '#334155' : '#475569') : '#64748b');

      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      ctx.fillStyle = stroke;
      ctx.font = `700 ${Math.round(u * 0.34)}px ${UI_FONT}`;
      ctx.fillText('1', -1 * u, -0.92 * u);
      ctx.fillText('3', 1 * u, -0.92 * u);
      ctx.fillText('4', 0, 0.92 * u);

      ctx.fillStyle = hasLive ? (powered && active ? '#22c55e' : '#94a3b8') : '#38bdf8';
      ctx.font = `600 ${Math.round(u * 0.34)}px ${MONO_FONT}`;
      ctx.fillText(
        hasLive
          ? powered
            ? active
              ? '+24V'
              : '0V'
            : 'OFF'
          : rangeMm
            ? `${rangeMm}mm`
            : def.fixedParams?.sensorKind === 'lube'
              ? 'LUBE'
              : 'PNP',
        0.95 * u,
        -0.1 * u
      );
      break;
    }

    case 'sensor_level_3w': {
      // Sensor de nivel 3 hilos (Bedia NPN / Giro PNP / Engrase)
      ctx.strokeRect(-1.7 * u, -1.25 * u, 3.4 * u, 2.5 * u);
      line(-1, -2, -1, -1.25, pCol(0));
      line(1, -2, 1, -1.25, pCol(1));
      line(0, 1.25, 0, 2, pCol(2));

      const active = Boolean(opts.visualState?.active ?? opts.liveState?.active ?? effectiveParams.active ?? false);
      const powered = Boolean(opts.visualState?.powered ?? false);
      const hasLive = opts.visualState !== undefined;
      const pinLabels = String(def.fixedParams?.pinLabels ?? '+,-,S').split(',');
      const medium = String(def.fixedParams?.medium ?? 'NIVEL');

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = stroke;
      ctx.font = `700 ${Math.round(u * 0.34)}px ${UI_FONT}`;
      ctx.fillText(pinLabels[0] ?? '+', -1 * u, -0.92 * u);
      ctx.fillText(pinLabels[1] ?? '-', 1 * u, -0.92 * u);
      ctx.fillText(pinLabels[2] ?? 'S', 0, 0.92 * u);

      // Onda de nivel de fluido
      ctx.beginPath();
      ctx.moveTo(-1.35 * u, 0.05 * u);
      ctx.quadraticCurveTo(-0.85 * u, -0.25 * u, -0.35 * u, 0.05 * u);
      ctx.quadraticCurveTo(0.15 * u, 0.35 * u, 0.65 * u, 0.05 * u);
      ctx.strokeStyle = active ? '#22c55e' : '#f59e0b';
      ctx.stroke();
      ctx.strokeStyle = stroke;

      ctx.fillStyle = '#38bdf8';
      ctx.font = `600 ${Math.round(u * 0.3)}px ${UI_FONT}`;
      ctx.fillText(medium, 0, -0.45 * u, 3.1 * u);

      ctx.fillStyle = hasLive ? (powered ? (active ? '#22c55e' : '#f59e0b') : '#64748b') : stroke;
      ctx.font = `700 ${Math.round(u * 0.36)}px ${MONO_FONT}`;
      const staticLevelOut = String(def.fixedParams?.outputType ?? '').startsWith('npn') ? 'NPN' : 'PNP';
      const statusTxt = hasLive
        ? !powered
          ? 'OFF'
          : def.fixedParams?.sensorKind === 'level_grease'
            ? active
              ? 'ACTIVO'
              : 'REPOSO'
            : active
              ? 'OK'
              : 'BAJO'
        : staticLevelOut;
      ctx.fillText(statusTxt, 0.85 * u, 0.45 * u, 1.5 * u);
      break;
    }

    case 'sw_contam':
    case 'sw_thermostat':
    case 'sw_pressure':
    case 'sw_seat': {
      // Interruptor binario industrial 2 hilos vertical con símbolo IEC izquierdo
      const hasLive = opts.visualState !== undefined;
      const isNC = Boolean(def.fixedParams?.normallyClosed ?? false);
      const closed = Boolean(
        opts.visualState?.closed ??
          opts.liveState?.closed ??
          (opts.params?.closed !== undefined ? opts.params.closed : isNC)
      );
      const val = Number(opts.visualState?.value ?? opts.liveState?.value ?? effectiveParams.value ?? 0);
      const unit = String(def.fixedParams?.unit ?? '');
      const closeAt = Number(effectiveParams.closeAt ?? 0);
      const openAt = Number(effectiveParams.openAt ?? 0);

      line(0, -2, 0, -0.8, pCol(0));
      line(0, 0.8, 0, 2, pCol(1));
      circle(0, -0.8, 0.12, true, pCol(0));
      circle(0, 0.8, 0.12, true, pCol(1));

      if (closed) {
        line(0, -0.8, isNC ? 0.12 : 0, 0.8, '#22c55e');
      } else {
        line(0, 0.8, -0.62, -0.7);
      }

      // Enlace mecánico hacia actuador izquierdo
      ctx.setLineDash([3, 3]);
      line(-0.32, 0, -0.95, 0);
      ctx.setLineDash([]);

      // Caja actuador izquierdo según familia
      ctx.strokeRect(-1.85 * u, -0.45 * u, 0.9 * u, 0.9 * u);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (def.symbolId === 'sw_contam') {
        const dots: [number, number][] = [
          [-1.6, -0.2], [-1.35, -0.15], [-1.15, -0.22],
          [-1.55, 0.1], [-1.25, 0.08], [-1.4, 0.25],
        ];
        for (const [dx, dy] of dots) circle(dx, dy, 0.06, true, closed ? '#f59e0b' : stroke);
      } else if (def.symbolId === 'sw_thermostat') {
        ctx.fillStyle = closed ? '#f59e0b' : stroke;
        ctx.font = `700 ${Math.round(u * 0.44)}px ${UI_FONT}`;
        ctx.fillText('ϑ', -1.4 * u, 0);
      } else if (def.symbolId === 'sw_pressure') {
        ctx.fillStyle = closed ? '#22c55e' : stroke;
        ctx.font = `700 ${Math.round(u * 0.44)}px ${UI_FONT}`;
        ctx.fillText('P', -1.4 * u, 0);
      } else {
        ctx.fillStyle = closed ? '#22c55e' : stroke;
        ctx.font = `700 ${Math.round(u * 0.34)}px ${UI_FONT}`;
        ctx.fillText('SEAT', -1.4 * u, 0);
      }

      ctx.textAlign = 'left';
      ctx.fillStyle = hasLive ? (closed ? '#22c55e' : '#94a3b8') : '#38bdf8';
      ctx.font = `600 ${Math.round(u * 0.34)}px ${MONO_FONT}`;
      if (unit) {
        const lineTop = hasLive
          ? `${Math.round(val * 10) / 10} ${unit}`
          : isNC
            ? `<${openAt}${unit}`
            : `≥${closeAt}${unit}`;
        ctx.fillText(lineTop, 0.3 * u, -0.22 * u);
        ctx.fillText(hasLive ? (closed ? 'CERRADO' : 'ABIERTO') : isNC ? 'NC' : 'NA', 0.3 * u, 0.28 * u);
      } else {
        ctx.fillText(hasLive ? (closed ? 'CERRADO' : 'ABIERTO') : 'NA', 0.3 * u, 0);
      }
      break;
    }

    case 'rocker_switch': {
      // Interruptor basculante de cabina con 1/2 polos y doble LED (7-8 y 10-9)
      const variant = String(def.fixedParams?.rockerVariant ?? '1p_onoff');
      const pos = Number(opts.visualState?.pos ?? opts.liveState?.pos ?? effectiveParams.pos ?? 0);
      const led1On = Boolean(opts.visualState?.led1On ?? false);
      const led2On = Boolean(opts.visualState?.led2On ?? false);
      const isDouble = variant === '2p_onoff' || variant === 'wiper_dpdt';
      const isTwoWay = variant === '2w_mom' || variant === 'wiper_dpdt';

      const xL = variant === 'wiper_dpdt' ? -4.5 : variant === '2p_onoff' ? -3.6 : variant === '2w_mom' ? -2.6 : -1.8;
      const xR = variant === '2w_mom' || variant === 'wiper_dpdt' ? 4.6 : 3.7;
      ctx.strokeRect(xL * u, -2.0 * u, (xR - xL) * u, 4.0 * u);

      def.pins.forEach((pin, idx) => {
        const yEdge = pin.y < 0 ? -2.0 : 2.0;
        line(pin.x, pin.y, pin.x, yEdge, pCol(idx));
        ctx.fillStyle = stroke;
        ctx.font = `600 ${Math.round(u * 0.3)}px ${UI_FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(pin.name.split('(')[0], pin.x * u, (pin.y < 0 ? -1.62 : 1.62) * u);
      });

      const drawPole = (xCenter: number, closedTop: boolean, closedBot: boolean) => {
        if (isTwoWay) {
          line(xCenter, 1.3, xCenter, 0.65);
          line(xCenter - 1, -1.3, xCenter - 1, -0.55);
          line(xCenter + 1, -1.3, xCenter + 1, -0.55);
          const xDest = closedTop ? xCenter + 1 : closedBot ? xCenter - 1 : xCenter;
          line(xCenter, 0.65, xDest, closedTop || closedBot ? -0.55 : -0.35, closedTop || closedBot ? '#22c55e' : stroke);
        } else {
          line(xCenter, -1.3, xCenter, -0.55);
          line(xCenter, 1.3, xCenter, 0.55);
          if (closedTop) line(xCenter, -0.55, xCenter, 0.55, '#22c55e');
          else line(xCenter, 0.55, xCenter - 0.55, -0.45);
        }
      };

      if (variant === '1p_mom' || variant === '1p_onoff') {
        drawPole(-1, pos !== 0, false);
      } else if (variant === '2w_mom') {
        drawPole(-1, pos === 1, pos === -1);
      } else if (variant === '2p_onoff') {
        drawPole(-3, pos !== 0, false);
        drawPole(-1, pos !== 0, false);
      } else if (variant === 'wiper_dpdt') {
        drawPole(-3, pos === 1, pos === -1);
        drawPole(0, pos === 1, pos === -1);
      }

      const drawLedCell = (lx: number, lit: boolean, lbl: string) => {
        line(lx, -1.3, lx, -0.45);
        line(lx, 0.45, lx, 1.3);
        ctx.beginPath();
        ctx.moveTo(lx * u - 0.35 * u, -0.45 * u);
        ctx.lineTo(lx * u + 0.35 * u, -0.45 * u);
        ctx.lineTo(lx * u, 0.45 * u);
        ctx.closePath();
        ctx.fillStyle = lit ? '#facc15' : 'rgba(148,163,184,0.2)';
        ctx.fill();
        ctx.stroke();
        line(lx - 0.4, 0.45, lx + 0.4, 0.45);
        ctx.fillStyle = lit ? '#facc15' : stroke;
        ctx.font = `600 ${Math.round(u * 0.28)}px ${UI_FONT}`;
        ctx.fillText(lbl, lx * u, 0.92 * u);
      };

      const l1X = isTwoWay ? 2 : 1;
      const l2X = isTwoWay ? 4 : 3;
      drawLedCell(l1X, led1On, 'ILU');
      drawLedCell(l2X, led2On, isDouble ? 'EST' : 'LED');
      break;
    }

    case 'relay_dpdt': {
      // Relé doble contacto DPDT IEC (A1/A2 bobina, 11/14/12 y 21/24/22)
      const closed = Boolean(opts.visualState?.closed ?? false);
      ctx.strokeRect(-2.3 * u, -1.2 * u, 1.0 * u, 2.4 * u);
      line(-3, -1, -2.3, -1, pCol(0));
      line(-3, 1, -2.3, 1, pCol(1));
      ctx.setLineDash([3, 3]);
      line(-1.3, 0, 2.5, 0);
      ctx.setLineDash([]);

      // Contacto 1 (x=1)
      line(0.3, 0, 1, 0, pCol(2));
      line(0.3, -2, 1, -2, pCol(3));
      line(0.3, 2, 1, 2, pCol(4));
      line(0.3, 0, -0.15, closed ? -1.8 : 1.8, closed ? '#22c55e' : stroke);

      // Contacto 2 (x=3)
      line(2.3, 0, 3, 0, pCol(5));
      line(2.3, -2, 3, -2, pCol(6));
      line(2.3, 2, 3, 2, pCol(7));
      line(2.3, 0, 1.85, closed ? -1.8 : 1.8, closed ? '#22c55e' : stroke);

      ctx.font = `700 ${Math.round(u * 0.34)}px ${UI_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('A1', -1.8 * u, -0.75 * u);
      ctx.fillText('A2', -1.8 * u, 0.75 * u);
      ctx.fillText('DPDT', -1.8 * u, 0);
      break;
    }

    case 'relay_spst': {
      // Relé de potencia SPST-NO IEC (A1/A2 bobina, 1-2 contacto alta corriente)
      const closed = Boolean(opts.visualState?.closed ?? false);
      const rating = String(def.fixedParams?.ratingLabel ?? 'PWR');
      ctx.strokeRect(-1.3 * u, -1.1 * u, 1.0 * u, 2.2 * u);
      line(-2, -1, -1.3, -1, pCol(0));
      line(-2, 1, -1.3, 1, pCol(1));
      ctx.setLineDash([3, 3]);
      line(-0.3, 0, 0.75, 0);
      ctx.setLineDash([]);

      line(0.85, -1, 2, -1, pCol(2));
      line(0.85, 1, 2, 1, pCol(3));
      circle(0.85, -1, 0.14, true);
      circle(0.85, 1, 0.14, true);
      if (closed) line(0.85, -1, 0.85, 1, '#22c55e');
      else line(0.85, 1, 0.35, -0.8);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#38bdf8';
      ctx.font = `700 ${Math.round(u * 0.34)}px ${UI_FONT}`;
      ctx.fillText(rating, 0.35 * u, -1.45 * u);
      break;
    }

    case 'diode_dual': {
      // Módulo encapsulado de doble diodo (A1->K1, A2->K2)
      ctx.strokeRect(-1.35 * u, -1.65 * u, 2.7 * u, 3.3 * u);
      const drawHalf = (yy: number, idxA: number, idxK: number) => {
        line(-2, yy, -0.45, yy, pCol(idxA));
        line(0.45, yy, 2, yy, pCol(idxK));
        ctx.beginPath();
        ctx.moveTo(-0.45 * u, (yy - 0.48) * u);
        ctx.lineTo(-0.45 * u, (yy + 0.48) * u);
        ctx.lineTo(0.45 * u, yy * u);
        ctx.closePath();
        ctx.stroke();
        line(0.45, yy - 0.48, 0.45, yy + 0.48);
      };
      drawHalf(-1, 0, 1);
      drawHalf(1, 2, 3);
      break;
    }

    case 'dcdc_converter': {
      // Conversor DC-DC 24V -> 12V con diagonal IEC y lectura en vivo
      const active = Boolean(opts.visualState?.active ?? false);
      const vOut = Number(opts.visualState?.vOut ?? 0);
      const hasLive = opts.visualState !== undefined;
      ctx.strokeRect(-1.4 * u, -1.4 * u, 2.8 * u, 2.8 * u);
      line(-2, -1, -1.4, -1, pCol(0));
      line(-2, 1, -1.4, 1, pCol(1));
      line(1.4, -1, 2, -1, pCol(2));
      line(1.4, 1, 2, 1, pCol(3));
      line(-1.4, 1.4, 1.4, -1.4);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = stroke;
      ctx.font = `700 ${Math.round(u * 0.36)}px ${UI_FONT}`;
      ctx.fillText('24V=', -0.55 * u, -0.68 * u);
      ctx.fillStyle = hasLive ? (active ? '#22c55e' : '#f59e0b') : '#38bdf8';
      ctx.font = `700 ${Math.round(u * 0.36)}px ${MONO_FONT}`;
      ctx.fillText(
        hasLive ? (active ? `${vOut.toFixed(1)}V` : 'OFF') : `${Number(effectiveParams.vOut ?? 12)}V=`,
        0.55 * u,
        0.68 * u
      );
      break;
    }

    case 'sensor_temp_4_20ma': {
      // Símbolo IEC industrial tipo -3B10 (transmisor 2 hilos 4–20 mA, Pin 1 = L+, Pin 2 = OUT)
      ctx.strokeRect(-2.4 * u, -1.6 * u, 4.8 * u, 2.8 * u);
      // Pin 1 (L+, abajo derecha) y Pin 2 (OUT, abajo izquierda) con borneras circulares
      line(1, 1.38, 1, 2, pCol(0));
      line(-1, 1.38, -1, 2, pCol(1));
      circle(1, 1.2, 0.16, false, pCol(0));
      circle(-1, 1.2, 0.16, false, pCol(1));

      const minV = Number(effectiveParams.minVal ?? -50);
      const maxV = Number(effectiveParams.maxVal ?? 150);
      const iMinMa = Math.round(Number(effectiveParams.iMin ?? 0.004) * 1000);
      const iMaxMa = Math.round(Number(effectiveParams.iMax ?? 0.02) * 1000);
      const unit = String(def.fixedParams?.unit ?? '°C');
      const curVal = Number(opts.visualState?.value ?? opts.liveState?.value ?? effectiveParams.value ?? 20);
      const curMa =
        opts.visualState?.currentMa !== undefined
          ? Number(opts.visualState.currentMa)
          : (opts.measuredI ?? 0) * 1000;
      const hasLive = opts.visualState !== undefined;
      const saturated = Boolean(opts.visualState?.saturated ?? false);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = stroke;
      ctx.font = `600 ${Math.round(u * 0.4)}px ${UI_FONT}`;
      ctx.fillText(`${minV}..${maxV}${unit} / ${iMinMa}-${iMaxMa}mA`, 0, -1.12 * u, 4.5 * u);

      // Valor de temperatura actual
      ctx.fillStyle = '#38bdf8';
      ctx.font = `700 ${Math.round(u * 0.56)}px ${UI_FONT}`;
      ctx.fillText(`${Math.round(curVal * 10) / 10} ${unit}`, 0, -0.35 * u);

      // Corriente de lazo regulada en vivo
      if (hasLive) {
        ctx.fillStyle = saturated ? '#f59e0b' : '#22c55e';
        ctx.font = `600 ${Math.round(u * 0.46)}px ${MONO_FONT}`;
        ctx.fillText(
          saturated ? `${curMa.toFixed(2)} mA (!)` : `${curMa.toFixed(2)} mA`,
          0,
          0.32 * u
        );
      } else {
        ctx.fillStyle = stroke;
        ctx.font = `500 ${Math.round(u * 0.38)}px ${UI_FONT}`;
        ctx.fillText('2 hilos M12', 0, 0.28 * u);
      }

      // Numeración de bornes IEC: 2 (OUT) a la izquierda, 1 (L+) a la derecha
      ctx.fillStyle = stroke;
      ctx.font = `700 ${Math.round(u * 0.42)}px ${UI_FONT}`;
      ctx.fillText('2', -1 * u, 0.82 * u);
      ctx.fillText('1', 1 * u, 0.82 * u);
      break;
    }

    case 'sensor_volt': {
      // Transmisor analógico 3 hilos 0,2–4,8 V (V+ arriba, OUT derecha, GND abajo)
      ctx.strokeRect(-1.4 * u, -1.2 * u, 2.8 * u, 2.4 * u);
      line(0, -2, 0, -1.2, pCol(0));
      line(1.4, 0, 2, 0, pCol(1));
      line(0, 1.2, 0, 2, pCol(2));

      const minV = Number(effectiveParams.minVal ?? 0);
      const maxV = Number(effectiveParams.maxVal ?? 250);
      const vMinOut = Number(effectiveParams.vMinOut ?? 0.2);
      const vMaxOut = Number(effectiveParams.vMaxOut ?? 4.8);
      const unit = String(def.fixedParams?.unit ?? 'bar');
      const curVal = Number(opts.visualState?.value ?? opts.liveState?.value ?? effectiveParams.value ?? 125);
      const vOut = Number(opts.visualState?.vOut ?? 0);
      const powered = Boolean(opts.visualState?.powered ?? false);
      const hasLive = opts.visualState !== undefined;

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = stroke;
      ctx.font = `600 ${Math.round(u * 0.34)}px ${UI_FONT}`;
      ctx.fillText(`${vMinOut}-${vMaxOut}V`, 0, -0.78 * u, 2.5 * u);

      ctx.fillStyle = '#38bdf8';
      ctx.font = `700 ${Math.round(u * 0.48)}px ${UI_FONT}`;
      ctx.fillText(`${Math.round(curVal * 10) / 10} ${unit}`, 0, -0.08 * u, 2.5 * u);

      if (hasLive) {
        ctx.fillStyle = powered ? '#22c55e' : '#f59e0b';
        ctx.font = `600 ${Math.round(u * 0.4)}px ${MONO_FONT}`;
        ctx.fillText(powered ? `${vOut.toFixed(2)} V` : 'SIN V+', 0, 0.56 * u, 2.5 * u);
      } else {
        ctx.fillStyle = stroke;
        ctx.font = `500 ${Math.round(u * 0.34)}px ${UI_FONT}`;
        ctx.fillText(`${minV}..${maxV}${unit}`, 0, 0.56 * u, 2.5 * u);
      }
      break;
    }

    case 'valve_prop': {
      // Símbolo electroválvula hidráulica proporcional IEC (bobina + flecha proporcional + apertura)
      line(0, -2, 0, -1.1, pCol(0));
      line(0, 1.1, 0, 2, pCol(1));
      ctx.strokeRect(-1.1 * u, -1.1 * u, 2.2 * u, 2.2 * u);
      // Bobina / diagonal proporcional
      line(-1.1, -1.1, 1.1, 1.1);
      // Flecha diagonal de proporcionalidad
      line(-0.85, 0.85, 0.85, -0.85, '#38bdf8');
      ctx.beginPath();
      ctx.moveTo(0.85 * u, -0.85 * u);
      ctx.lineTo(0.42 * u, -0.75 * u);
      ctx.lineTo(0.75 * u, -0.42 * u);
      ctx.closePath();
      ctx.fillStyle = '#38bdf8';
      ctx.fill();

      const hasLive = opts.visualState !== undefined;
      const pct = Number(opts.visualState?.openingPct ?? 0);
      const curMa = Number(opts.visualState?.currentMa ?? 0);

      // Barra de apertura lateral derecha
      ctx.strokeRect(1.32 * u, -1.0 * u, 0.34 * u, 2.0 * u);
      if (hasLive && pct > 0) {
        const fillH = (2.0 * u - 2) * (Math.max(0, Math.min(100, pct)) / 100);
        ctx.fillStyle = '#22c55e';
        ctx.fillRect(1.32 * u + 1, 1.0 * u - 1 - fillH, 0.34 * u - 2, fillH);
      }

      if (hasLive) {
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = pct > 2 ? '#22c55e' : '#94a3b8';
        ctx.font = `700 ${Math.round(u * 0.44)}px ${UI_FONT}`;
        ctx.fillText(`${pct}%`, 1.82 * u, -0.35 * u);
        ctx.font = `600 ${Math.round(u * 0.38)}px ${MONO_FONT}`;
        ctx.fillText(`${Math.round(curMa)} mA`, 1.82 * u, 0.35 * u);
      } else {
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#38bdf8';
        ctx.font = `700 ${Math.round(u * 0.38)}px ${MONO_FONT}`;
        ctx.fillText(`${Math.round(Number(effectiveParams.coilR ?? 23))}Ω`, 1.82 * u, -0.35 * u);
        ctx.fillStyle = '#94a3b8';
        ctx.font = `600 ${Math.round(u * 0.34)}px ${MONO_FONT}`;
        ctx.fillText(`${Math.round(Number(effectiveParams.iMax ?? 0.65) * 1000)}mA`, 1.82 * u, 0.35 * u);
      }
      break;
    }

    case 'valve_onoff': {
      // Electroválvula solenoide ON/OFF IEC
      line(0, -2, 0, -1.0, pCol(0));
      line(0, 1.0, 0, 2, pCol(1));
      ctx.strokeRect(-1.05 * u, -1.0 * u, 2.1 * u, 2.0 * u);
      line(-1.05, -1.0, 1.05, 1.0);

      const isOpen = Boolean(opts.visualState?.open ?? false);
      const hasLive = opts.visualState !== undefined;
      if (hasLive && isOpen) {
        ctx.save();
        ctx.fillStyle = 'rgba(34, 197, 94, 0.24)';
        ctx.fillRect(-1.05 * u, -1.0 * u, 2.1 * u, 2.0 * u);
        ctx.restore();
      }
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = hasLive ? (isOpen ? '#22c55e' : '#94a3b8') : stroke;
      ctx.font = `700 ${Math.round(u * 0.44)}px ${UI_FONT}`;
      ctx.fillText(hasLive ? (isOpen ? 'ON' : 'OFF') : `${Math.round(Number(effectiveParams.coilR ?? 19))}Ω`, 0, 0);
      break;
    }

    case 'industrial_controller': {
      // Caja IEC dinámica del controlador industrial/móvil (V+, GND + entradas/salidas configurables)
      const layout = getControllerLayout(effectiveParams);
      const halfH = layout.boxHalfH;
      const pY = layout.powerY;

      ctx.strokeRect(-4.2 * u, -halfH * u, 8.4 * u, halfH * 2 * u);
      // Pines de alimentación: 0=V+(0,-pY), 1=GND(0,pY)
      line(0, -pY, 0, -halfH, pCol(0));
      line(0, halfH, 0, pY, pCol(1));

      const hasLive = opts.visualState !== undefined;
      const powered = Boolean(opts.visualState?.powered ?? false);
      const fault = String(opts.visualState?.fault ?? '');
      const src = String(
        opts.visualState?.controlSource ?? opts.liveState?.controlSource ?? effectiveParams.controlSource ?? 'ai_ma'
      );
      const doActive = Boolean(opts.visualState?.doActive ?? false);
      const propMeasMa = Number(opts.visualState?.propMeasMa ?? 0);
      const propDuty = Number(opts.visualState?.propDuty ?? 0);
      const aiMa = Number(opts.visualState?.aiMa ?? 0);
      const aiV = Number(opts.visualState?.aiV ?? 0);
      const inPwmDuty = Number(opts.visualState?.inPwmDuty ?? 0);
      const inFreqHz = Number(opts.visualState?.inFreqHz ?? 0);
      const activeCmd = Number(opts.visualState?.activeCmd ?? 0);
      const vRefVal = Number(effectiveParams.vRef ?? 5);

      ctx.textBaseline = 'middle';
      ctx.font = `600 ${Math.round(u * 0.34)}px ${UI_FONT}`;

      // Pines de entrada dinámicos (lado izquierdo)
      ctx.textAlign = 'left';
      for (let i = 0; i < layout.inputs.length; i++) {
        const pin = layout.pins[2 + i];
        const ch = layout.inputs[i];
        line(-5, pin.y, -4.2, pin.y, pCol(2 + i));
        ctx.fillStyle = stroke;
        ctx.fillText(ch.label, -4.02 * u, pin.y * u, 2.2 * u);
      }

      // Pines de salida dinámicos (lado derecho)
      ctx.textAlign = 'right';
      const outBase = 2 + layout.inputs.length;
      for (let i = 0; i < layout.outputs.length; i++) {
        const pin = layout.pins[outBase + i];
        const ch = layout.outputs[i];
        line(4.2, pin.y, 5, pin.y, pCol(outBase + i));
        ctx.fillStyle = stroke;
        const lbl = ch.kind === 'vref' && ch.label === 'VREF' ? `VREF ${vRefVal}V` : ch.label;
        ctx.fillText(lbl, 4.02 * u, pin.y * u, 2.2 * u);
      }

      // Pines superior e inferior
      ctx.textAlign = 'center';
      ctx.fillStyle = stroke;
      ctx.fillText('V+', 0, -(halfH - 0.45) * u);
      ctx.fillText('GND', 0, (halfH - 0.42) * u);

      // Encabezado del controlador + LED PWR
      const headerY = -(halfH - 1.2) * u;
      ctx.fillStyle = '#38bdf8';
      ctx.font = `700 ${Math.round(u * 0.52)}px ${UI_FONT}`;
      ctx.fillText(def.name, 0, headerY, 4.6 * u);
      circle(2.55, -(halfH - 1.2), 0.18, true, hasLive ? (powered ? '#22c55e' : '#ef4444') : '#64748b');

      // Lectura central en vivo
      if (hasLive) {
        let srcLine = '';
        if (src === 'ai_ma') srcLine = `mA: ${aiMa.toFixed(1)}`;
        else if (src === 'ai_v') srcLine = `V: ${aiV.toFixed(2)}V`;
        else if (src === 'in_pwm') srcLine = `PWM: ${Math.round(inPwmDuty * 100)}%`;
        else if (src === 'in_freq') srcLine = `FRQ: ${Math.round(inFreqHz)}Hz`;
        else if (src === 'manual') srcLine = `MAN: ${Math.round(activeCmd * 100)}%`;
        else {
          const matched = layout.inputs.find((c) => c.id === src);
          srcLine = matched ? matched.label : src;
        }

        ctx.fillStyle = fault ? '#f59e0b' : stroke;
        ctx.font = `600 ${Math.round(u * 0.42)}px ${MONO_FONT}`;
        ctx.fillText(fault || srcLine, 0, -1.7 * u, 3.8 * u);

        ctx.fillStyle = '#94a3b8';
        ctx.font = `600 ${Math.round(u * 0.38)}px ${MONO_FONT}`;
        ctx.fillText(`CMD ${Math.round(activeCmd * 100)}%`, 0, -0.75 * u, 3.8 * u);

        ctx.fillStyle = doActive ? '#22c55e' : '#64748b';
        ctx.font = `700 ${Math.round(u * 0.4)}px ${UI_FONT}`;
        ctx.fillText(`DO: ${doActive ? 'ON' : 'OFF'}`, 0, 0.35 * u, 3.8 * u);

        ctx.fillStyle = propDuty > 0.01 ? '#38bdf8' : '#64748b';
        ctx.font = `700 ${Math.round(u * 0.42)}px ${MONO_FONT}`;
        ctx.fillText(`${Math.round(propMeasMa)} mA`, 0, 1.45 * u, 3.8 * u);

        ctx.fillStyle = '#94a3b8';
        ctx.font = `500 ${Math.round(u * 0.34)}px ${MONO_FONT}`;
        ctx.fillText(`PWM ${Math.round(propDuty * 100)}%`, 0, 2.35 * u, 3.8 * u);
      } else {
        ctx.fillStyle = stroke;
        ctx.font = `500 ${Math.round(u * 0.38)}px ${UI_FONT}`;
        ctx.fillText('ECU / PLC', 0, -1.2 * u);
        ctx.fillText(`${layout.inputs.length} IN / ${layout.outputs.length} OUT`, 0, -0.1 * u);
        ctx.fillText('4-20mA / PWM', 0, 1.0 * u);
      }
      break;
    }

    case 'plc_modular': {
      // Bloque IEC modular del PLC (L+, M + canales DI/AI a la izquierda y DO/AO a la derecha)
      const layout = getPlcLayout(effectiveParams, def.fixedParams);
      const halfH = layout.boxHalfH;
      const pY = layout.powerY;

      ctx.strokeRect(-5.2 * u, -halfH * u, 10.4 * u, halfH * 2 * u);
      // Pines alimentación: 0=L+(0,-pY), 1=M(0,pY)
      line(0, -pY, 0, -halfH, pCol(0));
      line(0, halfH, 0, pY, pCol(1));

      const hasLive = opts.visualState !== undefined;
      const powered = Boolean(opts.visualState?.powered ?? false);
      const cpuRun = Boolean(opts.visualState?.cpuRun ?? effectiveParams.cpuRun ?? true);
      const sf = Boolean(opts.visualState?.sf ?? false);
      const bf = Boolean(opts.visualState?.bf ?? false);
      const execMode = String(
        opts.visualState?.execMode ?? effectiveParams.execMode ?? 'web_ladder'
      );
      const bridgeConnected = Boolean(opts.visualState?.bridgeConnected ?? false);
      const compileError = String(opts.visualState?.compileError ?? '');
      const scanCount = Number(opts.visualState?.scanCount ?? 0);

      let ioSnap: Record<string, number | boolean> = {};
      if (typeof opts.visualState?.ioSnapshotJson === 'string') {
        try {
          ioSnap = JSON.parse(opts.visualState.ioSnapshotJson);
        } catch {
          ioSnap = {};
        }
      }

      ctx.textBaseline = 'middle';
      ctx.font = `600 ${Math.round(u * 0.34)}px ${UI_FONT}`;

      // Entradas izquierda
      ctx.textAlign = 'left';
      for (let i = 0; i < layout.inputs.length; i++) {
        const pin = layout.pins[2 + i];
        const ch = layout.inputs[i];
        const addr = normalizePlcAddress(ch.address);
        line(-6, pin.y, -5.2, pin.y, pCol(2 + i));
        const val = ioSnap[addr];
        const isBoolOn = ch.kind === 'di_24v' && Boolean(val);
        circle(
          -4.82,
          pin.y,
          0.16,
          true,
          !hasLive || !powered
            ? '#334155'
            : ch.kind === 'di_24v'
              ? isBoolOn
                ? '#22c55e'
                : '#1e293b'
              : Number(val ?? 0) < 0
                ? '#ef4444'
                : '#38bdf8'
        );
        ctx.fillStyle = stroke;
        ctx.fillText(addr, -4.45 * u, pin.y * u, 2.0 * u);
        if (hasLive && powered) {
          ctx.fillStyle = ch.kind === 'di_24v' ? (isBoolOn ? '#22c55e' : '#64748b') : '#38bdf8';
          ctx.font = `600 ${Math.round(u * 0.28)}px ${MONO_FONT}`;
          const txt = ch.kind === 'di_24v' ? (isBoolOn ? '1' : '0') : String(val ?? 0);
          ctx.fillText(txt, -2.55 * u, pin.y * u, 1.3 * u);
          ctx.font = `600 ${Math.round(u * 0.34)}px ${UI_FONT}`;
        }
      }

      // Salidas derecha
      ctx.textAlign = 'right';
      const outBase = 2 + layout.inputs.length;
      for (let i = 0; i < layout.outputs.length; i++) {
        const pin = layout.pins[outBase + i];
        const ch = layout.outputs[i];
        const addr = normalizePlcAddress(ch.address);
        line(5.2, pin.y, 6, pin.y, pCol(outBase + i));
        const val = ioSnap[addr];
        const isBoolOn = ch.kind === 'do_24v' && Boolean(val);
        circle(
          4.82,
          pin.y,
          0.16,
          true,
          !hasLive || !powered || !cpuRun
            ? '#334155'
            : ch.kind === 'do_24v'
              ? isBoolOn
                ? '#22c55e'
                : '#1e293b'
              : '#38bdf8'
        );
        ctx.fillStyle = stroke;
        ctx.fillText(addr, 4.45 * u, pin.y * u, 2.0 * u);
        if (hasLive && powered && cpuRun) {
          ctx.fillStyle = ch.kind === 'do_24v' ? (isBoolOn ? '#22c55e' : '#64748b') : '#38bdf8';
          ctx.font = `600 ${Math.round(u * 0.28)}px ${MONO_FONT}`;
          const txt = ch.kind === 'do_24v' ? (isBoolOn ? '1' : '0') : String(val ?? 0);
          ctx.fillText(txt, 2.55 * u, pin.y * u, 1.3 * u);
          ctx.font = `600 ${Math.round(u * 0.34)}px ${UI_FONT}`;
        }
      }

      // Bornes superior e inferior
      ctx.textAlign = 'center';
      ctx.fillStyle = stroke;
      ctx.fillText('L+ 24V', 0, -(halfH - 0.45) * u);
      ctx.fillText('M 0V', 0, (halfH - 0.42) * u);

      // Franja identificativa de familia (TIA S7-1200/1500/ET200 vs STEP 7 S7-300/400)
      const plcProfile = String(def.fixedParams?.plcProfile ?? effectiveParams.plcProfile ?? 's7_400');
      const isModernTia = plcProfile === 's7_1200' || plcProfile === 's7_1500' || plcProfile === 'et200';
      ctx.save();
      ctx.fillStyle = isModernTia ? 'rgba(0, 153, 153, 0.22)' : 'rgba(30, 58, 138, 0.24)';
      ctx.fillRect(-2.45 * u, -(halfH - 0.78) * u, 4.9 * u, 0.72 * u);
      ctx.strokeStyle = isModernTia ? '#00a3a3' : '#60a5fa';
      ctx.lineWidth = Math.max(1, 0.04 * u);
      ctx.strokeRect(-2.45 * u, -(halfH - 0.78) * u, 4.9 * u, 0.72 * u);
      ctx.restore();

      // Cabecera CPU + LEDs PWR / RUN / STOP / SF / BF
      const headerY = -(halfH - 1.15) * u;
      ctx.fillStyle = isModernTia ? '#2dd4bf' : '#60a5fa';
      ctx.font = `700 ${Math.round(u * 0.5)}px ${UI_FONT}`;
      ctx.fillText(def.name, 0, headerY, 4.6 * u);

      const ledY = -(halfH - 1.88);
      const leds: Array<{ x: number; lbl: string; col: string }> = [
        { x: -1.8, lbl: 'PWR', col: hasLive ? (powered ? '#22c55e' : '#ef4444') : '#64748b' },
        { x: -0.9, lbl: 'RUN', col: hasLive && powered && cpuRun ? '#22c55e' : '#334155' },
        { x: 0.0, lbl: 'STOP', col: hasLive && powered && !cpuRun ? '#f59e0b' : '#334155' },
        { x: 0.9, lbl: 'SF', col: hasLive && sf ? '#ef4444' : '#334155' },
        { x: 1.8, lbl: 'BF', col: hasLive && bf ? '#f59e0b' : '#334155' },
      ];
      for (const l of leds) {
        circle(l.x, ledY, 0.13, true, l.col);
        ctx.fillStyle = '#94a3b8';
        ctx.font = `600 ${Math.round(u * 0.22)}px ${UI_FONT}`;
        ctx.fillText(l.lbl, l.x * u, (ledY + 0.35) * u);
      }

      // Micro-display central de estado (estilo pantalla frontal S7-1500 / S7-400)
      ctx.save();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
      ctx.strokeStyle = isModernTia ? 'rgba(45, 212, 191, 0.55)' : 'rgba(96, 165, 250, 0.45)';
      ctx.lineWidth = Math.max(1, 0.03 * u);
      ctx.fillRect(-1.95 * u, -0.82 * u, 3.9 * u, 2.25 * u);
      ctx.strokeRect(-1.95 * u, -0.82 * u, 3.9 * u, 2.25 * u);
      ctx.restore();

      // Bloque central de estado
      const modeLbl =
        execMode === 'online_bridge'
          ? bridgeConnected
            ? 'ONLINE S7'
            : 'ONLINE (OFF)'
          : execMode === 'web_scl'
            ? 'IEC SCL'
            : 'LADDER KOP';

      ctx.fillStyle =
        execMode === 'online_bridge'
          ? bridgeConnected
            ? '#22c55e'
            : '#f59e0b'
          : isModernTia
            ? '#2dd4bf'
            : '#38bdf8';
      ctx.font = `700 ${Math.round(u * 0.38)}px ${MONO_FONT}`;
      ctx.fillText(modeLbl, 0, -0.35 * u, 3.6 * u);

      if (hasLive) {
        ctx.fillStyle = compileError ? '#ef4444' : bf ? '#f59e0b' : '#94a3b8';
        ctx.font = `600 ${Math.round(u * 0.3)}px ${MONO_FONT}`;
        const infoLine = !powered
          ? 'SIN 24 VDC'
          : compileError
            ? 'ERR SCL'
            : bf
              ? 'BF SIN PUENTE'
              : cpuRun
                ? `SCAN #${scanCount}`
                : 'CPU STOP';
        ctx.fillText(infoLine, 0, 0.55 * u, 3.6 * u);
      } else {
        ctx.fillStyle = stroke;
        ctx.font = `500 ${Math.round(u * 0.32)}px ${UI_FONT}`;
        ctx.fillText(`${layout.inputs.length} IN / ${layout.outputs.length} OUT`, 0, 0.45 * u, 3.6 * u);
        ctx.fillText(String(def.fixedParams?.aiRange ?? '0..27648'), 0, 1.15 * u, 3.6 * u);
      }
      break;
    }

    case 'mcu_board': {
      // Placa de desarrollo o microcontrolador programable (Arduino / ESP32 / STM32 / RP2040 / AVR / PIC / 8051)
      const spec = getMcuBoardSpec(def.id);
      const halfW = spec ? spec.boxHalfW : 4;
      const halfH = spec ? spec.boxHalfH : 6;
      const family = spec?.family ?? 'arduino';

      const familyAccent: Record<string, string> = {
        arduino: '#06b6d4',
        esp: '#f97316',
        stm32: '#3b82f6',
        rp2040: '#22c55e',
        avr: '#eab308',
        pic: '#ef4444',
        mcs51: '#a855f7',
      };
      const accent = familyAccent[family] ?? '#38bdf8';

      // Cuerpo principal con borde de acento por familia
      ctx.save();
      ctx.fillStyle =
        family === 'esp'
          ? 'rgba(30, 41, 59, 0.35)'
          : family === 'arduino'
            ? 'rgba(6, 182, 212, 0.08)'
            : family === 'stm32'
              ? 'rgba(59, 130, 246, 0.08)'
              : family === 'rp2040'
                ? 'rgba(34, 197, 94, 0.08)'
                : 'rgba(148, 163, 184, 0.06)';
      ctx.fillRect(-halfW * u, -halfH * u, halfW * 2 * u, halfH * 2 * u);
      ctx.restore();

      ctx.strokeRect(-halfW * u, -halfH * u, halfW * 2 * u, halfH * 2 * u);
      ctx.strokeStyle = accent;
      ctx.strokeRect((-halfW + 0.12) * u, (-halfH + 0.12) * u, (halfW * 2 - 0.24) * u, 1.38 * u);
      ctx.strokeStyle = stroke;

      // Escudo metálico WiFi para ESP o muesca DIP para AVR/PIC/8051
      if (family === 'esp') {
        ctx.strokeRect(-1.1 * u, (-halfH + 1.75) * u, 2.2 * u, 1.45 * u);
        ctx.fillStyle = '#94a3b8';
        ctx.font = `600 ${Math.round(u * 0.24)}px ${MONO_FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('RF WiFi', 0, (-halfH + 2.45) * u);
      } else if (family === 'avr' || family === 'pic' || family === 'mcs51') {
        ctx.beginPath();
        ctx.arc(0, -halfH * u, 0.45 * u, 0, Math.PI);
        ctx.stroke();
      }

      const hasLive = opts.visualState !== undefined;
      const powered = Boolean(opts.visualState?.powered ?? false);
      const ledOn = Boolean(opts.visualState?.ledOn ?? false);
      const compileError = String(opts.visualState?.compileError ?? '');
      let pinSummary: Record<
        string,
        { mode: string; out: boolean; pwm: number; dac: number; v: number; adc: number; dig: boolean }
      > = {};
      if (typeof opts.visualState?.pinSummaryJson === 'string') {
        try {
          pinSummary = JSON.parse(opts.visualState.pinSummaryJson);
        } catch {
          pinSummary = {};
        }
      }

      // Título y specs en cabecera
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = accent;
      ctx.font = `700 ${Math.round(u * 0.44)}px ${UI_FONT}`;
      ctx.fillText(spec?.shortTitle ?? def.name, 0, (-halfH + 0.58) * u, (halfW * 2 - 0.8) * u);

      ctx.fillStyle = '#94a3b8';
      ctx.font = `600 ${Math.round(u * 0.27)}px ${MONO_FONT}`;
      ctx.fillText(
        spec ? `${spec.chip.split(' ')[0]} · ${spec.vLogic}V · ${spec.clockLabel}` : '',
        0,
        (-halfH + 1.12) * u,
        (halfW * 2 - 0.6) * u
      );

      // LEDs PWR y LED_BUILTIN
      const ledRowY = family === 'esp' ? -halfH + 3.5 : -halfH + 1.88;
      circle(-1.05, ledRowY, 0.14, true, hasLive ? (powered ? '#22c55e' : '#ef4444') : '#64748b');
      circle(1.05, ledRowY, 0.14, true, hasLive && ledOn ? '#facc15' : '#334155');
      ctx.fillStyle = '#94a3b8';
      ctx.font = `600 ${Math.round(u * 0.22)}px ${UI_FONT}`;
      ctx.fillText('PWR', -1.05 * u, (ledRowY + 0.34) * u);
      ctx.fillText('L', 1.05 * u, (ledRowY + 0.34) * u);

      if (hasLive && compileError) {
        ctx.fillStyle = '#ef4444';
        ctx.font = `700 ${Math.round(u * 0.28)}px ${MONO_FONT}`;
        ctx.fillText('ERR C++', 0, (ledRowY + 0.82) * u);
      }

      // Dibujo de pines laterales
      const pins = spec?.pins ?? [];
      ctx.font = `600 ${Math.round(u * 0.3)}px ${MONO_FONT}`;
      pins.forEach((p, idx) => {
        const isLeft = p.side === 'left';
        const xEdge = isLeft ? -halfW : halfW;
        const xTip = isLeft ? -(halfW + 1) : halfW + 1;
        line(xEdge, p.y, xTip, p.y, pCol(idx));

        const info = pinSummary[p.id];
        let dotCol = '#334155';
        if (p.caps.includes('power')) dotCol = hasLive && powered ? '#ef4444' : '#64748b';
        else if (p.caps.includes('ground')) dotCol = '#475569';
        else if (hasLive && powered && info) {
          if (info.mode === 'OUTPUT') dotCol = info.out ? '#22c55e' : '#1e293b';
          else if (info.mode === 'PWM' || info.mode === 'DAC') dotCol = '#38bdf8';
          else dotCol = info.dig ? '#22c55e' : '#334155';
        }
        circle(xEdge + (isLeft ? 0.26 : -0.26), p.y, 0.11, true, dotCol);

        ctx.textAlign = isLeft ? 'left' : 'right';
        ctx.fillStyle = p.caps.includes('power')
          ? '#f87171'
          : p.caps.includes('ground')
            ? '#94a3b8'
            : stroke;
        ctx.fillText(
          p.name,
          (xEdge + (isLeft ? 0.46 : -0.46)) * u,
          p.y * u,
          (halfW - 0.55) * u
        );
      });
      break;
    }

    default: {
      ctx.strokeRect(-1 * u, -1 * u, 2 * u, 2 * u);
      break;
    }
  }

  ctx.restore();
}
