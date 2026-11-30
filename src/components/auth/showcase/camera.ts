import { FLOOR_D, FLOOR_W } from "./plantModel";

type Vec3 = [number, number, number];

export interface Camera {
  C: Vec3;
  f: Vec3;
  r: Vec3;
  u: Vec3;
}

export interface Fit {
  width: number;
  height: number;
  F: number;
  cx: number;
  cy: number;
}

// Orbit camera looking at the floor centre: yaw around the vertical axis, pitch above the floor
export function makeCamera(yaw: number, pitch: number, dist: number): Camera {
  const cp = Math.cos(pitch);
  const C: Vec3 = [dist * cp * Math.sin(yaw), dist * Math.sin(pitch), -dist * cp * Math.cos(yaw)];
  const len = Math.hypot(C[0], C[1], C[2]);
  const f: Vec3 = [-C[0] / len, -C[1] / len, -C[2] / len];
  const rl = Math.hypot(f[2], f[0]);
  const r: Vec3 = [f[2] / rl, 0, -f[0] / rl];
  const u: Vec3 = [f[1] * r[2] - f[2] * r[1], f[2] * r[0] - f[0] * r[2], f[0] * r[1] - f[1] * r[0]];
  return { C, f, r, u };
}

// Perspective projection with a unit focal length; returns [x, y, depth]
export function view(cam: Camera, X: number, Y: number, Z: number): Vec3 {
  const dx = X - cam.C[0];
  const dy = Y - cam.C[1];
  const dz = Z - cam.C[2];
  const pz = dx * cam.f[0] + dy * cam.f[1] + dz * cam.f[2];
  return [(dx * cam.r[0] + dy * cam.r[1] + dz * cam.r[2]) / pz, (dx * cam.u[0] + dy * cam.u[1] + dz * cam.u[2]) / pz, pz];
}

// Scale and centre that keep every point inside the canvas for all the given cameras,
// so the orbit never zooms or clips
export function fitView(
  width: number,
  height: number,
  cams: Camera[],
  pts: Vec3[],
  pad: { l: number; r: number; t: number; b: number },
): Fit {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const cam of cams) {
    for (const p of pts) {
      const v = view(cam, p[0], p[1], p[2]);
      minX = Math.min(minX, v[0]);
      maxX = Math.max(maxX, v[0]);
      minY = Math.min(minY, v[1]);
      maxY = Math.max(maxY, v[1]);
    }
  }
  const F = Math.min((width - pad.l - pad.r) / (maxX - minX), (height - pad.t - pad.b) / (maxY - minY));
  return {
    width,
    height,
    F,
    cx: pad.l + (width - pad.l - pad.r) / 2 - (F * (minX + maxX)) / 2,
    cy: pad.t + (height - pad.t - pad.b) / 2 + (F * (minY + maxY)) / 2,
  };
}

// World point for plan coordinates (x right, y down the drawing, h up), centred on the floor
export const toWorld = (x: number, y: number, h = 0): Vec3 => [x - FLOOR_W / 2, h, FLOOR_D / 2 - y];

// Plan coordinates straight to canvas pixels: [x, y, depth]
export const projector = (cam: Camera, fit: Fit) => (x: number, y: number, h = 0) => {
  const v = view(cam, x - FLOOR_W / 2, h, FLOOR_D / 2 - y);
  return [fit.cx + fit.F * v[0], fit.cy - fit.F * v[1], v[2]] as Vec3;
};
