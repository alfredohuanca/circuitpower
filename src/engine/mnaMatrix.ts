/**
 * Constructor de matriz de Análisis Nodal Modificado (MNA).
 * Nodo 0 = Tierra (GND, 0 V). Nodos 1..nodeCount ocupan índices 0..nodeCount-1.
 * Fuentes de voltaje adicionales ocupan índices nodeCount..size-1.
 */

export class MNASystem {
  readonly nodeCount: number;
  readonly vsrcCount: number;
  readonly size: number;
  readonly A: Float64Array;
  readonly b: Float64Array;

  constructor(nodeCount: number, vsrcCount: number) {
    this.nodeCount = nodeCount;
    this.vsrcCount = vsrcCount;
    this.size = nodeCount + vsrcCount;
    this.A = new Float64Array(this.size * this.size);
    this.b = new Float64Array(this.size);
  }

  clear(): void {
    this.A.fill(0);
    this.b.fill(0);
  }

  private addA(r: number, c: number, val: number): void {
    this.A[r * this.size + c] += val;
  }

  /** Estampa una conductancia G = 1/R entre n1 y n2 */
  stampConductance(n1: number, n2: number, g: number): void {
    if (n1 > 0) this.addA(n1 - 1, n1 - 1, g);
    if (n2 > 0) this.addA(n2 - 1, n2 - 1, g);
    if (n1 > 0 && n2 > 0) {
      this.addA(n1 - 1, n2 - 1, -g);
      this.addA(n2 - 1, n1 - 1, -g);
    }
  }

  /** Estampa una resistencia R entre n1 y n2 */
  stampResistor(n1: number, n2: number, r: number): void {
    const safeR = Math.max(1e-6, r);
    this.stampConductance(n1, n2, 1.0 / safeR);
  }

  /**
   * Estampa una fuente de corriente I que fluye de nFrom hacia nTo.
   * KCL: sale de nFrom (-I en RHS), entra a nTo (+I en RHS).
   */
  stampCurrent(nFrom: number, nTo: number, current: number): void {
    if (nFrom > 0) this.b[nFrom - 1] -= current;
    if (nTo > 0) this.b[nTo - 1] += current;
  }

  /**
   * Estampa una fuente de voltaje independiente: V(nPos) - V(nNeg) = voltage.
   * La incógnita x[nodeCount + vIdx] es la corriente que fluye de nPos a nNeg dentro de la fuente.
   */
  stampVoltageSource(nPos: number, nNeg: number, vIdx: number, voltage: number): void {
    const k = this.nodeCount + vIdx;
    if (nPos > 0) {
      this.addA(nPos - 1, k, 1);
      this.addA(k, nPos - 1, 1);
    }
    if (nNeg > 0) {
      this.addA(nNeg - 1, k, -1);
      this.addA(k, nNeg - 1, -1);
    }
    this.b[k] += voltage;
  }

  /**
   * Estampa una fuente de voltaje controlada por voltaje (VCVS):
   * V(outP) - V(outN) = gain * (V(inP) - V(inN))
   */
  stampVCVS(
    outP: number,
    outN: number,
    inP: number,
    inN: number,
    vIdx: number,
    gain: number
  ): void {
    const k = this.nodeCount + vIdx;
    if (outP > 0) {
      this.addA(outP - 1, k, 1);
      this.addA(k, outP - 1, 1);
    }
    if (outN > 0) {
      this.addA(outN - 1, k, -1);
      this.addA(k, outN - 1, -1);
    }
    if (inP > 0) this.addA(k, inP - 1, -gain);
    if (inN > 0) this.addA(k, inN - 1, gain);
  }

  /**
   * Estampa una fuente de corriente controlada por voltaje (VCCS):
   * I(outFrom -> outTo) = gm * (V(inP) - V(inN))
   */
  stampVCCS(outFrom: number, outTo: number, inP: number, inN: number, gm: number): void {
    if (outFrom > 0 && inP > 0) this.addA(outFrom - 1, inP - 1, gm);
    if (outFrom > 0 && inN > 0) this.addA(outFrom - 1, inN - 1, -gm);
    if (outTo > 0 && inP > 0) this.addA(outTo - 1, inP - 1, -gm);
    if (outTo > 0 && inN > 0) this.addA(outTo - 1, inN - 1, gm);
  }

  /** Estampa conductancia mínima Gmin a tierra en todos los nodos para evitar singularidad en nodos flotantes */
  stampGmin(gmin = 1e-11): void {
    for (let i = 0; i < this.nodeCount; i++) {
      this.addA(i, i, gmin);
    }
  }
}
