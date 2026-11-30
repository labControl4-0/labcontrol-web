import { fitView, makeCamera, projector, toWorld, type Fit } from "./camera";
import { COLORS, MONO, SANS, clamp01, drawCallout, easeOut, letterSpacing, rgba } from "./canvasKit";
import { FLOOR_D, FLOOR_W, SECTORS, type SimMachine } from "./plantModel";
import type { Scene, SceneFrame } from "./scene";
import { FLOOR_TEMP, rampAt } from "./temperatureRamp";

const DEG = Math.PI / 180;
const PITCH = 36 * DEG;
const DIST = 70;
const YAW = -12 * DEG;
const DRIFT = 4 * DEG;
const DRIFT_PERIOD = 60;
const COLUMNS = 120;
const ROWS = 30;
// Metres of terrain height per °C above the floor temperature
const HEIGHT_SCALE = 0.085;

// Floor temperature: each machine warms the floor around its footprint, plus a faint shimmer
function temperatureAt(machines: SimMachine[], x: number, y: number, t: number, rise: number) {
  let temp = FLOOR_TEMP + 1.4 * Math.sin(x * 0.42 + t * 0.8) * Math.sin(y * 0.55 - t * 0.6);
  for (const m of machines) {
    const dx = (x - m.cx) / (m.w * 0.42);
    const dy = (y - m.cy) / (m.d * 0.42);
    const q = dx * dx + dy * dy;
    if (q < 18) temp += (m.temp - FLOOR_TEMP) * Math.exp(-0.5 * q) * rise;
  }
  return temp;
}

// Thermal map: the floor is a terrain where height is temperature. It rises from flat,
// and an overheating machine grows into a red peak.
export function createThermalMapScene(): Scene {
  let fit: Fit | null = null;
  const sx = new Float32Array(COLUMNS);
  const sy = new Float32Array(COLUMNS);
  const tv = new Float32Array(COLUMNS);

  const getFit = (width: number, height: number) => {
    if (fit && fit.width === width && fit.height === height) return fit;
    const cams = [-1, 0, 1].map((k) => makeCamera(YAW + k * DRIFT, PITCH, DIST));
    const pts = [
      ...[
        [0, 0],
        [FLOOR_W, 0],
        [FLOOR_W, FLOOR_D + 1.6],
        [0, FLOOR_D + 1.6],
      ].map(([x, y]) => toWorld(x, y)),
      ...[
        [3, 3],
        [57, 3],
        [57, 25],
        [3, 25],
      ].map(([x, y]) => toWorld(x, y, 6.4)),
    ];
    fit = fitView(width, height, cams, pts, { l: 10, r: 10, t: 34, b: 10 });
    return fit;
  };

  return {
    reset() {
      fit = null;
    },

    draw({ ctx, width: W, height: H, intro, time, reduced, sim, callout }: SceneFrame) {
      const yaw = YAW + (reduced ? 0 : DRIFT * Math.sin((time / DRIFT_PERIOD) * Math.PI * 2));
      const P = projector(makeCamera(yaw, PITCH, DIST), getFit(W, H));
      const fade = reduced ? 1 : clamp01(intro / 0.4);
      const rise = reduced ? 1 : easeOut(clamp01((intro - 0.1) / 1.2));
      const t = reduced ? 0 : time;
      const machines = sim.machines;

      // Ridgelines from the back wall to the front; each one hides what is behind it
      for (let j = 0; j < ROWS; j++) {
        const y = (j / (ROWS - 1)) * FLOOR_D;
        for (let i = 0; i < COLUMNS; i++) {
          const x = (i / (COLUMNS - 1)) * FLOOR_W;
          const temp = temperatureAt(machines, x, y, t, rise);
          const p = P(x, y, (temp - FLOOR_TEMP) * HEIGHT_SCALE);
          sx[i] = p[0];
          sy[i] = p[1];
          tv[i] = temp;
        }
        const baseRight = P(FLOOR_W, y);
        const baseLeft = P(0, y);
        ctx.beginPath();
        ctx.moveTo(sx[0], sy[0]);
        for (let i = 1; i < COLUMNS; i++) ctx.lineTo(sx[i], sy[i]);
        ctx.lineTo(baseRight[0], baseRight[1] + 1.5);
        ctx.lineTo(baseLeft[0], baseLeft[1] + 1.5);
        ctx.closePath();
        ctx.fillStyle = COLORS.stage;
        ctx.fill();

        const depth = j / (ROWS - 1);
        const rowAlpha = fade * (0.5 + 0.5 * depth);
        ctx.lineWidth = 0.8 + 0.7 * depth;
        // One stroke per run of segments in the same 1 °C band
        let band = -999;
        ctx.beginPath();
        ctx.moveTo(sx[0], sy[0]);
        for (let i = 1; i < COLUMNS; i++) {
          const b = Math.round((tv[i - 1] + tv[i]) / 2);
          if (b !== band) {
            if (band !== -999) {
              ctx.stroke();
              ctx.beginPath();
              ctx.moveTo(sx[i - 1], sy[i - 1]);
            }
            band = b;
            const [color, alpha] = rampAt(b);
            ctx.strokeStyle = rgba(color, alpha * rowAlpha);
          }
          ctx.lineTo(sx[i], sy[i]);
        }
        ctx.stroke();
      }
      ctx.lineWidth = 1;

      // Sector names along the front edge
      ctx.font = `600 10px ${SANS}`;
      letterSpacing(ctx, "1.4px");
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      ctx.fillStyle = rgba(COLORS.hair, 0.75 * fade);
      for (const sector of SECTORS) {
        const p = P((sector.x0 + sector.x1) / 2, FLOOR_D + 1.6);
        ctx.fillText(sector.name.toUpperCase(), p[0], p[1]);
      }
      letterSpacing(ctx, "0px");

      // Machine IDs on their peaks (hidden when the drawing is too small to keep them apart)
      const labelAlpha = W < 560 ? 0 : reduced ? 1 : clamp01((intro - 0.9) / 0.4);
      let calloutPeak: [number, number] | null = null;
      ctx.font = `400 9px ${MONO}`;
      ctx.lineJoin = "round";
      for (const m of machines) {
        const temp = temperatureAt(machines, m.cx, m.cy, t, rise);
        const p = P(m.cx, m.cy, (temp - FLOOR_TEMP) * HEIGHT_SCALE);
        if (callout.machine === m) {
          calloutPeak = [p[0], p[1]];
          if (callout.alpha > 0.01) continue;
        }
        const alpha = labelAlpha * 0.75;
        if (alpha <= 0) continue;
        ctx.strokeStyle = rgba(COLORS.ink2, 0.35 * alpha);
        ctx.beginPath();
        ctx.moveTo(p[0], p[1] - 3);
        ctx.lineTo(p[0], p[1] - 11);
        ctx.stroke();
        ctx.lineWidth = 3;
        ctx.strokeStyle = COLORS.stage;
        ctx.strokeText(m.id, p[0], p[1] - 15);
        ctx.lineWidth = 1;
        ctx.fillStyle = rgba(COLORS.ink2, alpha);
        ctx.fillText(m.id, p[0], p[1] - 15);
      }

      if (calloutPeak) {
        drawCallout(ctx, W, H, sim, callout, {
          x: calloutPeak[0],
          y: calloutPeak[1] - 4,
          rise: -30,
          run: (calloutPeak[0] > W * 0.62 ? -1 : 1) * 26,
        });
      }
    },
  };
}
