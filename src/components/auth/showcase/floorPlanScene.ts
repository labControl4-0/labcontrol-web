import {
  COLORS,
  MONO,
  SANS,
  clamp01,
  drawCallout,
  easeOut,
  letterSpacing,
  mixRGB,
  rgba,
  statusRGB,
  strokeProgress,
  type Point,
} from "./canvasKit";
import { BELT_Y, FLOOR_D, FLOOR_W, SECTORS } from "./plantModel";
import type { Scene, SceneFrame } from "./scene";

// Floor plan: a CAD drawing of the plant, plotted line by line, then read by a polling sweep.
// Alarms get an engineer's leader callout into the aisle.
export function createFloorPlanScene(): Scene {
  let sweepX = -Infinity;

  return {
    reset() {
      sweepX = -Infinity;
    },

    draw({ ctx, width: W, height: H, intro, time, reduced, sim, callout }: SceneFrame) {
      const narrow = W < 560;
      const mL = narrow ? 30 : 40;
      const mT = narrow ? 32 : 38;
      const mR = 18;
      const mB = 34;
      const s = Math.min((W - mL - mR) / FLOOR_W, (H - mT - mB) / FLOOR_D);
      if (s <= 0) return;
      const pw = FLOOR_W * s;
      const ph = FLOOR_D * s;
      const ox = Math.round(mL + (W - mL - mR - pw) / 2);
      const oy = Math.round(mT + (H - mT - mB - ph) / 2);
      const X = (x: number) => Math.round(ox + x * s) + 0.5;
      const Y = (y: number) => Math.round(oy + y * s) + 0.5;
      const at = (delay: number, length: number) => (reduced ? 1 : clamp01((intro - delay) / length));
      const machines = sim.machines;

      ctx.lineWidth = 1;

      // Structural column grid (crosses) and axis bubbles A-K / 1-5
      const pGrid = at(0.15, 0.6);
      ctx.strokeStyle = rgba(COLORS.hair, 0.2 * pGrid);
      ctx.beginPath();
      for (let gx = 0; gx <= FLOOR_W; gx += 6) {
        for (let gy = 0; gy <= FLOOR_D; gy += 7) {
          const x = X(gx);
          const y = Y(gy);
          ctx.moveTo(x - 3, y);
          ctx.lineTo(x + 3, y);
          ctx.moveTo(x, y - 3);
          ctx.lineTo(x, y + 3);
        }
      }
      ctx.stroke();
      ctx.font = `400 9px ${MONO}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const bubble = (cx: number, cy: number, label: string) => {
        ctx.strokeStyle = rgba(COLORS.hair, 0.32 * pGrid);
        ctx.beginPath();
        ctx.arc(cx, cy, 8, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = rgba(COLORS.ink2, 0.7 * pGrid);
        ctx.fillText(label, cx, cy + 0.5);
      };
      const stepX = 6 * s < 20 ? 12 : 6;
      for (let gx = 0, i = 0; gx <= FLOOR_W; gx += 6, i++) {
        if (gx % stepX) continue;
        const bx = X(gx);
        const by = oy - 21;
        bubble(bx, by, String.fromCharCode(65 + i));
        ctx.strokeStyle = rgba(COLORS.hair, 0.16 * pGrid);
        ctx.beginPath();
        ctx.moveTo(bx, by + 8);
        ctx.lineTo(bx, oy - 3);
        ctx.stroke();
      }
      for (let gy = 0, j = 0; gy <= FLOOR_D; gy += 7, j++) {
        const bx = ox - (narrow ? 17 : 23);
        const by = Y(gy);
        bubble(bx, by, String(j + 1));
        ctx.strokeStyle = rgba(COLORS.hair, 0.16 * pGrid);
        ctx.beginPath();
        ctx.moveTo(bx + 8, by);
        ctx.lineTo(ox - 3, by);
        ctx.stroke();
      }

      // Walls: double line, open at the dock on the east wall
      const pWall = reduced ? 1 : easeOut(clamp01(intro / 1.0));
      const wallPath = (inset: number): Point[] => [
        [X(FLOOR_W - inset), Y(11.5)],
        [X(FLOOR_W - inset), Y(inset)],
        [X(inset), Y(inset)],
        [X(inset), Y(FLOOR_D - inset)],
        [X(FLOOR_W - inset), Y(FLOOR_D - inset)],
        [X(FLOOR_W - inset), Y(16.5)],
      ];
      ctx.strokeStyle = rgba(COLORS.hair, 0.6);
      ctx.lineWidth = 1.5;
      strokeProgress(ctx, wallPath(0), pWall);
      ctx.lineWidth = 1;
      ctx.strokeStyle = rgba(COLORS.hair, 0.2);
      strokeProgress(ctx, wallPath(3 / s), pWall);

      // Sector dividers and names
      const pSector = at(0.4, 0.5);
      ctx.strokeStyle = rgba(COLORS.hair, 0.26 * pSector);
      ctx.setLineDash([4, 5]);
      ctx.beginPath();
      for (const sector of SECTORS.slice(1)) {
        ctx.moveTo(X(sector.x0), Y(0));
        ctx.lineTo(X(sector.x0), Y(FLOOR_D));
      }
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = `600 10px ${SANS}`;
      letterSpacing(ctx, "1.2px");
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
      ctx.fillStyle = rgba(COLORS.hair, 0.85 * pSector);
      for (const sector of SECTORS) {
        ctx.fillText(sector.name.toUpperCase(), X(sector.x0) + 9, Y(0) + Math.min(18, s * 2.1));
      }
      letterSpacing(ctx, "0px");

      // Conveyor: belt with rollers, material flow, and a spur from every machine
      const pBelt = at(0.6, 0.5);
      const b0 = Y(BELT_Y - 0.6);
      const b1 = Y(BELT_Y + 0.6);
      const bx0 = X(1);
      const bx1 = X(FLOOR_W) + 16;
      ctx.strokeStyle = rgba(COLORS.hair, 0.3 * pBelt);
      ctx.beginPath();
      ctx.moveTo(bx1, b0);
      ctx.lineTo(bx0, b0);
      ctx.lineTo(bx0, b1);
      ctx.lineTo(bx1, b1);
      ctx.stroke();
      ctx.strokeStyle = rgba(COLORS.hair, 0.1 * pBelt);
      ctx.beginPath();
      for (let x = 1.6; x < FLOOR_W; x += 1.2) {
        ctx.moveTo(X(x), b0);
        ctx.lineTo(X(x), b1);
      }
      ctx.stroke();
      const flow = reduced ? 0 : time;
      ctx.strokeStyle = rgba(COLORS.accent, 0.65 * pBelt);
      ctx.setLineDash([7, 11]);
      ctx.lineDashOffset = -flow * 16;
      ctx.beginPath();
      ctx.moveTo(bx0 + 4, Y(BELT_Y));
      ctx.lineTo(bx1 - 4, Y(BELT_Y));
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.lineDashOffset = 0;
      ctx.beginPath();
      ctx.moveTo(bx1 - 9, Y(BELT_Y) - 4);
      ctx.lineTo(bx1 - 4, Y(BELT_Y));
      ctx.lineTo(bx1 - 9, Y(BELT_Y) + 4);
      ctx.stroke();

      for (const m of machines) {
        const sx = X(m.cx);
        const from = m.top ? Y(m.y + m.d) : Y(m.y);
        const to = m.top ? b0 : b1;
        const stopped = m.mix.stopped > 0.5;
        ctx.strokeStyle = rgba(COLORS.hair, 0.14 * pBelt);
        ctx.beginPath();
        ctx.moveTo(sx, from);
        ctx.lineTo(sx, to);
        ctx.stroke();
        ctx.strokeStyle = stopped ? rgba(COLORS.stop, 0.45 * pBelt) : rgba(COLORS.accent, 0.5 * pBelt);
        ctx.setLineDash([3, 5]);
        ctx.lineDashOffset = stopped ? 0 : -flow * 10;
        ctx.beginPath();
        ctx.moveTo(sx, from);
        ctx.lineTo(sx, to);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.lineDashOffset = 0;
      }

      // Polling sweep: every machine is read as the line passes it
      if (!reduced && intro > 1.4) {
        const period = 3.2;
        const phase = ((intro - 1.4) % period) / period;
        const sx = ox - 40 + phase * (pw + 80);
        ctx.save();
        ctx.beginPath();
        ctx.rect(ox, oy, pw, ph);
        ctx.clip();
        const gradient = ctx.createLinearGradient(sx - 90, 0, sx, 0);
        gradient.addColorStop(0, rgba(COLORS.accent, 0));
        gradient.addColorStop(1, rgba(COLORS.accent, 0.08));
        ctx.fillStyle = gradient;
        ctx.fillRect(sx - 90, oy, 90, ph);
        ctx.strokeStyle = rgba(COLORS.accent, 0.5);
        ctx.beginPath();
        ctx.moveTo(Math.round(sx) + 0.5, oy);
        ctx.lineTo(Math.round(sx) + 0.5, oy + ph);
        ctx.stroke();
        ctx.restore();
        for (const m of machines) {
          const mx = ox + m.cx * s;
          if (sweepX < mx && sx >= mx) m.polled = 1;
        }
        sweepX = sx;
      }

      // Machines: footprint, inner bed outline, ID and a status pip
      for (const m of machines) {
        const p = at(0.55 + m.index * 0.05, 0.4);
        if (p <= 0) continue;
        const x0 = X(m.x);
        const y0 = Y(m.y);
        const w = Math.round(m.w * s);
        const h = Math.round(m.d * s);
        const run = m.mix.running;
        const sc = statusRGB(m.mix);
        ctx.fillStyle = rgba(mixRGB(COLORS.accent, sc, 1 - run), (0.05 + 0.05 * m.mix.warning + 0.03 * m.mix.stopped) * p);
        ctx.fillRect(x0, y0, w, h);
        if (m.mix.stopped > 0.02) {
          // Hatching: the drawing convention for equipment out of service
          ctx.save();
          ctx.beginPath();
          ctx.rect(x0, y0, w, h);
          ctx.clip();
          ctx.strokeStyle = rgba(COLORS.stop, 0.42 * m.mix.stopped * p);
          ctx.beginPath();
          for (let k = -h; k < w; k += 5) {
            ctx.moveTo(x0 + k, y0 + h);
            ctx.lineTo(x0 + k + h, y0);
          }
          ctx.stroke();
          ctx.restore();
        }
        const inset = Math.round(Math.min(w, h) * 0.22);
        ctx.strokeStyle = rgba(COLORS.hair, 0.14 * p);
        ctx.strokeRect(x0 + inset, y0 + inset, w - inset * 2, h - inset * 2);
        if (m.polled > 0) {
          ctx.strokeStyle = rgba(COLORS.accent, 0.38 * m.polled);
          ctx.lineWidth = 3;
          ctx.strokeRect(x0 - 1.5, y0 - 1.5, w + 3, h + 3);
        }
        ctx.lineWidth = 1 + 0.5 * (1 - run);
        ctx.strokeStyle = rgba(mixRGB(COLORS.hair, sc, 1 - run), 0.62 + 0.33 * (1 - run) + 0.25 * m.polled);
        strokeProgress(
          ctx,
          [
            [x0, y0],
            [x0 + w, y0],
            [x0 + w, y0 + h],
            [x0, y0 + h],
            [x0, y0],
          ],
          p,
        );
        ctx.lineWidth = 1;
        const labelAlpha = clamp01((p - 0.5) / 0.5);
        if (s >= 7) {
          ctx.font = `400 ${s >= 11 ? 10 : 9}px ${MONO}`;
          ctx.textAlign = "left";
          ctx.textBaseline = "alphabetic";
          ctx.fillStyle = rgba(COLORS.ink2, 0.85 * labelAlpha);
          ctx.fillText(m.id, x0 + 6, y0 + 14);
        }
        ctx.fillStyle = rgba(sc, labelAlpha);
        ctx.beginPath();
        ctx.arc(x0 + w - 7, y0 + h - 7, 3, 0, Math.PI * 2);
        ctx.fill();
      }

      // Scale bar and drawing label
      const pFoot = at(0.9, 0.5);
      const sy = oy + ph + 15;
      ctx.fillStyle = rgba(COLORS.hair, 0.5 * pFoot);
      ctx.fillRect(ox, sy, Math.round(5 * s), 4);
      ctx.strokeStyle = rgba(COLORS.hair, 0.5 * pFoot);
      ctx.strokeRect(ox + Math.round(5 * s) + 0.5, sy + 0.5, Math.round(5 * s), 3);
      ctx.font = `400 9px ${MONO}`;
      ctx.textBaseline = "alphabetic";
      ctx.fillStyle = rgba(COLORS.ink2, 0.6 * pFoot);
      ctx.textAlign = "left";
      ctx.fillText("0", ox, sy + 16);
      ctx.textAlign = "center";
      ctx.fillText("5", ox + 5 * s, sy + 16);
      ctx.textAlign = "left";
      ctx.fillText("10 m", ox + 10 * s - 4, sy + 16);
      if (!narrow) {
        ctx.textAlign = "right";
        ctx.fillText("PLANT 01  ·  GROUND FLOOR  ·  60 × 28 m", ox + pw, sy + 8);
      }

      // Callout from the machine into the aisle
      const m = callout.machine;
      if (m) {
        drawCallout(ctx, W, H, sim, callout, {
          x: X(m.cx),
          y: m.top ? Y(m.y + m.d) : Y(m.y),
          rise: (m.top ? 1 : -1) * Math.min(30, Math.max(16, s * 2.4)),
          run: (m.cx > 40 ? -1 : 1) * 26,
        });
      }
    },
  };
}
