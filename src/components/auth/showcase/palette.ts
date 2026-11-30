export type RGB = [number, number, number];

// Same palette as the auth screens (Tailwind values), as RGB for canvas drawing
export const COLORS = {
  stage: "#0B1220",
  stageRGB: [11, 18, 32] as RGB,
  hair: [147, 197, 253] as RGB, // blue-300
  accent: [96, 165, 250] as RGB, // blue-400
  ink: [248, 250, 252] as RGB,
  ink2: [203, 213, 225] as RGB, // slate-300
  run: [34, 197, 94] as RGB, // green-500
  warn: [251, 191, 36] as RGB, // amber-400
  stop: [248, 113, 113] as RGB, // red-400
  machineTop: [27, 43, 72] as RGB,
  machineSide: [20, 35, 63] as RGB,
  machineSideDark: [13, 23, 43] as RGB,
};

export const rgba = (c: RGB, a: number) =>
  `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a < 0 ? 0 : a > 1 ? 1 : a.toFixed(3)})`;
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const mixRGB = (a: RGB, b: RGB, t: number): RGB => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
