/**
 * Extractor de Netlist (conectividad eléctrica) a partir de una hoja del esquema.
 * Utiliza Union-Find para unificar pines, cables, uniones explícitas y etiquetas de red.
 */

import { getComponentPinPositions, isPointOnSegment, pointKey } from './geometry';
import type { ComponentDefinition, Point, Sheet } from './types';

export interface NetlistResult {
  /** Mapeo componentId -> array de nodeId por índice de pin (0 = GND) */
  componentPinNodes: Record<string, number[]>;
  /** Mapeo wireId -> nodeId */
  wireNodes: Record<string, number>;
  /** Número total de nodos activos (sin contar GND=0) */
  nodeCount: number;
  /** Si existe al menos una referencia a tierra */
  hasGround: boolean;
  /** Puntos reales de unión donde se deben dibujar puntos de unión (3+ ramas conectadas) */
  computedJunctions: Point[];
  /** Cantidad de pines conectados por nodo (para ERC) */
  nodePinCounts: Record<number, number>;
  /** Mapa de nombre de red -> nodeId */
  namedNets: Record<string, number>;
}

class UnionFind {
  private parent: number[];
  constructor(size: number) {
    this.parent = Array.from({ length: size }, (_, i) => i);
  }
  find(i: number): number {
    while (this.parent[i] !== i) {
      this.parent[i] = this.parent[this.parent[i]];
      i = this.parent[i];
    }
    return i;
  }
  union(a: number, b: number): void {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) this.parent[ra] = rb;
  }
}

/**
 * Identifica puntos donde exactamente 2 extremos de cable se encuentran en línea recta
 * (colineales y en sentidos opuestos) sin coincidir con un pin, unión explícita o etiqueta.
 * Sirve para evitar falsas uniones en T cuando otro cable cruza en + por ese punto.
 */
export function findCollinearPassThroughKeys(
  sheet: Sheet,
  blockedKeys: Set<string>
): Set<string> {
  const dirsByKey = new Map<string, { dx: number; dy: number }[]>();
  const interiorKeys = new Set<string>();

  for (const w of sheet.wires) {
    if (w.points.length < 2) continue;
    for (let i = 1; i < w.points.length - 1; i++) {
      interiorKeys.add(pointKey(w.points[i]));
    }

    const addEndDir = (pEnd: Point, pOther: Point) => {
      const dx = pOther.x - pEnd.x;
      const dy = pOther.y - pEnd.y;
      const len = Math.hypot(dx, dy);
      if (len < 1e-4) return;
      const k = pointKey(pEnd);
      const list = dirsByKey.get(k) ?? [];
      list.push({ dx: dx / len, dy: dy / len });
      dirsByKey.set(k, list);
    };

    addEndDir(w.points[0], w.points[1]);
    addEndDir(w.points[w.points.length - 1], w.points[w.points.length - 2]);
  }

  const out = new Set<string>();
  for (const [key, dirs] of dirsByKey.entries()) {
    if (blockedKeys.has(key) || interiorKeys.has(key)) continue;
    if (dirs.length === 2) {
      const [d0, d1] = dirs;
      if (Math.abs(d0.dx + d1.dx) < 1e-3 && Math.abs(d0.dy + d1.dy) < 1e-3) {
        out.add(key);
      }
    }
  }
  return out;
}

/**
 * Extrae el netlist eléctrico de una hoja.
 */
export function extractNetlist(
  sheet: Sheet,
  getDef: (defId: string) => ComponentDefinition | undefined
): NetlistResult {
  // 1. Recolectar todos los puntos relevantes (pines, vértices de cable, etiquetas, uniones explícitas)
  const pointIndexMap = new Map<string, number>();
  const pointsList: Point[] = [];
  const branchCountByKey = new Map<string, number>();

  const registerPoint = (p: Point, addBranch = 0): number => {
    const key = pointKey(p);
    let idx = pointIndexMap.get(key);
    if (idx === undefined) {
      idx = pointsList.length;
      pointIndexMap.set(key, idx);
      pointsList.push({ x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 });
    }
    if (addBranch > 0) {
      branchCountByKey.set(key, (branchCountByKey.get(key) ?? 0) + addBranch);
    }
    return idx;
  };

  // Registrar pines de componentes
  const compPinIndices: Record<string, number[]> = {};
  const groundPointIndices: number[] = [];
  const vccNetGroups = new Map<string, number[]>();

  for (const comp of sheet.components) {
    const def = getDef(comp.definitionId);
    if (!def) continue;
    const pinPositions = getComponentPinPositions(comp, def);
    const indices: number[] = [];
    for (let i = 0; i < pinPositions.length; i++) {
      const idx = registerPoint(pinPositions[i], 1);
      indices.push(idx);
      if (def.modelType === 'ground') {
        groundPointIndices.push(idx);
      } else if (def.modelType === 'vcc') {
        const railName = String(comp.params.netName ?? 'VCC');
        const list = vccNetGroups.get(railName) ?? [];
        list.push(idx);
        vccNetGroups.set(railName, list);
      } else if (def.modelType === 'terminal' && comp.params.netName) {
        const railName = String(comp.params.netName);
        const list = vccNetGroups.get(railName) ?? [];
        list.push(idx);
        vccNetGroups.set(railName, list);
      }
    }
    compPinIndices[comp.id] = indices;
  }

  // Registrar vértices de cables
  const wirePointIndices: Record<string, number[]> = {};
  for (const wire of sheet.wires) {
    const indices: number[] = [];
    for (let i = 0; i < wire.points.length; i++) {
      // Extremos suman 1 rama; vértices interiores suman 2 (entrada y salida)
      const isEnd = i === 0 || i === wire.points.length - 1;
      const idx = registerPoint(wire.points[i], isEnd ? 1 : 2);
      indices.push(idx);
    }
    wirePointIndices[wire.id] = indices;
  }

  // Registrar uniones explícitas
  const explicitJunctionIndices: number[] = [];
  for (const j of sheet.junctions) {
    explicitJunctionIndices.push(registerPoint(j, 0));
  }

  // Registrar etiquetas de red
  const labelGroups = new Map<string, number[]>();
  for (const label of sheet.netLabels) {
    const idx = registerPoint({ x: label.x, y: label.y }, 0);
    const name = label.name.trim();
    if (name) {
      const list = labelGroups.get(name) ?? [];
      list.push(idx);
      labelGroups.set(name, list);
    }
  }

  // 2. Construir Union-Find
  const uf = new UnionFind(pointsList.length);

  // Unir todos los vértices de un mismo cable
  for (const wire of sheet.wires) {
    const indices = wirePointIndices[wire.id];
    for (let i = 0; i < indices.length - 1; i++) {
      uf.union(indices[i], indices[i + 1]);
    }
    if (wire.netName) {
      const list = labelGroups.get(wire.netName) ?? [];
      if (indices.length > 0) list.push(indices[0]);
      labelGroups.set(wire.netName, list);
    }
  }

  // Unir cualquier pin, extremo de cable, etiqueta o unión explícita que caiga sobre un segmento de cable (unión en T)
  const tJunctionKeys = new Set<string>();
  const wireEndPointSet = new Set<number>();
  for (const wire of sheet.wires) {
    const indices = wirePointIndices[wire.id];
    if (indices.length > 0) {
      wireEndPointSet.add(indices[0]);
      wireEndPointSet.add(indices[indices.length - 1]);
    }
  }
  const pinIndexSet = new Set<number>();
  for (const indices of Object.values(compPinIndices)) {
    for (const idx of indices) pinIndexSet.add(idx);
  }
  const explicitJSet = new Set<number>(explicitJunctionIndices);
  const labelIndexSet = new Set<number>();
  for (const list of labelGroups.values()) {
    for (const idx of list) labelIndexSet.add(idx);
  }

  const blockedKeys = new Set<string>();
  for (const idx of pinIndexSet) blockedKeys.add(pointKey(pointsList[idx]));
  for (const idx of explicitJSet) blockedKeys.add(pointKey(pointsList[idx]));
  for (const idx of labelIndexSet) blockedKeys.add(pointKey(pointsList[idx]));
  const passThroughKeys = findCollinearPassThroughKeys(sheet, blockedKeys);

  for (const wire of sheet.wires) {
    const wIndices = wirePointIndices[wire.id];
    for (let seg = 0; seg < wire.points.length - 1; seg++) {
      const a = wire.points[seg];
      const b = wire.points[seg + 1];
      for (let pIdx = 0; pIdx < pointsList.length; pIdx++) {
        const pt = pointsList[pIdx];
        if (!isPointOnSegment(pt, a, b, false)) continue;
        const ptKey = pointKey(pt);
        const isTerminalEnd = wireEndPointSet.has(pIdx) && !passThroughKeys.has(ptKey);
        // Conectar si es pin, extremo terminal de otro cable (unión T real), unión explícita o etiqueta de red
        if (
          pinIndexSet.has(pIdx) ||
          isTerminalEnd ||
          explicitJSet.has(pIdx) ||
          labelIndexSet.has(pIdx)
        ) {
          uf.union(wIndices[seg], pIdx);
          tJunctionKeys.add(ptKey);
        }
      }
    }
  }

  // Unir etiquetas con el mismo nombre
  for (const [name, indices] of labelGroups.entries()) {
    for (let i = 1; i < indices.length; i++) {
      uf.union(indices[0], indices[i]);
    }
    if (name.toUpperCase() === 'GND' || name === '0') {
      for (const idx of indices) groundPointIndices.push(idx);
    }
  }

  // Unir terminales con el mismo nombre de riel
  for (const [, indices] of vccNetGroups.entries()) {
    for (let i = 1; i < indices.length; i++) {
      uf.union(indices[0], indices[i]);
    }
  }

  // Unir todas las tierras entre sí
  for (let i = 1; i < groundPointIndices.length; i++) {
    uf.union(groundPointIndices[0], groundPointIndices[i]);
  }

  // 3. Asignar IDs numéricos a los nodos (0 = GND)
  const hasGround = groundPointIndices.length > 0;
  const groundRoot = hasGround ? uf.find(groundPointIndices[0]) : -1;
  const rootToNode = new Map<number, number>();
  if (hasGround) {
    rootToNode.set(groundRoot, 0);
  }

  let nextNode = 1;
  const getNodeId = (ptIdx: number): number => {
    const root = uf.find(ptIdx);
    let nodeId = rootToNode.get(root);
    if (nodeId === undefined) {
      nodeId = nextNode++;
      rootToNode.set(root, nodeId);
    }
    return nodeId;
  };

  const componentPinNodes: Record<string, number[]> = {};
  const nodePinCounts: Record<number, number> = {};

  for (const comp of sheet.components) {
    const indices = compPinIndices[comp.id] ?? [];
    const nodes = indices.map((idx) => {
      const n = getNodeId(idx);
      nodePinCounts[n] = (nodePinCounts[n] ?? 0) + 1;
      return n;
    });
    componentPinNodes[comp.id] = nodes;
  }

  const wireNodes: Record<string, number> = {};
  for (const wire of sheet.wires) {
    const indices = wirePointIndices[wire.id];
    if (indices && indices.length > 0) {
      wireNodes[wire.id] = getNodeId(indices[0]);
    }
  }

  const namedNets: Record<string, number> = {};
  for (const [name, indices] of labelGroups.entries()) {
    if (indices.length > 0) namedNets[name] = getNodeId(indices[0]);
  }

  // 4. Calcular puntos de unión visibles (solo donde hay conexión real de 3+ ramas o unión T)
  const computedJunctions: Point[] = [];
  const addedJunctionKeys = new Set<string>();
  for (const [key, idx] of pointIndexMap.entries()) {
    const branches = branchCountByKey.get(key) ?? 0;
    const isPassThrough = passThroughKeys.has(key) && !explicitJSet.has(idx);
    if (!isPassThrough && (branches >= 3 || tJunctionKeys.has(key) || explicitJSet.has(idx))) {
      if (!addedJunctionKeys.has(key)) {
        addedJunctionKeys.add(key);
        computedJunctions.push(pointsList[idx]);
      }
    }
  }

  return {
    componentPinNodes,
    wireNodes,
    nodeCount: nextNode - 1,
    hasGround,
    computedJunctions,
    nodePinCounts,
    namedNets,
  };
}
