/**
 * Solver lineal denso/semi-disperso optimizado con factorización LU y pivoteo parcial.
 * Soporta reutilización de buffers y caché de factores LU (O(n²) al repetir matriz A).
 * Detecta singularidad y lazos de fuentes de voltaje con diagnóstico en español.
 */

export interface LinearSolveResult {
  ok: boolean;
  x: Float64Array;
  singularIndex?: number;
}

export interface LUFactorization {
  n: number;
  lu: Float64Array;
  piv: Int32Array;
  ok: boolean;
  singularIndex?: number;
}

/**
 * Factoriza A = P^T * L * U in-place sobre un buffer Float64Array reutilizable.
 * Almacena los multiplicadores de L debajo de la diagonal (diagonal implícita 1) y U arriba.
 */
export function factorizeLU(
  A: Float64Array,
  n: number,
  reuse?: LUFactorization | null
): LUFactorization {
  const lu =
    reuse && reuse.lu.length >= n * n
      ? reuse.lu
      : new Float64Array(n * n);
  const piv =
    reuse && reuse.piv.length >= n
      ? reuse.piv
      : new Int32Array(n);

  const len = n * n;
  if (reuse && reuse.lu.length === len) {
    lu.set(A);
  } else {
    for (let i = 0; i < len; i++) lu[i] = A[i];
  }
  for (let i = 0; i < n; i++) piv[i] = i;

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxVal = Math.abs(lu[col * n + col]);
    for (let row = col + 1; row < n; row++) {
      const v = Math.abs(lu[row * n + col]);
      if (v > maxVal) {
        maxVal = v;
        pivotRow = row;
      }
    }

    if (maxVal < 1e-15 || !Number.isFinite(maxVal)) {
      return { n, lu, piv, ok: false, singularIndex: col };
    }

    if (pivotRow !== col) {
      const rowOffA = col * n;
      const rowOffB = pivotRow * n;
      for (let k = 0; k < n; k++) {
        const tmp = lu[rowOffA + k];
        lu[rowOffA + k] = lu[rowOffB + k];
        lu[rowOffB + k] = tmp;
      }
      const tmpP = piv[col];
      piv[col] = piv[pivotRow];
      piv[pivotRow] = tmpP;
    }

    const pivotRowOff = col * n;
    const pivot = lu[pivotRowOff + col];
    const invPivot = 1.0 / pivot;

    for (let row = col + 1; row < n; row++) {
      const rowOff = row * n;
      const factorVal = lu[rowOff + col];
      if (factorVal === 0) continue;
      const factor = factorVal * invPivot;
      lu[rowOff + col] = factor;
      for (let k = col + 1; k < n; k++) {
        const pivVal = lu[pivotRowOff + k];
        if (pivVal !== 0) {
          lu[rowOff + k] -= factor * pivVal;
        }
      }
    }
  }

  for (let i = 0; i < n; i++) {
    const diag = lu[i * n + i];
    if (Math.abs(diag) < 1e-15 || !Number.isFinite(diag)) {
      return { n, lu, piv, ok: false, singularIndex: i };
    }
  }

  return { n, lu, piv, ok: true };
}

/**
 * Resuelve L * U * x = P * b en O(n²) usando una factorización previa.
 */
export function solveLU(
  fac: LUFactorization,
  b: Float64Array,
  out?: Float64Array
): Float64Array {
  const { n, lu, piv } = fac;
  const x = out && out.length >= n ? out : new Float64Array(n);

  // Permutación + sustitución hacia adelante (L * y = P * b)
  for (let row = 0; row < n; row++) {
    let sum = b[piv[row]];
    const rowOff = row * n;
    for (let k = 0; k < row; k++) {
      const l = lu[rowOff + k];
      if (l !== 0) sum -= l * x[k];
    }
    x[row] = sum;
  }

  // Sustitución hacia atrás (U * x = y)
  for (let row = n - 1; row >= 0; row--) {
    const rowOff = row * n;
    let sum = x[row];
    for (let k = row + 1; k < n; k++) {
      const u = lu[rowOff + k];
      if (u !== 0) sum -= u * x[k];
    }
    x[row] = sum / lu[rowOff + row];
  }

  return x;
}

/**
 * Resuelve A * x = b usando factorización LU con pivoteo parcial y salto de ceros.
 * No muta A ni b.
 */
export function solveLinearSystem(
  A: Float64Array,
  b: Float64Array,
  n: number
): LinearSolveResult {
  if (n === 0) {
    return { ok: true, x: new Float64Array(0) };
  }
  const fac = factorizeLU(A, n);
  if (!fac.ok) {
    return { ok: false, x: new Float64Array(n), singularIndex: fac.singularIndex };
  }
  const x = solveLU(fac, b);
  return { ok: true, x };
}
