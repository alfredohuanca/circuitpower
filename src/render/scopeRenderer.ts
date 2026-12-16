/**
 * Motor de dibujo de Osciloscopios estilo Falstad:
 * - Fondo oscuro con cuadrícula tenue
 * - Voltaje en verde (#00ff44), Corriente en amarillo (#ffee22)
 * - Lecturas de Pico, RMS y Frecuencia estimada
 * - Modo XY (V vs I) y exportación CSV
 */

import { formatCurrent, formatFreq, formatVoltage } from '../core/si';
import type { ScopeConfig, ScopeSample } from '../core/types';

const MONO_FONT = "'Cascadia Mono', 'Consolas', ui-monospace, monospace";

export interface ScopeMetrics {
  vPeak: number;
  vRms: number;
  iPeak: number;
  iRms: number;
  freqHz: number;
}

export function computeScopeMetrics(samples: ScopeSample[]): ScopeMetrics {
  if (samples.length < 2) {
    return { vPeak: 0, vRms: 0, iPeak: 0, iRms: 0, freqHz: 0 };
  }
  let vPeak = 0;
  let iPeak = 0;
  let vSq = 0;
  let iSq = 0;
  let vSum = 0;

  for (const s of samples) {
    const av = Math.abs(s.v);
    const ai = Math.abs(s.i);
    if (av > vPeak) vPeak = av;
    if (ai > iPeak) iPeak = ai;
    vSq += s.v * s.v;
    iSq += s.i * s.i;
    vSum += s.v;
  }

  const vMean = vSum / samples.length;
  // Detectar cruces ascendentes por el valor medio para estimar frecuencia
  const crossings: number[] = [];
  for (let k = 1; k < samples.length; k++) {
    if (samples[k - 1].v < vMean && samples[k].v >= vMean) {
      crossings.push(samples[k].t);
    }
  }
  let freqHz = 0;
  if (crossings.length >= 2) {
    const avgPeriod =
      (crossings[crossings.length - 1] - crossings[0]) / (crossings.length - 1);
    if (avgPeriod > 1e-9) freqHz = 1 / avgPeriod;
  }

  return {
    vPeak,
    vRms: Math.sqrt(vSq / samples.length),
    iPeak,
    iRms: Math.sqrt(iSq / samples.length),
    freqHz,
  };
}

export function renderScopeCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  scope: ScopeConfig,
  samples: ScopeSample[]
): ScopeMetrics {
  // Fondo negro estilo Falstad
  ctx.fillStyle = '#07090d';
  ctx.fillRect(0, 0, width, height);

  // Cuadrícula tenue
  ctx.strokeStyle = 'rgba(100, 120, 145, 0.18)';
  ctx.lineWidth = 1;
  const cols = 8;
  const rows = 4;
  for (let c = 1; c < cols; c++) {
    const x = (width * c) / cols;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let r = 1; r < rows; r++) {
    const y = (height * r) / rows;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  // Línea central (0)
  ctx.strokeStyle = 'rgba(140, 165, 195, 0.35)';
  ctx.beginPath();
  ctx.moveTo(0, height / 2);
  ctx.lineTo(width, height / 2);
  ctx.stroke();

  const metrics = computeScopeMetrics(samples);
  if (samples.length < 2) {
    ctx.fillStyle = '#64748b';
    ctx.font = `500 11px ${MONO_FONT}`;
    ctx.fillText('Esperando muestras...', 10, height / 2 - 4);
    return metrics;
  }

  const vMax = scope.autoScale ? Math.max(0.5, metrics.vPeak * 1.15) : Math.max(0.1, scope.vScale * 2);
  const iMax = scope.autoScale ? Math.max(1e-4, metrics.iPeak * 1.15) : Math.max(1e-5, scope.iScale * 2);

  if (scope.xyMode) {
    // Modo XY: Voltaje en X, Corriente en Y
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    samples.forEach((s, idx) => {
      const px = width / 2 + (s.v / vMax) * (width * 0.44);
      const py = height / 2 - (s.i / iMax) * (height * 0.44);
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();
  } else {
    // Traza de Voltaje (Verde Falstad)
    if (scope.showVoltage) {
      ctx.strokeStyle = '#00ff44';
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      samples.forEach((s, idx) => {
        const px = (idx / (samples.length - 1)) * width;
        const py = height / 2 - (s.v / vMax) * (height * 0.42);
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
    }

    // Traza de Corriente (Amarillo Falstad)
    if (scope.showCurrent) {
      ctx.strokeStyle = '#ffee22';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      samples.forEach((s, idx) => {
        const px = (idx / (samples.length - 1)) * width;
        const py = height / 2 - (s.i / iMax) * (height * 0.42);
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
    }
  }

  // Etiquetas de picos y frecuencia en esquina superior derecha
  ctx.font = `600 10.5px ${MONO_FONT}`;
  ctx.textAlign = 'right';
  let yText = 13;
  if (scope.showVoltage) {
    ctx.fillStyle = '#00ff44';
    ctx.fillText(`Vp=${formatVoltage(metrics.vPeak)}  Vrms=${formatVoltage(metrics.vRms)}`, width - 6, yText);
    yText += 13;
  }
  if (scope.showCurrent) {
    ctx.fillStyle = '#ffee22';
    ctx.fillText(`Ip=${formatCurrent(metrics.iPeak)}  Irms=${formatCurrent(metrics.iRms)}`, width - 6, yText);
    yText += 13;
  }
  if (metrics.freqHz > 0.1) {
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(`f ≈ ${formatFreq(metrics.freqHz)}`, width - 6, yText);
  }
  ctx.textAlign = 'left';

  return metrics;
}

export function exportScopeSamplesToCSV(scopeTitle: string, samples: ScopeSample[]): string {
  const lines = [`# CircuitMay Scope: ${scopeTitle}`, 'tiempo_s,voltaje_V,corriente_A'];
  for (const s of samples) {
    lines.push(`${s.t.toExponential(6)},${s.v.toFixed(6)},${s.i.toFixed(6)}`);
  }
  return lines.join('\n');
}
