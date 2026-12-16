/**
 * Utilidades de prefijos SI (p, n, µ, m, k, M, G) y formateo de magnitudes eléctricas.
 */

const SI_MULTIPLIERS: Record<string, number> = {
  f: 1e-15,
  p: 1e-12,
  n: 1e-9,
  u: 1e-6,
  µ: 1e-6,
  μ: 1e-6,
  m: 1e-3,
  k: 1e3,
  K: 1e3,
  M: 1e6,
  G: 1e9,
  T: 1e12,
};

/**
 * Parsea una cadena con prefijo SI opcional (ej. "10k", "4.7u", "100n", "2.2M", "1k5").
 * Retorna NaN si no es válida.
 */
export function parseSI(input: string | number): number {
  if (typeof input === 'number') return input;
  const trimmed = input.trim().replace(',', '.');
  if (!trimmed) return NaN;

  // Formato europeo/técnico como "4k7" o "2u2"
  const infixMatch = trimmed.match(/^([+-]?\d+)([fpnuµμmkKMGT])(\d+)$/);
  if (infixMatch) {
    const whole = parseFloat(infixMatch[1]);
    const mult = SI_MULTIPLIERS[infixMatch[2]] ?? 1;
    const frac = parseFloat(`0.${infixMatch[3]}`);
    const sign = whole < 0 ? -1 : 1;
    return sign * (Math.abs(whole) + frac) * mult;
  }

  // Formato estándar: número + prefijo opcional + unidad opcional (Ω, F, H, V, A, Hz, s, W)
  const stdMatch = trimmed.match(
    /^([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)\s*([fpnuµμmkKMGT])?(?:[ΩΩohmFHVAsWz%°C]+)?$/i
  );
  if (!stdMatch) {
    const direct = Number(trimmed);
    return Number.isFinite(direct) ? direct : NaN;
  }

  const num = parseFloat(stdMatch[1]);
  const prefix = stdMatch[2];
  if (!prefix) return num;
  const mult = SI_MULTIPLIERS[prefix] ?? SI_MULTIPLIERS[prefix.toLowerCase()] ?? 1;
  return num * mult;
}

/**
 * Formatea un número con el prefijo SI más adecuado y unidad opcional.
 */
export function formatSI(value: number, unit = '', decimals = 2): string {
  if (!Number.isFinite(value)) return `— ${unit}`.trim();
  const abs = Math.abs(value);
  if (abs === 0) return `0${unit ? ' ' + unit : ''}`;

  const prefixes: [number, string][] = [
    [1e9, 'G'],
    [1e6, 'M'],
    [1e3, 'k'],
    [1, ''],
    [1e-3, 'm'],
    [1e-6, 'µ'],
    [1e-9, 'n'],
    [1e-12, 'p'],
  ];

  for (const [scale, sym] of prefixes) {
    if (abs >= scale * 0.9999) {
      const scaled = value / scale;
      const fixed =
        Math.abs(scaled) >= 100
          ? scaled.toFixed(Math.max(0, decimals - 1))
          : scaled.toFixed(decimals);
      const clean = fixed.replace(/\.0+$/, '').replace(/(\.\d*[1-9])0+$/, '$1');
      return `${clean}${sym ? ' ' + sym : unit ? ' ' : ''}${unit}`.replace(/\s+/g, ' ').trim();
    }
  }

  return `${value.toExponential(decimals)} ${unit}`.trim();
}

export function formatVoltage(v: number): string {
  return formatSI(v, 'V', 2);
}

export function formatCurrent(i: number): string {
  return formatSI(i, 'A', 2);
}

export function formatPower(p: number): string {
  return formatSI(p, 'W', 2);
}

export function formatTime(t: number): string {
  return formatSI(t, 's', 2);
}

export function formatFreq(f: number): string {
  return formatSI(f, 'Hz', 2);
}
