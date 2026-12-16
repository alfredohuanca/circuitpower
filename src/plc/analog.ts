/**
 * Escalado analógico estándar Siemens S7 (0 .. 27648) para tarjetas 4–20 mA y 0–10 VDC.
 * Incluye subrango, desbordamiento y detección de rotura de lazo (< 3,6 mA -> -32768).
 */

export const SIEMENS_RATED_MAX = 27648;
export const SIEMENS_OVERFLOW = 32767;
export const SIEMENS_UNDERFLOW = -32768;

/**
 * Convierte una corriente física de lazo (en mA) a cuentas enteras Siemens (-32768..32767).
 */
export function maToSiemensCounts(iMa: number): {
  counts: number;
  wireBreak: boolean;
  overflow: boolean;
} {
  if (!Number.isFinite(iMa) || iMa < 3.6) {
    return { counts: SIEMENS_UNDERFLOW, wireBreak: true, overflow: false };
  }
  if (iMa < 4.0) {
    // Subrango proporcional entre 3.6 mA (-691) y 4.0 mA (0)
    const ratio = (iMa - 4.0) / 16.0;
    return {
      counts: Math.round(ratio * SIEMENS_RATED_MAX),
      wireBreak: false,
      overflow: false,
    };
  }
  if (iMa <= 20.0) {
    const ratio = (iMa - 4.0) / 16.0;
    return {
      counts: Math.round(ratio * SIEMENS_RATED_MAX),
      wireBreak: false,
      overflow: false,
    };
  }
  if (iMa <= 22.85) {
    // Sobrerrango hasta ~22.85 mA (32511)
    const ratio = (iMa - 4.0) / 16.0;
    return {
      counts: Math.min(32511, Math.round(ratio * SIEMENS_RATED_MAX)),
      wireBreak: false,
      overflow: false,
    };
  }
  return { counts: SIEMENS_OVERFLOW, wireBreak: false, overflow: true };
}

/**
 * Convierte un voltaje físico (0..10 V) a cuentas enteras Siemens (0..27648).
 */
export function voltsToSiemensCounts(v: number): {
  counts: number;
  overflow: boolean;
} {
  if (!Number.isFinite(v) || v <= 0) {
    return { counts: 0, overflow: false };
  }
  if (v <= 10.0) {
    return { counts: Math.round((v / 10.0) * SIEMENS_RATED_MAX), overflow: false };
  }
  if (v <= 11.76) {
    return {
      counts: Math.min(32511, Math.round((v / 10.0) * SIEMENS_RATED_MAX)),
      overflow: false,
    };
  }
  return { counts: SIEMENS_OVERFLOW, overflow: true };
}

/**
 * Convierte cuentas Siemens (0..27648) a voltaje analógico de salida (0..10,5 V).
 */
export function siemensCountsToVolts(counts: number): number {
  if (!Number.isFinite(counts)) return 0;
  const v = (counts / SIEMENS_RATED_MAX) * 10.0;
  return Math.max(0, Math.min(10.5, v));
}

/**
 * Convierte cuentas Siemens (0..27648) a corriente analógica de salida (4..20 mA, acotado 0..22 mA).
 */
export function siemensCountsToMa(counts: number): number {
  if (!Number.isFinite(counts)) return 4.0;
  if (counts <= -32768) return 0;
  const iMa = 4.0 + (counts / SIEMENS_RATED_MAX) * 16.0;
  return Math.max(0, Math.min(22.0, iMa));
}

/**
 * Equivalente a bloque FC105 SCALE de STEP 7 (convierte 0..27648 a rango de ingeniería [loLim, hiLim]).
 */
export function fc105Scale(counts: number, loLim: number, hiLim: number): number {
  if (!Number.isFinite(counts)) return loLim;
  const clamped = Math.max(0, Math.min(SIEMENS_RATED_MAX, counts));
  return loLim + (clamped / SIEMENS_RATED_MAX) * (hiLim - loLim);
}

/**
 * Equivalente a bloque FC106 UNSCALE de STEP 7 (convierte valor de ingeniería a cuentas 0..27648).
 */
export function fc106Unscale(val: number, loLim: number, hiLim: number): number {
  const span = hiLim - loLim;
  if (Math.abs(span) < 1e-9) return 0;
  const norm = Math.max(0, Math.min(1, (val - loLim) / span));
  return Math.round(norm * SIEMENS_RATED_MAX);
}
