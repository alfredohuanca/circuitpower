/**
 * Biblioteca de símbolos vectoriales propios con soporte dual:
 * - IEC 60617 (por defecto)
 * - ANSI / IEEE 315
 * Coordenadas en unidades de rejilla (grid units); se escalan por `u` (px por unidad).
 */

import { formatCurrent, formatPower, formatVoltage } from '../core/si';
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
      const pos = Number(opts.liveState?.position ?? opts.params?.position ?? 0.5);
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
      ctx.font = `700 ${Math.round(u * 0.54)}px ${UI_FONT}`;
      ctx.fillText('IGBT 1/2', -0.45 * u, -0.32 * u);
      ctx.font = `600 ${Math.round(u * 0.48)}px ${UI_FONT}`;
      ctx.fillText('BRIDGE', -0.45 * u, 0.36 * u);
      ctx.font = `600 ${Math.round(u * 0.42)}px ${UI_FONT}`;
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
      const closed = Boolean(opts.liveState?.closed ?? opts.params?.closed ?? false);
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
      const pos = Boolean(opts.liveState?.position ?? opts.params?.position ?? false);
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
      const state = Boolean(opts.liveState?.state ?? opts.params?.state ?? false);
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
    case 'ammeter':
    case 'wattmeter': {
      line(-2, 0, -0.95, 0, pCol(0));
      line(0.95, 0, 2, 0, pCol(1));
      circle(0, 0, 0.95);
      const letter = def.symbolId === 'voltmeter' ? 'V' : def.symbolId === 'ammeter' ? 'A' : 'W';
      ctx.font = `700 ${Math.round(u * 0.56)}px ${UI_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(letter, 0, -0.26 * u);
      const valText =
        def.symbolId === 'voltmeter'
          ? formatVoltage(opts.measuredV ?? 0)
          : def.symbolId === 'ammeter'
            ? formatCurrent(opts.measuredI ?? 0)
            : formatPower(opts.measuredP ?? 0);
      ctx.font = `600 ${Math.round(u * 0.4)}px ${MONO_FONT}`;
      ctx.fillText(valText, 0, 0.38 * u);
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

    case 'sensor_temp_4_20ma': {
      // Símbolo IEC industrial tipo -3B10 (transmisor 2 hilos 4–20 mA, Pin 1 = L+, Pin 2 = OUT)
      ctx.strokeRect(-2.4 * u, -1.6 * u, 4.8 * u, 2.8 * u);
      // Pin 1 (L+, abajo derecha) y Pin 2 (OUT, abajo izquierda) con borneras circulares
      line(1, 1.38, 1, 2, pCol(0));
      line(-1, 1.38, -1, 2, pCol(1));
      circle(1, 1.2, 0.16, false, pCol(0));
      circle(-1, 1.2, 0.16, false, pCol(1));

      const minV = Number(opts.params?.minVal ?? -50);
      const maxV = Number(opts.params?.maxVal ?? 150);
      const iMinMa = Math.round(Number(opts.params?.iMin ?? 0.004) * 1000);
      const iMaxMa = Math.round(Number(opts.params?.iMax ?? 0.02) * 1000);
      const unit = String(def.fixedParams?.unit ?? '°C');
      const curVal = Number(opts.visualState?.value ?? opts.liveState?.value ?? opts.params?.value ?? 20);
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

      const minV = Number(opts.params?.minVal ?? 0);
      const maxV = Number(opts.params?.maxVal ?? 250);
      const vMinOut = Number(opts.params?.vMinOut ?? 0.2);
      const vMaxOut = Number(opts.params?.vMaxOut ?? 4.8);
      const unit = String(def.fixedParams?.unit ?? 'bar');
      const curVal = Number(opts.visualState?.value ?? opts.liveState?.value ?? opts.params?.value ?? 125);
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
      ctx.fillText(hasLive ? (isOpen ? 'ON' : 'OFF') : 'SOL', 0, 0);
      break;
    }

    case 'industrial_controller': {
      // Caja IEC del controlador industrial/móvil (9 pines)
      ctx.strokeRect(-4.2 * u, -4.6 * u, 8.4 * u, 9.2 * u);
      // Pines: 0=V+(0,-5), 1=GND(0,5), 2=AI_mA(-5,-3), 3=AI_V(-5,-1), 4=IN_PWM(-5,1), 5=IN_FRQ(-5,3),
      //        6=VREF(5,-3), 7=DO_ON(5,0), 8=PWM_P(5,3)
      line(0, -5, 0, -4.6, pCol(0));
      line(0, 4.6, 0, 5, pCol(1));
      line(-5, -3, -4.2, -3, pCol(2));
      line(-5, -1, -4.2, -1, pCol(3));
      line(-5, 1, -4.2, 1, pCol(4));
      line(-5, 3, -4.2, 3, pCol(5));
      line(4.2, -3, 5, -3, pCol(6));
      line(4.2, 0, 5, 0, pCol(7));
      line(4.2, 3, 5, 3, pCol(8));

      const hasLive = opts.visualState !== undefined;
      const powered = Boolean(opts.visualState?.powered ?? false);
      const fault = String(opts.visualState?.fault ?? '');
      const src = String(
        opts.visualState?.controlSource ?? opts.liveState?.controlSource ?? opts.params?.controlSource ?? 'ai_ma'
      );
      const doActive = Boolean(opts.visualState?.doActive ?? false);
      const propMeasMa = Number(opts.visualState?.propMeasMa ?? 0);
      const propDuty = Number(opts.visualState?.propDuty ?? 0);
      const aiMa = Number(opts.visualState?.aiMa ?? 0);
      const aiV = Number(opts.visualState?.aiV ?? 0);
      const inPwmDuty = Number(opts.visualState?.inPwmDuty ?? 0);
      const inFreqHz = Number(opts.visualState?.inFreqHz ?? 0);
      const activeCmd = Number(opts.visualState?.activeCmd ?? 0);
      const vRefVal = Number(opts.params?.vRef ?? 5);

      // Etiquetas de pines izquierda
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillStyle = stroke;
      ctx.font = `600 ${Math.round(u * 0.34)}px ${UI_FONT}`;
      ctx.fillText('4-20mA', -4.02 * u, -3 * u);
      ctx.fillText('0.2-4.8V', -4.02 * u, -1 * u);
      ctx.fillText('IN_PWM', -4.02 * u, 1 * u);
      ctx.fillText('IN_FRQ', -4.02 * u, 3 * u);

      // Etiquetas de pines derecha
      ctx.textAlign = 'right';
      ctx.fillText(`VREF ${vRefVal}V`, 4.02 * u, -3 * u);
      ctx.fillText('DO_ON', 4.02 * u, 0);
      ctx.fillText('PWM_P', 4.02 * u, 3 * u);

      // Pines superior e inferior
      ctx.textAlign = 'center';
      ctx.fillText('V+', 0, -4.15 * u);
      ctx.fillText('GND', 0, 4.18 * u);

      // Encabezado del controlador + LED PWR
      ctx.fillStyle = '#38bdf8';
      ctx.font = `700 ${Math.round(u * 0.52)}px ${UI_FONT}`;
      ctx.fillText(def.name, 0, -3.4 * u, 4.8 * u);
      circle(2.65, -3.4, 0.18, true, hasLive ? (powered ? '#22c55e' : '#ef4444') : '#64748b');

      // Lectura central en vivo
      if (hasLive) {
        let srcLine = '';
        if (src === 'ai_ma') srcLine = `mA: ${aiMa.toFixed(1)}`;
        else if (src === 'ai_v') srcLine = `V: ${aiV.toFixed(2)}V`;
        else if (src === 'in_pwm') srcLine = `PWM: ${Math.round(inPwmDuty * 100)}%`;
        else if (src === 'in_freq') srcLine = `FRQ: ${Math.round(inFreqHz)}Hz`;
        else srcLine = `MAN: ${Math.round(activeCmd * 100)}%`;

        ctx.fillStyle = fault ? '#f59e0b' : stroke;
        ctx.font = `600 ${Math.round(u * 0.42)}px ${MONO_FONT}`;
        ctx.fillText(fault || srcLine, 0, -1.8 * u, 4.4 * u);

        ctx.fillStyle = '#94a3b8';
        ctx.font = `600 ${Math.round(u * 0.38)}px ${MONO_FONT}`;
        ctx.fillText(`CMD ${Math.round(activeCmd * 100)}%`, 0, -0.8 * u, 4.2 * u);

        ctx.fillStyle = doActive ? '#22c55e' : '#64748b';
        ctx.font = `700 ${Math.round(u * 0.4)}px ${UI_FONT}`;
        ctx.fillText(`DO: ${doActive ? 'ON' : 'OFF'}`, 0, 0.35 * u, 4.0 * u);

        ctx.fillStyle = propDuty > 0.01 ? '#38bdf8' : '#64748b';
        ctx.font = `700 ${Math.round(u * 0.42)}px ${MONO_FONT}`;
        ctx.fillText(`${Math.round(propMeasMa)} mA`, 0, 1.45 * u, 4.2 * u);

        ctx.fillStyle = '#94a3b8';
        ctx.font = `500 ${Math.round(u * 0.34)}px ${MONO_FONT}`;
        ctx.fillText(`PWM ${Math.round(propDuty * 100)}%`, 0, 2.35 * u, 4.2 * u);
      } else {
        ctx.fillStyle = stroke;
        ctx.font = `500 ${Math.round(u * 0.38)}px ${UI_FONT}`;
        ctx.fillText('ECU / PLC', 0, -1.2 * u);
        ctx.fillText('MULTI-I/O', 0, -0.1 * u);
        ctx.fillText('4-20mA / PWM', 0, 1.0 * u);
      }
      break;
    }

    default: {
      ctx.strokeRect(-1 * u, -1 * u, 2 * u, 2 * u);
      break;
    }
  }

  ctx.restore();
}
