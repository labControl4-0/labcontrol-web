import type { CalloutState } from "./canvasKit";
import type { PlantSimulation } from "./plantModel";

export interface SceneFrame {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  // Seconds since this view appeared (drives its entrance), and seconds the view has been running
  intro: number;
  time: number;
  // prefers-reduced-motion: draw the settled state, no ambient movement
  reduced: boolean;
  sim: PlantSimulation;
  callout: CalloutState;
}

export interface Scene {
  draw(frame: SceneFrame): void;
  // Called when the view comes back into rotation or the canvas is resized
  reset(): void;
}
