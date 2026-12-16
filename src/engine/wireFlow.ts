/**
 * Cálculo físico exacto (KCL) de la corriente y su sentido en cada segmento de cable.
 * Modela los cables de cada red como un grafo resistivo unitario alimentado por las corrientes
 * inyectadas en los pines de los componentes, garantizando conservación de corriente en cada unión
 * y corriente nula en ramas muertas (ej. símbolo GND o retornos sin carga).
 *
 * Precompila la topología y los factores LU de cada componente conexa al cargar el circuito
 * para resolver cada frame en O(V_comp²) sin reconstruir grafos ni asignar memoria.
 */

import { getComponentPinPositions, isPointOnSegment, pointKey } from '../core/geometry';
import { findCollinearPassThroughKeys } from '../core/netlist';
import type { ComponentDefinition, Point, Sheet } from '../core/types';
import { factorizeLU, solveLU, type LUFactorization } from './linearSolver';

interface Edge {
  u: number;
  v: number;
  wireIdx: number;
  segIdx: number;
}

interface CompiledComponent {
  verts: number[];
  lu: LUFactorization | null;
  rhsBuf: Float64Array;
  solBuf: Float64Array;
}

export class CompiledWireFlow {
  private readonly wireIds: string[];
  private readonly wireSegCounts: number[];
  private readonly result: Record<string, number[]>;
  private readonly compPinVertices: Array<{ compId: string; vertices: number[] }>;
  private readonly injBuf: Float64Array;
  private readonly phiBuf: Float64Array;
  private readonly components: CompiledComponent[];
  private readonly edges: Edge[];

  constructor(
    sheet: Sheet,
    getDef: (id: string) => ComponentDefinition | undefined
  ) {
    this.wireIds = sheet.wires.map((w) => w.id);
    this.wireSegCounts = sheet.wires.map((w) => Math.max(0, w.points.length - 1));
    this.result = {};
    for (let i = 0; i < sheet.wires.length; i++) {
      this.result[sheet.wires[i].id] = new Array(this.wireSegCounts[i]).fill(0);
    }

    if (sheet.wires.length === 0) {
      this.compPinVertices = [];
      this.injBuf = new Float64Array(0);
      this.phiBuf = new Float64Array(0);
      this.components = [];
      this.edges = [];
      return;
    }

    const keyToIdx = new Map<string, number>();
    const pts: Point[] = [];
    const getOrAdd = (p: Point): number => {
      const k = pointKey(p);
      let idx = keyToIdx.get(k);
      if (idx === undefined) {
        idx = pts.length;
        keyToIdx.set(k, idx);
        pts.push({ x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 });
      }
      return idx;
    };

    for (const w of sheet.wires) {
      for (const p of w.points) getOrAdd(p);
    }

    this.compPinVertices = [];
    const pinVertexIndices = new Set<number>();
    for (const comp of sheet.components) {
      const def = getDef(comp.definitionId);
      if (!def) continue;
      const pinPos = getComponentPinPositions(comp, def);
      const verts: number[] = [];
      for (let i = 0; i < pinPos.length; i++) {
        const vIdx = getOrAdd(pinPos[i]);
        verts.push(vIdx);
        pinVertexIndices.add(vIdx);
      }
      this.compPinVertices.push({ compId: comp.id, vertices: verts });
    }

    const blockedKeys = new Set<string>();
    for (const idx of pinVertexIndices) blockedKeys.add(pointKey(pts[idx]));
    const connectableVertexSet = new Set<number>(pinVertexIndices);

    for (const j of sheet.junctions) {
      const jIdx = getOrAdd(j);
      connectableVertexSet.add(jIdx);
      blockedKeys.add(pointKey(pts[jIdx]));
    }
    for (const lbl of sheet.netLabels) {
      const lIdx = getOrAdd({ x: lbl.x, y: lbl.y });
      connectableVertexSet.add(lIdx);
      blockedKeys.add(pointKey(pts[lIdx]));
    }

    const passThroughKeys = findCollinearPassThroughKeys(sheet, blockedKeys);
    for (const w of sheet.wires) {
      if (w.points.length === 0) continue;
      for (const endPt of [w.points[0], w.points[w.points.length - 1]]) {
        const k = pointKey(endPt);
        if (!passThroughKeys.has(k)) {
          connectableVertexSet.add(getOrAdd(endPt));
        }
      }
    }

    this.edges = [];
    const adj: number[][] = Array.from({ length: pts.length }, () => []);

    for (let wi = 0; wi < sheet.wires.length; wi++) {
      const w = sheet.wires[wi];
      for (let s = 0; s < w.points.length - 1; s++) {
        const a = w.points[s];
        const b = w.points[s + 1];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const lenSq = dx * dx + dy * dy;
        if (lenSq < 1e-6) continue;

        const inner: { idx: number; t: number }[] = [];
        for (const vIdx of connectableVertexSet) {
          const pt = pts[vIdx];
          if (!isPointOnSegment(pt, a, b, false)) continue;
          const t = ((pt.x - a.x) * dx + (pt.y - a.y) * dy) / lenSq;
          inner.push({ idx: vIdx, t });
        }
        inner.sort((p1, p2) => p1.t - p2.t);

        const chain = [getOrAdd(a), ...inner.map((it) => it.idx), getOrAdd(b)];
        for (let k = 0; k < chain.length - 1; k++) {
          const u = chain[k];
          const v = chain[k + 1];
          if (u === v) continue;
          this.edges.push({ u, v, wireIdx: wi, segIdx: s });
          adj[u].push(v);
          adj[v].push(u);
        }
      }
    }

    this.injBuf = new Float64Array(pts.length);
    this.phiBuf = new Float64Array(pts.length);
    this.components = [];

    const visited = new Uint8Array(pts.length);
    const compIdOfVert = new Int32Array(pts.length).fill(-1);
    const localIdxOfVert = new Int32Array(pts.length).fill(-1);

    for (let start = 0; start < pts.length; start++) {
      if (visited[start] || adj[start].length === 0) continue;

      const compVerts: number[] = [];
      const queue: number[] = [start];
      let qHead = 0;
      visited[start] = 1;

      while (qHead < queue.length) {
        const cur = queue[qHead++];
        compVerts.push(cur);
        for (const nb of adj[cur]) {
          if (!visited[nb]) {
            visited[nb] = 1;
            queue.push(nb);
          }
        }
      }

      if (compVerts.length < 2) continue;
      const compIdx = this.components.length;
      const m = compVerts.length;
      const nSolve = m - 1;
      for (let i = 0; i < m; i++) {
        compIdOfVert[compVerts[i]] = compIdx;
        localIdxOfVert[compVerts[i]] = i;
      }

      const L = new Float64Array(nSolve * nSolve);
      for (const e of this.edges) {
        if (compIdOfVert[e.u] !== compIdx || compIdOfVert[e.v] !== compIdx) continue;
        const lu = localIdxOfVert[e.u];
        const lv = localIdxOfVert[e.v];
        if (lu < nSolve) L[lu * nSolve + lu] += 1;
        if (lv < nSolve) L[lv * nSolve + lv] += 1;
        if (lu < nSolve && lv < nSolve) {
          L[lu * nSolve + lv] -= 1;
          L[lv * nSolve + lu] -= 1;
        }
      }

      const luFac = factorizeLU(L, nSolve);
      this.components.push({
        verts: compVerts,
        lu: luFac.ok ? luFac : null,
        rhsBuf: new Float64Array(nSolve),
        solBuf: new Float64Array(nSolve),
      });
    }
  }

  solve(pinInjections: Record<string, number[]>): Record<string, number[]> {
    if (this.wireIds.length === 0) return this.result;

    this.injBuf.fill(0);
    this.phiBuf.fill(0);

    for (let c = 0; c < this.compPinVertices.length; c++) {
      const entry = this.compPinVertices[c];
      const injs = pinInjections[entry.compId];
      if (!injs) continue;
      const verts = entry.vertices;
      const limit = Math.min(verts.length, injs.length);
      for (let i = 0; i < limit; i++) {
        const val = injs[i];
        if (val > 1e-12 || val < -1e-12) {
          this.injBuf[verts[i]] += val;
        }
      }
    }

    for (let c = 0; c < this.components.length; c++) {
      const comp = this.components[c];
      if (!comp.lu) continue;
      const verts = comp.verts;
      const m = verts.length;
      const nSolve = m - 1;

      let hasCurrent = false;
      let sumInj = 0;
      for (let i = 0; i < m; i++) {
        const inj = this.injBuf[verts[i]];
        if (inj > 1e-9 || inj < -1e-9) hasCurrent = true;
        sumInj += inj;
      }
      if (!hasCurrent) continue;

      const avgRes = sumInj / m;
      for (let i = 0; i < nSolve; i++) {
        comp.rhsBuf[i] = this.injBuf[verts[i]] - avgRes;
      }

      solveLU(comp.lu, comp.rhsBuf, comp.solBuf);
      for (let i = 0; i < nSolve; i++) {
        this.phiBuf[verts[i]] = comp.solBuf[i];
      }
      this.phiBuf[verts[nSolve]] = 0;
    }

    for (let wi = 0; wi < this.wireIds.length; wi++) {
      this.result[this.wireIds[wi]].fill(0);
    }

    for (let eIdx = 0; eIdx < this.edges.length; eIdx++) {
      const e = this.edges[eIdx];
      const iEdge = this.phiBuf[e.u] - this.phiBuf[e.v];
      const arr = this.result[this.wireIds[e.wireIdx]];
      if (Math.abs(iEdge) > Math.abs(arr[e.segIdx])) {
        arr[e.segIdx] = iEdge;
      }
    }

    for (let wi = 0; wi < this.wireIds.length; wi++) {
      const arr = this.result[this.wireIds[wi]];
      for (let s = 0; s < arr.length; s++) {
        if (Math.abs(arr[s]) < 1e-6) arr[s] = 0;
      }
    }

    const out: Record<string, number[]> = {};
    for (let wi = 0; wi < this.wireIds.length; wi++) {
      const id = this.wireIds[wi];
      out[id] = this.result[id].slice();
    }
    return out;
  }
}

export function compileWireFlow(
  sheet: Sheet,
  getDef: (id: string) => ComponentDefinition | undefined
): CompiledWireFlow {
  return new CompiledWireFlow(sheet, getDef);
}

/**
 * Calcula las corrientes por segmento (en sentido points[s] -> points[s+1]) para todos los cables.
 * `pinInjections[compId][pinIdx]` = corriente (A) que ENTRA a la red desde ese pin.
 */
export function computeWireSegmentCurrents(
  sheet: Sheet,
  getDef: (id: string) => ComponentDefinition | undefined,
  pinInjections: Record<string, number[]>
): Record<string, number[]> {
  return new CompiledWireFlow(sheet, getDef).solve(pinInjections);
}
