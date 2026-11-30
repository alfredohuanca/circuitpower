/**
 * Código de colores estilo Falstad / CircuitJS1 (implementación propia).
 * - Modo Voltaje: verde = voltaje positivo, rojo = voltaje negativo, gris = 0 V (degradado continuo).
 * - Modo Potencia: rojo = consume potencia, verde = entrega potencia.
 */

import type { ThemeMode } from '../core/types';

function lerp(a: number, b: number, t: number): number {
  return Math.round(a + (b - a) * Math.max(0, Math.min(1, t)));
}

/**
 * Devuelve un color CSS rgb(...) según el voltaje del nodo y la escala máxima.
 */
export function voltageToColor(
  voltage: number,
  maxVoltage: number,
  theme: ThemeMode = 'dark'
): string {
  const scale = Math.max(0.5, maxVoltage);
  const norm = Math.max(-1, Math.min(1, voltage / scale));
  const mag = Math.pow(Math.abs(norm), 0.7); // Curva perceptual para mejor legibilidad en bajos voltajes

  // Neutro (0 V): gris medio en oscuro, gris oscuro en claro
  const nR = theme === 'dark' ? 130 : 100;
  const nG = theme === 'dark' ? 135 : 105;
  const nB = theme === 'dark' ? 140 : 110;

  if (mag < 0.01) {
    return `rgb(${nR}, ${nG}, ${nB})`;
  }

  if (norm > 0) {
    // Verde Falstad brillante (#00ff33 en oscuro, #009922 en claro)
    const pR = theme === 'dark' ? 0 : 0;
    const pG = theme === 'dark' ? 255 : 175;
    const pB = theme === 'dark' ? 55 : 40;
    return `rgb(${lerp(nR, pR, mag)}, ${lerp(nG, pG, mag)}, ${lerp(nB, pB, mag)})`;
  } else {
    // Rojo Falstad brillante (#ff2222 en oscuro, #cc1111 en claro)
    const mR = theme === 'dark' ? 255 : 210;
    const mG = theme === 'dark' ? 35 : 25;
    const mB = theme === 'dark' ? 35 : 25;
    return `rgb(${lerp(nR, mR, mag)}, ${lerp(nG, mG, mag)}, ${lerp(nB, mB, mag)})`;
  }
}

/**
 * Devuelve un color CSS rgb(...) en modo Potencia:
 * rojo = consume potencia (>0), verde = entrega potencia (<0).
 */
export function powerToColor(
  power: number,
  maxPower: number,
  theme: ThemeMode = 'dark'
): string {
  const scale = Math.max(1e-3, maxPower);
  const norm = Math.max(-1, Math.min(1, power / scale));
  const mag = Math.pow(Math.abs(norm), 0.55);

  const nR = theme === 'dark' ? 140 : 110;
  const nG = theme === 'dark' ? 145 : 115;
  const nB = theme === 'dark' ? 150 : 120;

  if (mag < 0.01) return `rgb(${nR}, ${nG}, ${nB})`;

  if (norm > 0) {
    // Consume potencia -> Rojo
    return `rgb(${lerp(nR, 255, mag)}, ${lerp(nG, 40, mag)}, ${lerp(nB, 30, mag)})`;
  } else {
    // Entrega potencia -> Verde
    return `rgb(${lerp(nR, 20, mag)}, ${lerp(nG, 240, mag)}, ${lerp(nB, 70, mag)})`;
  }
}
