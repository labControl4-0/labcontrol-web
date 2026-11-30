import { COLORS, lerp, mixRGB, type RGB } from "./palette";

export const FLOOR_TEMP = 21;
export const RAMP_MAX = 88;

// Temperature colour ramp of the thermal map, shared with its legend:
// cool floor in faint blue, warning amber, critical red
export const TEMPERATURE_RAMP: [number, RGB, number][] = [
  [FLOOR_TEMP, [59, 130, 246], 0.3],
  [40, [96, 165, 250], 0.62],
  [60, [191, 219, 254], 0.92],
  [75, COLORS.warn, 1],
  [RAMP_MAX, COLORS.stop, 1],
];

export function rampAt(temp: number): [RGB, number] {
  if (temp <= TEMPERATURE_RAMP[0][0]) return [TEMPERATURE_RAMP[0][1], TEMPERATURE_RAMP[0][2]];
  for (let i = 1; i < TEMPERATURE_RAMP.length; i++) {
    if (temp <= TEMPERATURE_RAMP[i][0]) {
      const [t0, c0, a0] = TEMPERATURE_RAMP[i - 1];
      const [t1, c1, a1] = TEMPERATURE_RAMP[i];
      const k = (temp - t0) / (t1 - t0);
      return [mixRGB(c0, c1, k), lerp(a0, a1, k)];
    }
  }
  const last = TEMPERATURE_RAMP[TEMPERATURE_RAMP.length - 1];
  return [last[1], last[2]];
}
