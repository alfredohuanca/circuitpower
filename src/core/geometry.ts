/**
 * Utilidades geométricas en coordenadas de rejilla (grid units).
 * 1 unidad de rejilla = 20 px = 0.1 in / 2.54 mm por defecto.
 */

import { getControllerLayout } from './controllerLayout';
import { getPlcLayout } from '../plc/layout';
import type { ComponentDefinition, ComponentInstance, PinDef, Point, Rotation, Wire } from './types';

/**
 * Transforma un punto local de un componente a coordenadas absolutas de rejilla,
 * aplicando espejo (X/Y) y rotación (0, 90, 180, 270).
 */
export function transformLocalPoint(
  localX: number,
  localY: number,
  compX: number,
  compY: number,
  rotation: Rotation,
  mirrorX: boolean,
  mirrorY: boolean
): Point {
  let x = mirrorX ? -localX : localX;
  let y = mirrorY ? -localY : localY;

  let rx = x;
  let ry = y;
  switch (rotation) {
    case 90:
      rx = -y;
      ry = x;
      break;
    case 180:
      rx = -x;
      ry = -y;
      break;
    case 270:
      rx = y;
      ry = -x;
      break;
    default:
      break;
  }

  return {
    x: Math.round((compX + rx) * 100) / 100,
    y: Math.round((compY + ry) * 100) / 100,
  };
}

/**
 * Devuelve los pines efectivos de una instancia (soporta pines dinámicos en controladores industriales).
 */
export function getEffectivePins(
  comp: ComponentInstance,
  def: ComponentDefinition
): PinDef[] {
  if (def.modelType === 'industrial_controller') {
    return getControllerLayout(comp.params).pins;
  }
  if (def.modelType === 'plc_modular') {
    return getPlcLayout(comp.params, def.fixedParams).pins;
  }
  return def.pins;
}

/**
 * Devuelve las posiciones absolutas de todos los pines de una instancia de componente.
 */
export function getComponentPinPositions(
  comp: ComponentInstance,
  def: ComponentDefinition
): Point[] {
  return getEffectivePins(comp, def).map((pin) =>
    transformLocalPoint(pin.x, pin.y, comp.x, comp.y, comp.rotation, comp.mirrorX, comp.mirrorY)
  );
}

/**
 * Clave única redondeada para comparar puntos en la rejilla.
 */
export function pointKey(p: Point): string {
  return `${Math.round(p.x * 10)},${Math.round(p.y * 10)}`;
}

/**
 * Comprueba si un punto P está sobre el segmento ortogonal/recto AB (incluyendo extremos si inclusive=true).
 */
export function isPointOnSegment(
  p: Point,
  a: Point,
  b: Point,
  inclusive = true,
  eps = 0.05
): boolean {
  const minX = Math.min(a.x, b.x) - eps;
  const maxX = Math.max(a.x, b.x) + eps;
  const minY = Math.min(a.y, b.y) - eps;
  const maxY = Math.max(a.y, b.y) + eps;
  if (p.x < minX || p.x > maxX || p.y < minY || p.y > maxY) return false;

  if (!inclusive) {
    const distA = Math.hypot(p.x - a.x, p.y - a.y);
    const distB = Math.hypot(p.x - b.x, p.y - b.y);
    if (distA < eps || distB < eps) return false;
  }

  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len < eps) return inclusive && Math.hypot(p.x - a.x, p.y - a.y) < eps;

  const cross = Math.abs((p.x - a.x) * dy - (p.y - a.y) * dx) / len;
  return cross < eps;
}

/**
 * Distancia de un punto a un segmento.
 */
export function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/**
 * Auto-router ortogonal simple estilo ISIS: genera un camino en L (horizontal primero o vertical primero).
 */
export function routeOrthogonalWire(start: Point, end: Point, horizontalFirst = true): Point[] {
  const s = { x: Math.round(start.x), y: Math.round(start.y) };
  const e = { x: Math.round(end.x), y: Math.round(end.y) };
  if (s.x === e.x && s.y === e.y) return [s];
  if (s.x === e.x || s.y === e.y) return [s, e];
  const corner = horizontalFirst ? { x: e.x, y: s.y } : { x: s.x, y: e.y };
  return [s, corner, e];
}

/**
 * Encuentra intersecciones ortogonales estrictas (cruces en X sin unión) entre dos cables.
 */
export function findOrthogonalCrossing(
  a1: Point,
  a2: Point,
  b1: Point,
  b2: Point
): Point | null {
  const aHoriz = Math.abs(a1.y - a2.y) < 0.01 && Math.abs(a1.x - a2.x) > 0.01;
  const bVert = Math.abs(b1.x - b2.x) < 0.01 && Math.abs(b1.y - b2.y) > 0.01;

  if (aHoriz && bVert) {
    const minAx = Math.min(a1.x, a2.x);
    const maxAx = Math.max(a1.x, a2.x);
    const minBy = Math.min(b1.y, b2.y);
    const maxBy = Math.max(b1.y, b2.y);
    if (b1.x > minAx + 0.05 && b1.x < maxAx - 0.05 && a1.y > minBy + 0.05 && a1.y < maxBy - 0.05) {
      return { x: b1.x, y: a1.y };
    }
  }
  return null;
}

/**
 * Calcula todos los puntos donde un segmento horizontal cruza uno vertical sin ser el mismo nodo.
 */
export function computeWireJumps(
  wires: Wire[],
  wireNodes: Record<string, number>
): Map<string, Point[]> {
  const jumps = new Map<string, Point[]>();
  for (let i = 0; i < wires.length; i++) {
    const wA = wires[i];
    for (let j = 0; j < wires.length; j++) {
      if (i === j) continue;
      const wB = wires[j];
      // Solo mostrar salto si pertenecen a nodos eléctricos distintos
      if (wireNodes[wA.id] !== undefined && wireNodes[wA.id] === wireNodes[wB.id]) continue;
      for (let sa = 0; sa < wA.points.length - 1; sa++) {
        for (let sb = 0; sb < wB.points.length - 1; sb++) {
          const cross = findOrthogonalCrossing(
            wA.points[sa],
            wA.points[sa + 1],
            wB.points[sb],
            wB.points[sb + 1]
          );
          if (cross) {
            const list = jumps.get(wA.id) ?? [];
            list.push(cross);
            jumps.set(wA.id, list);
          }
        }
      }
    }
  }
  return jumps;
}

/**
 * Simplifica una polilínea eliminando puntos repetidos consecutivos y vértices
 * intermedios colineales que continúan en línea recta en el mismo sentido.
 */
export function simplifyPolyline(points: Point[]): Point[] {
  const dedup: Point[] = [];
  for (const pt of points) {
    const prev = dedup[dedup.length - 1];
    if (!prev || Math.hypot(pt.x - prev.x, pt.y - prev.y) > 1e-4) {
      dedup.push({ x: pt.x, y: pt.y });
    }
  }
  if (dedup.length <= 2) return dedup;

  const out: Point[] = [dedup[0]];
  for (let i = 1; i < dedup.length - 1; i++) {
    const a = out[out.length - 1];
    const b = dedup[i];
    const c = dedup[i + 1];
    const d1x = b.x - a.x;
    const d1y = b.y - a.y;
    const d2x = c.x - b.x;
    const d2y = c.y - b.y;
    const len1 = Math.hypot(d1x, d1y);
    const len2 = Math.hypot(d2x, d2y);
    if (len1 > 1e-4 && len2 > 1e-4) {
      const dot = (d1x / len1) * (d2x / len2) + (d1y / len1) * (d2y / len2);
      if (dot > 0.999) {
        continue;
      }
    }
    out.push(b);
  }
  out.push(dedup[dedup.length - 1]);
  return out;
}

/**
 * Fusiona un cable nuevo con tramos existentes cuando continúa desde un extremo libre
 * (no protegido por pin, unión explícita o etiqueta) sin crear nodos fantasma en cruces.
 */
export function mergeCollinearWire(
  existingWires: Wire[],
  newPoints: Point[],
  isBus: boolean,
  newId: string,
  protectedKeys: Set<string>
): Wire[] {
  let mergedPts = simplifyPolyline(newPoints);
  if (mergedPts.length < 2) return existingWires;

  const endpointCounts = new Map<string, number>();
  for (const w of existingWires) {
    if (w.points.length < 2) continue;
    const kStart = pointKey(w.points[0]);
    const kEnd = pointKey(w.points[w.points.length - 1]);
    endpointCounts.set(kStart, (endpointCounts.get(kStart) ?? 0) + 1);
    if (kEnd !== kStart) {
      endpointCounts.set(kEnd, (endpointCounts.get(kEnd) ?? 0) + 1);
    }
  }

  let wires = existingWires.slice();
  let changed = true;
  while (changed) {
    changed = false;
    const startKey = pointKey(mergedPts[0]);
    const endKey = pointKey(mergedPts[mergedPts.length - 1]);

    for (let i = 0; i < wires.length; i++) {
      const w = wires[i];
      if (Boolean(w.isBus) !== Boolean(isBus) || w.points.length < 2) continue;
      const wStartKey = pointKey(w.points[0]);
      const wEndKey = pointKey(w.points[w.points.length - 1]);

      if (
        startKey === wEndKey &&
        !protectedKeys.has(startKey) &&
        (endpointCounts.get(wEndKey) ?? 0) === 1
      ) {
        mergedPts = simplifyPolyline([...w.points, ...mergedPts.slice(1)]);
        wires.splice(i, 1);
        changed = true;
        break;
      }
      if (
        startKey === wStartKey &&
        !protectedKeys.has(startKey) &&
        (endpointCounts.get(wStartKey) ?? 0) === 1
      ) {
        mergedPts = simplifyPolyline([...w.points.slice().reverse(), ...mergedPts.slice(1)]);
        wires.splice(i, 1);
        changed = true;
        break;
      }
      if (
        endKey === wStartKey &&
        !protectedKeys.has(endKey) &&
        (endpointCounts.get(wStartKey) ?? 0) === 1
      ) {
        mergedPts = simplifyPolyline([...mergedPts, ...w.points.slice(1)]);
        wires.splice(i, 1);
        changed = true;
        break;
      }
      if (
        endKey === wEndKey &&
        !protectedKeys.has(endKey) &&
        (endpointCounts.get(wEndKey) ?? 0) === 1
      ) {
        mergedPts = simplifyPolyline([...mergedPts, ...w.points.slice().reverse().slice(1)]);
        wires.splice(i, 1);
        changed = true;
        break;
      }
    }
  }

  wires.push({ id: newId, points: mergedPts, isBus });
  return wires;
}
