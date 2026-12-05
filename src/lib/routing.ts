/** Walking order for one technician. This never feeds the priority score. */

export type MapPoint = {
  id: string;
  x: number;
  y: number;
  floor: number;
};

/** One floor change is a long walk via the stairs, longer than any room on the same floor. */
export const FLOOR_PENALTY = 1000;

export function travelDistance(a: Pick<MapPoint, "x" | "y" | "floor">, b: Pick<MapPoint, "x" | "y" | "floor">): number {
  const flat = Math.hypot(a.x - b.x, a.y - b.y);
  return flat + Math.abs(a.floor - b.floor) * FLOOR_PENALTY;
}

/** Nearest-next route. The input order is ignored. */
export function routeOrder<T extends MapPoint>(start: Pick<MapPoint, "x" | "y" | "floor">, jobs: T[]): T[] {
  const left = [...jobs];
  const ordered: T[] = [];
  let cursor = start;
  while (left.length > 0) {
    let bestIndex = 0;
    let bestDistance = Infinity;
    for (let i = 0; i < left.length; i += 1) {
      const distance = travelDistance(cursor, left[i]);
      if (distance < bestDistance) {
        bestDistance = distance;
        bestIndex = i;
      }
    }
    const [next] = left.splice(bestIndex, 1);
    ordered.push(next);
    cursor = next;
  }
  return ordered;
}
