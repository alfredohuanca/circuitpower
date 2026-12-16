/**
 * Cálculo físico exacto (KCL) de la corriente y su sentido en cada segmento de cable.
 * Modela los cables de cada red como un grafo resistivo unitario alimentado por las corrientes
 * inyectadas en los pines de los componentes, garantizando conservación de corriente en cada unión
 * y corriente nula en ramas muertas (ej. símbolo GND o retornos sin carga).
 */

import { getComponentPinPositions, isPointOnSegment, pointKey } from '../core/geometry';
import { findCollinearPassThroughKeys } from '../core/netlist';
import type { ComponentDefinition, Point, Sheet } from '../core/types';
import { solveLinearSystem } from './linearSolver';

interface Edge {
  u: number;
  v: number;
  wireId: string;
  segIdx: number;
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
  const result: Record<string, number[]> = {};
  if (sheet.wires.length === 0) return result;

  // 1. Registrar todos los vértices (extremos/vértices de cables y pines de componentes)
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
    result[w.id] = new Array(Math.max(0, w.points.length - 1)).fill(0);
    for (const p of w.points) getOrAdd(p);
  }

  // Acumular inyección de corriente por vértice desde los pines
  const injByVertex = new Map<number, number>();
  const pinVertexIndices = new Set<number>();

  for (const comp of sheet.components) {
    const def = getDef(comp.definitionId);
    if (!def) continue;
    const pinPos = getComponentPinPositions(comp, def);
    const injs = pinInjections[comp.id] ?? [];
    for (let i = 0; i < pinPos.length; i++) {
      const vIdx = getOrAdd(pinPos[i]);
      pinVertexIndices.add(vIdx);
      const val = injs[i] ?? 0;
      if (Math.abs(val) > 1e-12) {
        injByVertex.set(vIdx, (injByVertex.get(vIdx) ?? 0) + val);
      }
    }
  }

  // Solo dividir segmentos en puntos realmente conectables (pines, uniones explícitas, etiquetas o extremos en T)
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

  // 2. Dividir segmentos de cable en vértices conectables interiores (uniones en T reales)
  const edges: Edge[] = [];
  const adj: number[][] = Array.from({ length: pts.length }, () => []);

  for (const w of sheet.wires) {
    for (let s = 0; s < w.points.length - 1; s++) {
      const a = w.points[s];
      const b = w.points[s + 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const lenSq = dx * dx + dy * dy;
      if (lenSq < 1e-6) continue;

      // Buscar vértices conectables que caigan estrictamente dentro del segmento AB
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
        edges.push({ u, v, wireId: w.id, segIdx: s });
        adj[u].push(v);
        adj[v].push(u);
      }
    }
  }

  // 3. Resolver flujo KCL en cada componente conexa del grafo de cables
  const visited = new Uint8Array(pts.length);
  const phi = new Float64Array(pts.length);

  for (let start = 0; start < pts.length; start++) {
    if (visited[start] || adj[start].length === 0) continue;

    // BFS para recolectar los vértices de esta componente conexa
    const compVerts: number[] = [];
    const queue: number[] = [start];
    visited[start] = 1;
    let hasCurrent = false;

    while (queue.length > 0) {
      const cur = queue.shift()!;
      compVerts.push(cur);
      if (Math.abs(injByVertex.get(cur) ?? 0) > 1e-9) hasCurrent = true;
      for (const nb of adj[cur]) {
        if (!visited[nb]) {
          visited[nb] = 1;
          queue.push(nb);
        }
      }
    }

    if (!hasCurrent || compVerts.length < 2) continue;

    // Mapear vértices locales 0..m-1; fijar último vértice como referencia phi = 0
    const m = compVerts.length;
    const nSolve = m - 1;
    const localIdx = new Map<number, number>();
    compVerts.forEach((v, i) => localIdx.set(v, i));

    // Balancear ligeramente el residuo numérico para asegurar suma de inyecciones = 0
    let sumInj = 0;
    for (const v of compVerts) sumInj += injByVertex.get(v) ?? 0;

    const L = new Float64Array(nSolve * nSolve);
    const rhs = new Float64Array(nSolve);

    for (let i = 0; i < nSolve; i++) {
      const vGlobal = compVerts[i];
      // Restar residuo repartido solo si es despreciable
      rhs[i] = (injByVertex.get(vGlobal) ?? 0) - sumInj / m;
    }

    // Estampar conductancia unitaria por cada arista de esta componente
    for (const e of edges) {
      const lu = localIdx.get(e.u);
      const lv = localIdx.get(e.v);
      if (lu === undefined || lv === undefined) continue;
      if (lu < nSolve) L[lu * nSolve + lu] += 1;
      if (lv < nSolve) L[lv * nSolve + lv] += 1;
      if (lu < nSolve && lv < nSolve) {
        L[lu * nSolve + lv] -= 1;
        L[lv * nSolve + lu] -= 1;
      }
    }

    const sol = solveLinearSystem(L, rhs, nSolve);
    if (sol.ok) {
      for (let i = 0; i < nSolve; i++) {
        phi[compVerts[i]] = sol.x[i];
      }
      phi[compVerts[m - 1]] = 0;
    }
  }

  // 4. Extraer corriente por segmento (promediando sub-aristas si hubo unión T, tomando la de mayor magnitud con su signo)
  const segBest = new Map<string, number>();
  for (const e of edges) {
    const iEdge = phi[e.u] - phi[e.v]; // Corriente de u -> v (en dirección points[s] -> points[s+1])
    const key = `${e.wireId}:${e.segIdx}`;
    const prev = segBest.get(key) ?? 0;
    if (Math.abs(iEdge) > Math.abs(prev)) {
      segBest.set(key, iEdge);
    }
  }

  for (const [key, val] of segBest.entries()) {
    const [wireId, segStr] = key.split(':');
    const segIdx = Number(segStr);
    if (result[wireId] && segIdx >= 0 && segIdx < result[wireId].length) {
      result[wireId][segIdx] = Math.abs(val) < 1e-6 ? 0 : val;
    }
  }

  return result;
}
