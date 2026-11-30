/**
 * Utilidades geométricas en coordenadas de rejilla (grid units).
 * 1 unidad de rejilla = 20 px = 0.1 in / 2.54 mm por defecto.
 */

import type { ComponentDefinition, ComponentInstance, Point, Rotation, Wire } from './types';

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
 * Devuelve las posiciones absolutas de todos los pines de una instancia de componente.
 */
export function getComponentPinPositions(
  comp: ComponentInstance,
  def: ComponentDefinition
): Point[] {
  return def.pins.map((pin) =>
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
