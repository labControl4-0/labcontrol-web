// Views of the demo plant on the sign-in screens. Metadata only: the drawing code is
// loaded on demand with the canvas (see ShowcaseRenderer), so it stays out of the main bundle.

// Time each view stays on screen while the rotation runs
export const ROTATION_MS = 4000;

export const PLANT_VIEWS = [
  { id: "floor-plan", label: "Floor plan", description: "Floor plan drawing" },
  { id: "digital-twin", label: "Digital twin", description: "3D model" },
  { id: "thermal-map", label: "Thermal map", description: "Floor temperature map" },
] as const;

export type PlantViewId = (typeof PLANT_VIEWS)[number]["id"];

export const PLANT_VIEW_IDS: readonly PlantViewId[] = PLANT_VIEWS.map((view) => view.id);
