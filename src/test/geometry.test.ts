import { describe, expect, it } from "vitest";
import {
  findSectorAt,
  isPointInPolygon,
  isSelfIntersecting,
  polygonArea,
  polygonsOverlap,
  validateMachinePlacement,
  validateSectorPolygon,
  type Point,
} from "@/lib/geometry";

const pts = (...coords: [number, number][]): Point[] => coords.map(([x, y]) => ({ x, y }));

// Same shapes as the synthetic "Editor Demo" plant
const assembly = { id: "s1", name: "Assembly", points: pts([160, 120], [560, 120], [560, 420], [160, 420]) };
const welding = {
  id: "s2",
  name: "Welding",
  points: pts([620, 120], [1000, 120], [1000, 280], [820, 280], [820, 460], [620, 460]),
};

describe("isPointInPolygon", () => {
  it("finds points inside the arm of an L-shaped sector", () => {
    expect(isPointInPolygon({ x: 720, y: 380 }, welding.points)).toBe(true);
  });

  it("rejects points in the notch of the L, inside its bounding box", () => {
    expect(isPointInPolygon({ x: 900, y: 380 }, welding.points)).toBe(false);
  });

  it("works for a rectangle drawn from any corner", () => {
    const fromBottomRight = pts([560, 420], [160, 420], [160, 120], [560, 120]);
    expect(isPointInPolygon({ x: 300, y: 300 }, fromBottomRight)).toBe(true);
  });
});

describe("polygon checks", () => {
  it("computes the area of the L shape", () => {
    expect(polygonArea(welding.points)).toBe(380 * 160 + 200 * 180);
  });

  it("detects a bow-tie outline", () => {
    expect(isSelfIntersecting(pts([0, 0], [100, 100], [100, 0], [0, 100]))).toBe(true);
    expect(isSelfIntersecting(assembly.points)).toBe(false);
    expect(isSelfIntersecting(welding.points)).toBe(false);
  });

  it("lets sectors share an edge but not overlap", () => {
    const neighbour = pts([560, 120], [600, 120], [600, 420], [560, 420]);
    expect(polygonsOverlap(neighbour, assembly.points)).toBe(false);
    const crossing = pts([500, 200], [700, 200], [700, 300], [500, 300]);
    expect(polygonsOverlap(crossing, assembly.points)).toBe(true);
    const inside = pts([200, 200], [300, 200], [300, 300], [200, 300]);
    expect(polygonsOverlap(inside, assembly.points)).toBe(true);
    expect(polygonsOverlap(assembly.points, inside)).toBe(true);
    expect(polygonsOverlap([...assembly.points], assembly.points)).toBe(true);
  });
});

describe("validateSectorPolygon", () => {
  it("accepts a valid sector next to the existing ones", () => {
    expect(validateSectorPolygon(pts([160, 480], [360, 480], [360, 560], [160, 560]), [assembly, welding])).toBeNull();
  });

  it("explains each rule that fails", () => {
    expect(validateSectorPolygon(pts([0, 0], [20, 0]), [])).toMatch(/at least 3 points/);
    expect(validateSectorPolygon(pts([0, 0], [10, 0], [10, 10], [0, 10]), [])).toMatch(/too small/);
    expect(validateSectorPolygon(pts([0, 0], [100, 100], [100, 0], [0, 100]), [])).toMatch(/cross each other/);
    expect(validateSectorPolygon(pts([500, 200], [700, 200], [700, 300], [500, 300]), [assembly])).toMatch(
      /overlaps "Assembly"/,
    );
  });
});

describe("machine placement", () => {
  const machines = [{ id: "m1", position: { x: 240, y: 200 } }];

  it("returns the sector that contains the machine", () => {
    const result = validateMachinePlacement({ x: 720, y: 380 }, [assembly, welding], machines);
    expect(result).toEqual({ ok: true, sector: welding });
  });

  it("rejects machines outside every sector, including the notch of the L", () => {
    expect(validateMachinePlacement({ x: 900, y: 380 }, [assembly, welding], machines)).toEqual({
      ok: false,
      message: "Place the machine inside a sector.",
    });
  });

  it("rejects a machine on top of another one, except the machine being moved", () => {
    expect(validateMachinePlacement({ x: 250, y: 210 }, [assembly], machines).ok).toBe(false);
    expect(validateMachinePlacement({ x: 250, y: 210 }, [assembly], machines, "m1").ok).toBe(true);
  });

  it("prefers the smallest sector when shapes are nested", () => {
    const room = { id: "s3", name: "Room", points: pts([200, 160], [300, 160], [300, 260], [200, 260]) };
    expect(findSectorAt({ x: 240, y: 200 }, [assembly, room])).toBe(room);
  });
});
