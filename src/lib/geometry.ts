// Geometry rules of the floor plan editor. Coordinates are canvas units (the same
// numbers the API stores in sector points and machine posX/posY).

export interface Point {
  x: number;
  y: number;
}

export interface SectorShape {
  id: string;
  name: string;
  points: Point[];
}

export interface MachineSpot {
  id: string;
  position: Point;
}

export const GRID_SIZE = 20;
// Machines are drawn as a 24x24 square centered on their position
export const MACHINE_SIZE = 24;
export const MIN_SECTOR_SIDE = GRID_SIZE;
export const MIN_SECTOR_AREA = GRID_SIZE * GRID_SIZE;

const EPSILON = 1e-9;

export const samePoint = (a: Point, b: Point) => Math.abs(a.x - b.x) < EPSILON && Math.abs(a.y - b.y) < EPSILON;

export const polygonArea = (points: Point[]): number => {
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) / 2;
};

export const boundingBox = (points: Point[]) => {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const maxX = Math.max(...xs);
  const maxY = Math.max(...ys);
  return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY };
};

export const centroid = (points: Point[]): Point => ({
  x: points.reduce((s, p) => s + p.x, 0) / points.length,
  y: points.reduce((s, p) => s + p.y, 0) / points.length,
});

const cross = (o: Point, a: Point, b: Point) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

const onSegment = (p: Point, a: Point, b: Point) =>
  Math.abs(cross(a, b, p)) < EPSILON &&
  p.x >= Math.min(a.x, b.x) - EPSILON &&
  p.x <= Math.max(a.x, b.x) + EPSILON &&
  p.y >= Math.min(a.y, b.y) - EPSILON &&
  p.y <= Math.max(a.y, b.y) + EPSILON;

export const isPointOnBoundary = (point: Point, polygon: Point[]) =>
  polygon.some((a, i) => onSegment(point, a, polygon[(i + 1) % polygon.length]));

// Ray casting; points exactly on an edge count as outside (use isPointOnBoundary when that matters)
export const isPointInPolygon = (point: Point, polygon: Point[]): boolean => {
  if (polygon.length < 3 || isPointOnBoundary(point, polygon)) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i];
    const b = polygon[j];
    const crosses = a.y > point.y !== b.y > point.y && point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x;
    if (crosses) inside = !inside;
  }
  return inside;
};

// True only when the segments cross at a single interior point (touching ends or overlapping collinear edges is not a crossing)
const segmentsProperlyCross = (a: Point, b: Point, c: Point, d: Point) => {
  const d1 = cross(c, d, a);
  const d2 = cross(c, d, b);
  const d3 = cross(a, b, c);
  const d4 = cross(a, b, d);
  return ((d1 > EPSILON && d2 < -EPSILON) || (d1 < -EPSILON && d2 > EPSILON)) &&
    ((d3 > EPSILON && d4 < -EPSILON) || (d3 < -EPSILON && d4 > EPSILON));
};

export const isSelfIntersecting = (points: Point[]): boolean => {
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const a = points[i];
    const b = points[(i + 1) % n];
    for (let j = i + 1; j < n; j++) {
      // Neighbouring edges share a vertex; that is not a crossing
      if (j === i || (j + 1) % n === i || (i + 1) % n === j) continue;
      const c = points[j];
      const d = points[(j + 1) % n];
      if (segmentsProperlyCross(a, b, c, d)) return true;
      // An edge folding back over a non-neighbouring edge also breaks the outline
      if (onSegment(c, a, b) || onSegment(d, a, b) || onSegment(a, c, d) || onSegment(b, c, d)) return true;
    }
  }
  return false;
};

const edgeMidpoints = (polygon: Point[]) =>
  polygon.map((a, i) => {
    const b = polygon[(i + 1) % polygon.length];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  });

// Sectors may share an edge (adjacent rooms) but their insides cannot overlap
export const polygonsOverlap = (first: Point[], second: Point[]): boolean => {
  for (let i = 0; i < first.length; i++) {
    const a = first[i];
    const b = first[(i + 1) % first.length];
    for (let j = 0; j < second.length; j++) {
      if (segmentsProperlyCross(a, b, second[j], second[(j + 1) % second.length])) return true;
    }
  }
  const probes = (polygon: Point[]) => [...polygon, ...edgeMidpoints(polygon), centroid(polygon)];
  if (probes(first).some((p) => isPointInPolygon(p, second))) return true;
  if (probes(second).some((p) => isPointInPolygon(p, first))) return true;
  // Same outline drawn twice: every probe sits on the other boundary
  return polygonArea(first) > 0 && first.every((p) => isPointOnBoundary(p, second)) && isPointInPolygon(centroid(first), second);
};

// Returns the message to show the user, or null when the polygon can become a sector
export const validateSectorPolygon = (points: Point[], otherSectors: SectorShape[]): string | null => {
  if (points.length < 3) return "A sector needs at least 3 points.";
  // Crossing lines first: a bow-tie's area cancels out and would read as "too small"
  if (isSelfIntersecting(points)) return "The sector's lines cross each other. Draw the outline without crossing lines.";
  const box = boundingBox(points);
  if (box.width < MIN_SECTOR_SIDE || box.height < MIN_SECTOR_SIDE || polygonArea(points) < MIN_SECTOR_AREA) {
    return "This sector is too small. Make it at least one grid square wide and tall.";
  }
  const overlapped = otherSectors.find((s) => s.points.length >= 3 && polygonsOverlap(points, s.points));
  if (overlapped) return `Sectors can't overlap. This one overlaps "${overlapped.name || "Untitled sector"}".`;
  return null;
};

// The sector whose inside contains the point; with nested or touching shapes the smallest wins
export const findSectorAt = <T extends SectorShape>(point: Point, sectors: T[]): T | null => {
  const containing = sectors.filter((s) => isPointInPolygon(point, s.points));
  if (containing.length === 0) return null;
  return containing.reduce((best, s) => (polygonArea(s.points) < polygonArea(best.points) ? s : best));
};

export type PlacementResult<T> = { ok: true; sector: T } | { ok: false; message: string };

export const validateMachinePlacement = <T extends SectorShape>(
  point: Point,
  sectors: T[],
  machines: MachineSpot[],
  ignoreMachineId?: string,
): PlacementResult<T> => {
  const sector = findSectorAt(point, sectors);
  if (!sector) return { ok: false, message: "Place the machine inside a sector." };
  const crowded = machines.some(
    (m) =>
      m.id !== ignoreMachineId &&
      Math.abs(m.position.x - point.x) < MACHINE_SIZE &&
      Math.abs(m.position.y - point.y) < MACHINE_SIZE,
  );
  if (crowded) return { ok: false, message: "There is already a machine here. Leave some space between machines." };
  return { ok: true, sector };
};

export const snapToGrid = (p: Point, enabled: boolean): Point =>
  enabled ? { x: Math.round(p.x / GRID_SIZE) * GRID_SIZE, y: Math.round(p.y / GRID_SIZE) * GRID_SIZE } : p;
