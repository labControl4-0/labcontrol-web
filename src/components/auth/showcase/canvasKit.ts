import type { MachineStatus } from "../MachineStatusDot";
import { COLORS, rgba, type RGB } from "./palette";
import type { PlantSimulation } from "./plantModel";

export { COLORS, lerp, mixRGB, rgba, type RGB } from "./palette";
export type Point = [number, number];

export const STATUS_RGB: Record<MachineStatus, RGB> = {
  running: COLORS.run,
  warning: COLORS.warn,
  stopped: COLORS.stop,
};

export const MONO = '"Space Mono", ui-monospace, Menlo, Consolas, monospace';
export const SANS = 'Inter, -apple-system, "Segoe UI", sans-serif';

export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
// Exponential ease-out: quick arrival, long settle
export const easeOut = (t: number) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));

export function statusRGB(mix: Record<MachineStatus, number>): RGB {
  const sum = mix.running + mix.warning + mix.stopped || 1;
  return [0, 1, 2].map(
    (k) => (COLORS.run[k] * mix.running + COLORS.warn[k] * mix.warning + COLORS.stop[k] * mix.stopped) / sum,
  ) as RGB;
}

export function poly(ctx: CanvasRenderingContext2D, pts: ArrayLike<number>[]) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
}

export function seg(ctx: CanvasRenderingContext2D, a: ArrayLike<number>, b: ArrayLike<number>) {
  ctx.moveTo(a[0], a[1]);
  ctx.lineTo(b[0], b[1]);
}

// Strokes the first `progress` share of a polyline (line-drawing entrances)
export function strokeProgress(ctx: CanvasRenderingContext2D, pts: Point[], progress: number) {
  if (progress <= 0) return;
  let length = 0;
  for (let i = 1; i < pts.length; i++) length += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  ctx.setLineDash(progress >= 1 ? [] : [length * progress, length + 2]);
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.stroke();
  ctx.setLineDash([]);
}

export function letterSpacing(ctx: CanvasRenderingContext2D, value: string) {
  if ("letterSpacing" in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = value;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
  else ctx.rect(x, y, w, h);
}

// Leader-line readout for the machine that needs attention. One per showcase, shared by every view.
export class CalloutState {
  machine: PlantSimulation["focus"] = null;
  alpha = 0;
  start = 0;

  step(sim: PlantSimulation, dt: number) {
    if (this.machine !== sim.focus) {
      this.alpha = Math.max(0, this.alpha - dt * 5);
      if (this.alpha === 0) {
        this.machine = sim.focus;
        this.start = Math.max(this.start, sim.clock);
      }
    } else if (this.machine) {
      this.alpha = Math.min(1, this.alpha + dt * 4);
    }
  }

  // After a view change the leader draws in again, once the new view has arrived
  replay(sim: PlantSimulation, delay: number) {
    if (this.machine) this.start = sim.clock + delay;
  }
}

export interface CalloutAnchor {
  x: number;
  y: number;
  // First leg (vertical, signed) and second leg (horizontal, signed), in pixels
  rise: number;
  run: number;
}

export function drawCallout(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  sim: PlantSimulation,
  callout: CalloutState,
  { x: ax, y: ay, rise, run }: CalloutAnchor,
) {
  const m = callout.machine;
  if (!m || callout.alpha <= 0.01) return;
  const grow = easeOut(clamp01((sim.clock - callout.start) / 0.55));
  if (grow <= 0) return;
  const sc = STATUS_RGB[m.status];
  const drawn = (Math.abs(rise) + Math.abs(run)) * grow;

  ctx.save();
  ctx.globalAlpha *= callout.alpha;
  ctx.strokeStyle = rgba(sc, 0.85);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.lineTo(ax, ay + Math.sign(rise) * Math.min(drawn, Math.abs(rise)));
  if (drawn > Math.abs(rise)) ctx.lineTo(ax + Math.sign(run) * (drawn - Math.abs(rise)), ay + rise);
  ctx.stroke();
  ctx.fillStyle = rgba(sc, 1);
  ctx.beginPath();
  ctx.arc(ax, ay, 2.5, 0, Math.PI * 2);
  ctx.fill();

  const boxAlpha = clamp01((grow - 0.55) / 0.45);
  if (boxAlpha > 0) {
    const reading = sim.readout(m);
    const hot = m.status !== "running" ? m.metric : null;
    const parts = [
      { text: `${reading.temp.toFixed(1)} °C`, hot: hot === "temp" },
      { text: "  ·  ", hot: false },
      { text: `${reading.vib.toFixed(1)} mm/s`, hot: hot === "vib" },
      { text: "  ·  ", hot: false },
      { text: `${reading.power.toFixed(1)} kW`, hot: false },
    ];
    const state = m.status.toUpperCase();
    ctx.font = `700 11px ${MONO}`;
    const idWidth = ctx.measureText(`${m.id}  `).width;
    const headWidth = idWidth + ctx.measureText(state).width;
    ctx.font = `400 11px ${MONO}`;
    const valuesWidth = parts.reduce((sum, part) => sum + ctx.measureText(part.text).width, 0);
    const bw = Math.ceil(Math.max(headWidth, valuesWidth) + 24);
    const bh = 48;
    const ex = ax + run;
    const ey = ay + rise;
    const bx = Math.max(4, Math.min(width - bw - 4, run >= 0 ? ex : ex - bw));
    const by = Math.max(4, Math.min(height - bh - 4, ey - bh / 2));

    ctx.globalAlpha *= boxAlpha;
    roundRect(ctx, bx + 0.5, by + 0.5, bw, bh, 6);
    ctx.fillStyle = rgba(COLORS.stageRGB, 0.94);
    ctx.fill();
    ctx.strokeStyle = rgba(sc, 0.5);
    ctx.stroke();
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.font = `700 11px ${MONO}`;
    ctx.fillStyle = rgba(COLORS.ink, 1);
    ctx.fillText(m.id, bx + 12, by + 20);
    ctx.fillStyle = rgba(sc, 1);
    ctx.fillText(state, bx + 12 + idWidth, by + 20);
    ctx.font = `400 11px ${MONO}`;
    let x = bx + 12;
    for (const part of parts) {
      ctx.fillStyle = part.hot ? rgba(sc, 1) : rgba(COLORS.ink2, part.text.trim() === "·" ? 0.5 : 0.95);
      ctx.fillText(part.text, x, by + 37);
      x += ctx.measureText(part.text).width;
    }
  }
  ctx.restore();
}
