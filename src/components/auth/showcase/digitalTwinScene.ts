import { fitView, makeCamera, projector, toWorld, view, type Fit } from "./camera";
import {
  COLORS,
  MONO,
  SANS,
  clamp01,
  drawCallout,
  easeOut,
  letterSpacing,
  mixRGB,
  poly,
  rgba,
  seg,
  statusRGB,
  type RGB,
} from "./canvasKit";
import { BELT_Y, FLOOR_D, FLOOR_W, SECTORS, type SimMachine } from "./plantModel";
import type { Scene, SceneFrame } from "./scene";

const DEG = Math.PI / 180;
const PITCH = 50 * DEG;
const DIST = 84;
const YAW = -15 * DEG;
const ORBIT = 7 * DEG;
const ORBIT_PERIOD = 46;

// Digital twin: the plant extrudes from its footprint while the camera settles, then orbits slowly.
// Andon lights carry the status; running machines publish telemetry packets.
export function createDigitalTwinScene(): Scene {
  let fit: Fit | null = null;
  const beacons = new Map<SimMachine, [number, number]>();

  const getFit = (width: number, height: number) => {
    if (fit && fit.width === width && fit.height === height) return fit;
    const cams = [-1, -0.5, 0, 0.5, 1].map((k) => makeCamera(YAW + k * ORBIT, PITCH, DIST));
    const pts = [
      ...[
        [0, 0],
        [FLOOR_W, 0],
        [FLOOR_W, FLOOR_D],
        [0, FLOOR_D],
      ].map(([x, y]) => toWorld(x, y)),
      ...[
        [2, 3],
        [58, 3],
        [58, 25],
        [2, 25],
      ].map(([x, y]) => toWorld(x, y, 5.6)),
    ];
    fit = fitView(width, height, cams, pts, { l: 14, r: 14, t: 20, b: 12 });
    return fit;
  };

  return {
    reset() {
      fit = null;
      beacons.clear();
    },

    draw({ ctx, width: W, height: H, intro, time, reduced, sim, callout }: SceneFrame) {
      const pIntro = reduced ? 1 : easeOut(clamp01(intro / 1.2));
      const yaw = YAW + (reduced ? 0 : ORBIT * Math.sin((time / ORBIT_PERIOD) * Math.PI * 2));
      const cam = makeCamera(yaw, PITCH + (1 - pIntro) * 14 * DEG, DIST * (1 + 0.45 * (1 - pIntro)));
      const P = projector(cam, getFit(W, H));
      const floorAlpha = reduced ? 1 : clamp01(intro / 0.4);
      const pulse = reduced ? 1 : 0.62 + 0.38 * Math.sin(time * 4.2);
      const machines = sim.machines;
      ctx.lineWidth = 1;

      // Floor, structural grid and a low perimeter wall
      const corners = [
        [0, 0],
        [FLOOR_W, 0],
        [FLOOR_W, FLOOR_D],
        [0, FLOOR_D],
      ];
      poly(
        ctx,
        corners.map(([x, y]) => P(x, y)),
      );
      ctx.fillStyle = rgba(COLORS.hair, 0.035 * floorAlpha);
      ctx.fill();
      ctx.strokeStyle = rgba(COLORS.hair, 0.05 * floorAlpha);
      ctx.beginPath();
      for (let x = 2; x < FLOOR_W; x += 2) if (x % 6) seg(ctx, P(x, 0), P(x, FLOOR_D));
      for (let y = 2; y < FLOOR_D; y += 2) if (y % 7) seg(ctx, P(0, y), P(FLOOR_W, y));
      ctx.stroke();
      ctx.strokeStyle = rgba(COLORS.hair, 0.12 * floorAlpha);
      ctx.beginPath();
      for (let x = 6; x < FLOOR_W; x += 6) seg(ctx, P(x, 0), P(x, FLOOR_D));
      for (let y = 7; y < FLOOR_D; y += 7) seg(ctx, P(0, y), P(FLOOR_W, y));
      ctx.stroke();
      ctx.strokeStyle = rgba(COLORS.hair, 0.42 * floorAlpha);
      poly(
        ctx,
        corners.map(([x, y]) => P(x, y)),
      );
      ctx.stroke();
      ctx.strokeStyle = rgba(COLORS.hair, 0.16 * floorAlpha);
      poly(
        ctx,
        corners.map(([x, y]) => P(x, y, 0.9)),
      );
      ctx.stroke();
      ctx.beginPath();
      for (const [x, y] of corners) seg(ctx, P(x, y), P(x, y, 0.9));
      ctx.stroke();

      // Sector dividers, and sector names lying on the floor
      ctx.strokeStyle = rgba(COLORS.hair, 0.3 * floorAlpha);
      ctx.setLineDash([4, 5]);
      ctx.beginPath();
      for (const sector of SECTORS.slice(1)) seg(ctx, P(sector.x0, 0), P(sector.x0, FLOOR_D));
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = `600 10px ${SANS}`;
      letterSpacing(ctx, "1.4px");
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
      ctx.fillStyle = rgba(COLORS.hair, 0.8 * floorAlpha);
      for (const sector of SECTORS) {
        const o = P(sector.x0 + 1, FLOOR_D - 0.8);
        const a = P(sector.x0 + 2, FLOOR_D - 0.8);
        const b = P(sector.x0 + 1, FLOOR_D + 0.2);
        const k = 0.12; // 10px text = 1.2 m on the floor
        ctx.save();
        ctx.transform((a[0] - o[0]) * k, (a[1] - o[1]) * k, (b[0] - o[0]) * k, (b[1] - o[1]) * k, o[0], o[1]);
        ctx.fillText(sector.name.toUpperCase(), 0, 0);
        ctx.restore();
      }
      letterSpacing(ctx, "0px");

      // Conveyor on the floor
      const pBelt = reduced ? 1 : clamp01((intro - 0.4) / 0.4);
      poly(ctx, [P(1, BELT_Y - 0.6), P(FLOOR_W + 1.5, BELT_Y - 0.6), P(FLOOR_W + 1.5, BELT_Y + 0.6), P(1, BELT_Y + 0.6)]);
      ctx.fillStyle = rgba(COLORS.hair, 0.06 * pBelt);
      ctx.fill();
      ctx.strokeStyle = rgba(COLORS.hair, 0.22 * pBelt);
      ctx.stroke();
      ctx.strokeStyle = rgba(COLORS.accent, 0.6 * pBelt);
      ctx.setLineDash([6, 10]);
      ctx.lineDashOffset = reduced ? 0 : -time * 14;
      ctx.beginPath();
      seg(ctx, P(1.4, BELT_Y), P(FLOOR_W + 1.2, BELT_Y));
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.lineDashOffset = 0;
      ctx.strokeStyle = rgba(COLORS.hair, 0.14 * pBelt);
      ctx.beginPath();
      for (const m of machines) {
        seg(ctx, P(m.cx, m.top ? m.y + m.d : m.y), P(m.cx, m.top ? BELT_Y - 0.6 : BELT_Y + 0.6));
      }
      ctx.stroke();

      // Alarm light spilling on the floor around machines in warning or stopped
      for (const m of machines) {
        const alpha = m.mix.warning * 0.14 + m.mix.stopped * 0.26 * pulse;
        if (alpha < 0.01) continue;
        const sc = statusRGB(m.mix);
        const c = P(m.cx, m.cy);
        const ex = P(m.cx + 7, m.cy);
        const ez = P(m.cx, m.cy + 7);
        const rx = Math.hypot(ex[0] - c[0], ex[1] - c[1]);
        const ry = Math.hypot(ez[0] - c[0], ez[1] - c[1]);
        ctx.save();
        ctx.translate(c[0], c[1]);
        ctx.scale(1, Math.max(0.25, ry / rx));
        const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
        glow.addColorStop(0, rgba(sc, alpha));
        glow.addColorStop(1, rgba(sc, 0));
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, 0, rx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Machines, far to near
      const order = machines
        .map((m) => [view(cam, m.cx - FLOOR_W / 2, m.h / 2, FLOOR_D / 2 - m.cy)[2], m] as const)
        .sort((a, b) => b[0] - a[0]);
      const eye = cam.C;
      for (const [, m] of order) {
        const appear = reduced ? 1 : clamp01((intro - 0.25 - m.index * 0.04) / 0.2);
        if (appear <= 0) continue;
        const rise = reduced ? 1 : easeOut(clamp01((intro - 0.3 - m.index * 0.04) / 0.7));
        const h = Math.max(0.03, m.h * rise);
        const x0 = m.x;
        const x1 = m.x + m.w;
        const yFar = m.y;
        const yNear = m.y + m.d;
        const B = [P(x0, yNear), P(x1, yNear), P(x1, yFar), P(x0, yFar)];
        const T = [P(x0, yNear, h), P(x1, yNear, h), P(x1, yFar, h), P(x0, yFar, h)];
        // Axis-aligned box: a side is visible when the camera is on its outer side
        const faces: [number[][], RGB][] = [];
        if (eye[2] < FLOOR_D / 2 - yNear) faces.push([[B[0], B[1], T[1], T[0]], COLORS.machineSide]);
        if (eye[2] > FLOOR_D / 2 - yFar) faces.push([[B[2], B[3], T[3], T[2]], COLORS.machineSideDark]);
        if (eye[0] < x0 - FLOOR_W / 2) faces.push([[B[3], B[0], T[0], T[3]], COLORS.machineSideDark]);
        if (eye[0] > x1 - FLOOR_W / 2) faces.push([[B[1], B[2], T[2], T[1]], COLORS.machineSide]);

        ctx.save();
        ctx.globalAlpha *= appear;
        for (const [pts, color] of faces) {
          poly(ctx, pts);
          ctx.fillStyle = rgba(color, 1);
          ctx.fill();
          ctx.strokeStyle = rgba(COLORS.hair, 0.22);
          ctx.stroke();
        }
        const run = m.mix.running;
        const sc = statusRGB(m.mix);
        poly(ctx, T);
        ctx.fillStyle = rgba(mixRGB(COLORS.machineTop, sc, (1 - run) * 0.22), 1);
        ctx.fill();
        ctx.strokeStyle = rgba(mixRGB(COLORS.hair, sc, 1 - run), 0.5 + 0.45 * (1 - run));
        ctx.stroke();

        // ID printed on the machine top, only when the top is wide enough to hold it
        if (Math.hypot(T[1][0] - T[0][0], T[1][1] - T[0][1]) >= 44) {
          const label = P(m.cx, yFar + m.d * 0.74, h);
          ctx.font = `400 9.5px ${MONO}`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillStyle = rgba(COLORS.ink2, 0.78 * rise);
          ctx.fillText(m.id, label[0], label[1]);
        }

        // Andon light tower
        const beaconAlpha = clamp01((rise - 0.75) / 0.25);
        if (beaconAlpha > 0) {
          const p0 = P(m.cx, m.cy, h);
          const p1 = P(m.cx, m.cy, h + 1.7);
          ctx.strokeStyle = rgba(COLORS.hair, 0.45 * beaconAlpha);
          ctx.beginPath();
          seg(ctx, p0, p1);
          ctx.stroke();
          const lit = run * 0.8 + m.mix.warning + m.mix.stopped * pulse;
          ctx.shadowColor = rgba(sc, 0.9);
          ctx.shadowBlur = 5 + 11 * (1 - run);
          ctx.fillStyle = rgba(sc, beaconAlpha * Math.max(0.45, Math.min(1, lit)));
          ctx.beginPath();
          ctx.arc(p1[0], p1[1], 3.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.shadowBlur = 0;
          beacons.set(m, [p1[0], p1[1]]);
        } else {
          beacons.delete(m);
        }
        ctx.restore();
      }

      // Telemetry packets rising from running machines
      if (!reduced && intro > 1.6) {
        for (const m of machines) {
          if (m.mix.stopped > 0.5) continue;
          const phase = (time + m.index * 0.61) % 2.6;
          if (phase > 1.5) continue;
          const life = phase / 1.5;
          const p = P(m.cx, m.cy, m.h + 2 + life * 2.6);
          ctx.fillStyle = rgba(COLORS.accent, (1 - life) * 0.8 * (1 - m.mix.stopped));
          ctx.beginPath();
          ctx.arc(p[0], p[1], 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      const m = callout.machine;
      const beacon = m && beacons.get(m);
      if (beacon) {
        drawCallout(ctx, W, H, sim, callout, {
          x: beacon[0],
          y: beacon[1] - 5,
          rise: -30,
          run: (beacon[0] > W * 0.62 ? -1 : 1) * 26,
        });
      }
    },
  };
}
