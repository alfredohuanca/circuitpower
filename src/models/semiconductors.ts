/**
 * Modelos matemáticos no lineales para semiconductores (Newton-Raphson con continuidad C1).
 * Implementación propia y original (sin código de terceros).
 */

export interface CompanionStamp {
  /** Conductancia equivalente dI/dV (S) */
  gEq: number;
  /** Corriente equivalente Norton Ieq = I(v) - gEq * v (A) */
  iEq: number;
  /** Corriente real evaluada I(v) (A) */
  current: number;
}

/**
 * Evaluador de diodo Shockley con extensión lineal C1 por encima de vKnee
 * para garantizar convergencia robusta en Newton-Raphson sin desbordamiento numérico.
 */
export function evalDiode(
  vd: number,
  vf = 0.7,
  rs = 0.1,
  vz = 0 // Si > 0, modela ruptura Zener en -vz
): CompanionStamp {
  const is = 1e-12;
  const gLeak = 1e-10;
  const safeRs = Math.max(1e-3, rs);
  const safeVf = Math.max(0.05, vf);
  // Calibrar nVt para que I(vf) ≈ 10 mA
  const nVt = safeVf / Math.log(0.01 / is);
  const vKnee = nVt * Math.log(nVt / (is * safeRs));

  let id = 0;
  let gd = gLeak;

  if (vd >= vKnee) {
    const iKnee = nVt / safeRs - is;
    id = iKnee + (vd - vKnee) / safeRs + vd * gLeak;
    gd = 1.0 / safeRs + gLeak;
  } else if (vd >= -5 * nVt) {
    const expVal = Math.exp(vd / nVt);
    id = is * (expVal - 1) + vd * gLeak;
    gd = (is / nVt) * expVal + gLeak;
  } else if (vz > 0 && vd < -vz + 0.5) {
    // Ruptura Zener simétrica C1
    const vr = -vd - vz;
    const zRs = Math.max(0.5, safeRs);
    const zNVt = 0.05;
    const zKnee = zNVt * Math.log(zNVt / (1e-9 * zRs));
    if (vr >= zKnee) {
      const iK = zNVt / zRs;
      id = -(iK + (vr - zKnee) / zRs) + vd * gLeak;
      gd = 1.0 / zRs + gLeak;
    } else if (vr >= -1.0) {
      const expZ = Math.exp(vr / zNVt);
      id = -1e-9 * expZ + vd * gLeak;
      gd = (1e-9 / zNVt) * expZ + gLeak;
    } else {
      id = vd * gLeak;
      gd = gLeak;
    }
  } else {
    id = -is + vd * gLeak;
    gd = gLeak;
  }

  return {
    gEq: gd,
    iEq: id - gd * vd,
    current: id,
  };
}

/**
 * Limitación de paso de voltaje (pnjlim) para evitar saltos bruscos en uniones PN.
 */
export function limitVoltageStep(vNew: number, vOld: number, maxStep = 0.4): number {
  const diff = vNew - vOld;
  if (Math.abs(diff) <= maxStep) return vNew;
  return vOld + Math.sign(diff) * maxStep;
}

/**
 * Evaluador de canal MOSFET nivel 1 suavizado (C1) con Rds(on) y conductancia de fuga.
 * Retorna conductancia gds, transconductancia gm y corriente equivalente para MNA.
 */
export function evalMosfetChannel(
  vgs: number,
  vds: number,
  vth: number,
  ron: number,
  isPChannel = false
): { gds: number; gm: number; ids: number; iEq: number } {
  const sign = isPChannel ? -1 : 1;
  const vg = sign * vgs;
  const vd = sign * vds;
  const gOff = 1e-9;
  const gOn = 1.0 / Math.max(1e-3, ron);

  // Transición suave sigmoide alrededor de Vth
  const k = 6.0;
  const arg = Math.max(-40, Math.min(40, k * (vg - vth)));
  const s = 1.0 / (1.0 + Math.exp(-arg));
  const dsDv = k * s * (1.0 - s);

  const gChan = gOff + s * gOn;
  const iChan = gChan * vd;
  const gmLocal = dsDv * gOn * vd;

  const ids = sign * iChan;
  const gds = gChan;
  const gm = gmLocal; // d(sign*iChan)/d(vgs) = sign * gmLocal * sign = gmLocal
  const iEq = ids - gds * vds - gm * vgs;

  return { gds, gm, ids, iEq };
}

/**
 * Evaluador comportamental robusto de IGBT (compuerta aislada tipo MOSFET + conducción con Vce(sat)).
 * Para Vce > 0 conduce con caída suave Vce(sat) + Ron; en inversa bloquea (el diodo antiparalelo es aparte o integrado).
 */
export function evalIGBT(
  vge: number,
  vce: number,
  vth = 5.0,
  vcesat = 1.5,
  ron = 0.03
): { gce: number; gm: number; ice: number; iEq: number } {
  const gOff = 1e-9;
  const gOn = 1.0 / Math.max(1e-3, ron);

  // Activación de compuerta suave alrededor de Vge(th)
  const kGate = 5.0;
  const argG = Math.max(-40, Math.min(40, kGate * (vge - vth)));
  const gateOpen = 1.0 / (1.0 + Math.exp(-argG));
  const dGate = kGate * gateOpen * (1.0 - gateOpen);

  // Conducción unidireccional (bloqueo inverso del IGBT) con codo suave en vcesat * 0.5
  const vKnee = Math.max(0.1, vcesat * 0.5);
  const kFwd = 8.0;
  const argF = Math.max(-40, Math.min(40, kFwd * (vce - vKnee)));
  // softplus(x) = ln(1 + exp(x)) / kFwd
  const softV =
    argF > 20 ? vce - vKnee : argF < -20 ? 0 : Math.log(1 + Math.exp(argF)) / kFwd;
  const dSoftV = 1.0 / (1.0 + Math.exp(-argF));

  const ice = gOff * vce + gateOpen * gOn * softV;
  const gce = gOff + gateOpen * gOn * dSoftV;
  const gm = dGate * gOn * softV;
  const iEq = ice - gce * vce - gm * vge;

  return { gce, gm, ice, iEq };
}
