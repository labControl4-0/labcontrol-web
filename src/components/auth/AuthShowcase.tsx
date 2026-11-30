import { lazy, Suspense, useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { usePageVisible } from "@/hooks/use-page-visible";
import { usePrefersReducedMotion } from "@/hooks/use-reduced-motion";
import { useViewRotation } from "@/hooks/use-view-rotation";
import BrandMark from "./BrandMark";
import StatusLegend from "./StatusLegend";
import PlantViewControls from "./showcase/PlantViewControls";
import ThermalLegend from "./showcase/ThermalLegend";
import { PlantSimulation, SECTORS } from "./showcase/plantModel";
import { PLANT_VIEWS, PLANT_VIEW_IDS, ROTATION_MS } from "./showcase/plantViews";

// The drawing code (three canvas views) loads on demand, outside the main bundle
const PlantCanvas = lazy(() => import("./showcase/PlantCanvas"));

interface AuthShowcaseProps {
  className?: string;
}

// Left panel of the sign-in and sign-up screens: one simulated plant shown as a floor plan,
// a digital twin and a thermal map, rotating every few seconds.
const AuthShowcase = ({ className }: AuthShowcaseProps) => {
  const reducedMotion = usePrefersReducedMotion();
  const visible = usePageVisible();
  const [simulation] = useState(() => new PlantSimulation());
  const [counts, setCounts] = useState(() => simulation.counts());
  useEffect(() => simulation.subscribe(setCounts), [simulation]);

  // No automatic rotation with reduced motion; the viewer can still pick a view or press play
  const rotation = useViewRotation(PLANT_VIEW_IDS, {
    intervalMs: ROTATION_MS,
    enabled: visible,
    startPaused: reducedMotion,
  });
  const view = PLANT_VIEWS.find((item) => item.id === rotation.current) ?? PLANT_VIEWS[0];
  const label =
    `${view.description} of a demo plant with ${simulation.machines.length} machines in ${SECTORS.length} sectors: ` +
    `${counts.running} running, ${counts.warning} in warning, ${counts.stopped} stopped. Simulated readings.`;

  return (
    <section
      aria-label="About LabControl"
      className={cn(
        "relative isolate min-h-0 min-w-0 flex-col gap-5 border-r border-white/5 bg-[#0B1220] px-12 py-10 xl:px-14 xl:py-12",
        // Short windows (e.g. 125%+ display scaling): tighter spacing leaves room for the drawing
        "[@media(max-height:640px)]:gap-3.5 [@media(max-height:640px)]:py-6",
        className,
      )}
    >
      {/* Soft light over the drawing, shared by every view */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[1] bg-[radial-gradient(ellipse_58%_50%_at_50%_46%,rgba(37,99,235,0.10),transparent_72%)]"
      />

      <header className="relative z-[2] flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <BrandMark />
        <PlantViewControls
          views={PLANT_VIEWS}
          current={rotation.current}
          rotating={rotation.rotating}
          paused={rotation.paused}
          intervalMs={ROTATION_MS}
          onSelect={rotation.select}
          onTogglePaused={rotation.togglePaused}
        />
      </header>

      {/* Fills the column; shrinks with the window height and disappears when there is no room left */}
      <div role="img" aria-label={label} className="relative min-h-[120px] w-full flex-1 [@media(max-height:420px)]:hidden">
        <Suspense fallback={null}>
          <PlantCanvas view={rotation.current} simulation={simulation} reducedMotion={reducedMotion} running={visible} />
        </Suspense>
      </div>

      <footer
        className="auth-fade-up relative z-[2] flex shrink-0 flex-wrap items-end justify-between gap-x-8 gap-y-4"
        style={{ animationDelay: "0.6s" }}
      >
        <div className="flex max-w-[520px] flex-col gap-2">
          <h2 className="text-[34px] font-bold leading-tight tracking-tight text-white [@media(max-height:640px)]:text-[26px]">
            Your plant, in real time.
          </h2>
          <p className="text-base leading-relaxed text-gray-400 [@media(max-height:640px)]:text-[15px]">
            Track machines, alerts and energy usage in one place.
          </p>
        </div>
        <div className="flex flex-col items-start gap-2 xl:items-end">
          {view.id === "thermal-map" ? <ThermalLegend /> : <StatusLegend counts={counts} />}
          <p className="text-xs text-gray-400">Simulated readings for illustration</p>
        </div>
      </footer>
    </section>
  );
};

export default AuthShowcase;
