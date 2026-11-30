/**
 * Solver lineal denso/semi-disperso optimizado con factorización LU y pivoteo parcial.
 * Detecta singularidad y lazos de fuentes de voltaje con diagnóstico en español.
 */

export interface LinearSolveResult {
  ok: boolean;
  x: Float64Array;
  singularIndex?: number;
}

/**
 * Resuelve A * x = b usando eliminación gaussiana con pivoteo parcial y salto de ceros.
 * No muta A ni b (trabaja sobre copias planas Float64Array).
 */
export function solveLinearSystem(
  A: Float64Array,
  b: Float64Array,
  n: number
): LinearSolveResult {
  if (n === 0) {
    return { ok: true, x: new Float64Array(0) };
  }

  const M = new Float64Array(A);
  const rhs = new Float64Array(b);
  const x = new Float64Array(n);

  for (let col = 0; col < n; col++) {
    // Pivoteo parcial: buscar el máximo absoluto en la columna col desde fila col..n-1
    let pivotRow = col;
    let maxVal = Math.abs(M[col * n + col]);
    for (let row = col + 1; row < n; row++) {
      const v = Math.abs(M[row * n + col]);
      if (v > maxVal) {
        maxVal = v;
        pivotRow = row;
      }
    }

    if (maxVal < 1e-15 || !Number.isFinite(maxVal)) {
      return { ok: false, x, singularIndex: col };
    }

    // Intercambiar filas si hace falta
    if (pivotRow !== col) {
      const rowOffA = col * n;
      const rowOffB = pivotRow * n;
      for (let k = col; k < n; k++) {
        const tmp = M[rowOffA + k];
        M[rowOffA + k] = M[rowOffB + k];
        M[rowOffB + k] = tmp;
      }
      const tmpB = rhs[col];
      rhs[col] = rhs[pivotRow];
      rhs[pivotRow] = tmpB;
    }

    const pivotRowOff = col * n;
    const pivot = M[pivotRowOff + col];
    const invPivot = 1.0 / pivot;

    // Eliminación hacia adelante saltando filas con coeficiente 0 (aprovecha dispersión MNA)
    for (let row = col + 1; row < n; row++) {
      const rowOff = row * n;
      const factorVal = M[rowOff + col];
      if (factorVal === 0) continue;
      const factor = factorVal * invPivot;
      M[rowOff + col] = 0;
      for (let k = col + 1; k < n; k++) {
        const pivVal = M[pivotRowOff + k];
        if (pivVal !== 0) {
          M[rowOff + k] -= factor * pivVal;
        }
      }
      rhs[row] -= factor * rhs[col];
    }
  }

  // Sustitución hacia atrás
  for (let row = n - 1; row >= 0; row--) {
    const rowOff = row * n;
    let sum = rhs[row];
    for (let k = row + 1; k < n; k++) {
      const coeff = M[rowOff + k];
      if (coeff !== 0) {
        sum -= coeff * x[k];
      }
    }
    const diag = M[rowOff + row];
    if (Math.abs(diag) < 1e-15 || !Number.isFinite(diag)) {
      return { ok: false, x, singularIndex: row };
    }
    x[row] = sum / diag;
  }

  return { ok: true, x };
}
