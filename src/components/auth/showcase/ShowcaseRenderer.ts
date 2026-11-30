import { CalloutState } from "./canvasKit";
import { createDigitalTwinScene } from "./digitalTwinScene";
import { createFloorPlanScene } from "./floorPlanScene";
import type { PlantSimulation } from "./plantModel";
import { PLANT_VIEW_IDS, type PlantViewId } from "./plantViews";
import type { Scene } from "./scene";
import { createThermalMapScene } from "./thermalMapScene";

const SCENES: Record<PlantViewId, () => Scene> = {
  "floor-plan": createFloorPlanScene,
  "digital-twin": createDigitalTwinScene,
  "thermal-map": createThermalMapScene,
};

// Seconds the outgoing view takes to fade before the next one draws itself in
const FADE_OUT = 0.18;
// The leader callout waits for the new view to arrive before drawing again
const CALLOUT_REPLAY = 0.9;
// Longest frame step: after a stall the story jumps at most this far
const MAX_STEP = 0.05;

// Animation loop of the showcase canvas. Lives outside React: it runs every frame
// and only the view, the motion preference and the size come from props.
export class ShowcaseRenderer {
  reducedMotion = false;

  private readonly scenes: Record<PlantViewId, Scene>;
  private readonly callout = new CalloutState();
  private shown: PlantViewId;
  private target: PlantViewId;
  private intro = 0;
  private time = 0;
  private fade = 1;
  private width = 0;
  private height = 0;
  private dpr = 1;
  private frame = 0;
  private last = 0;

  constructor(
    private readonly ctx: CanvasRenderingContext2D,
    private readonly sim: PlantSimulation,
    view: PlantViewId,
  ) {
    this.scenes = Object.fromEntries(PLANT_VIEW_IDS.map((id) => [id, SCENES[id]()])) as Record<PlantViewId, Scene>;
    this.shown = view;
    this.target = view;
  }

  setView(view: PlantViewId) {
    this.target = view;
    // Without a running loop (hidden tab) there is nothing to fade: switch right away
    if (!this.frame) {
      this.swap();
      this.render();
    }
  }

  resize(width: number, height: number, dpr: number) {
    this.width = width;
    this.height = height;
    this.dpr = dpr;
    this.ctx.canvas.width = Math.round(width * dpr);
    this.ctx.canvas.height = Math.round(height * dpr);
    for (const scene of Object.values(this.scenes)) scene.reset();
    this.render();
  }

  start() {
    if (this.frame) return;
    this.last = 0;
    this.frame = requestAnimationFrame(this.tick);
  }

  stop() {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  private tick = (now: number) => {
    this.frame = requestAnimationFrame(this.tick);
    const dt = this.last ? Math.min(MAX_STEP, (now - this.last) / 1000) : 0;
    this.last = now;
    this.step(dt);
    this.render();
  };

  private step(dt: number) {
    this.sim.step(dt);
    this.callout.step(this.sim, dt);
    if (this.shown !== this.target) {
      if (this.reducedMotion || this.fade <= 0) this.swap();
      else this.fade = Math.max(0, this.fade - dt / FADE_OUT);
    }
    this.intro += dt;
    this.time += dt;
  }

  private swap() {
    if (this.shown === this.target) return;
    this.shown = this.target;
    this.scenes[this.shown].reset();
    this.intro = 0;
    this.fade = 1;
    this.callout.replay(this.sim, this.reducedMotion ? 0 : CALLOUT_REPLAY);
  }

  private render() {
    const { ctx, width, height } = this;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    if (width < 40 || height < 40) return;
    ctx.save();
    ctx.globalAlpha = this.fade;
    this.scenes[this.shown].draw({
      ctx,
      width,
      height,
      intro: this.intro,
      time: this.time,
      reduced: this.reducedMotion,
      sim: this.sim,
      callout: this.callout,
    });
    ctx.restore();
  }
}
