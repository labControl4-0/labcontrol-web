import { useEffect, useRef } from "react";
import type { PlantSimulation } from "./plantModel";
import type { PlantViewId } from "./plantViews";
import { ShowcaseRenderer } from "./ShowcaseRenderer";

interface PlantCanvasProps {
  view: PlantViewId;
  simulation: PlantSimulation;
  reducedMotion: boolean;
  // False while the tab is hidden: the loop and the story stop
  running: boolean;
}

// Canvas that fills its positioned parent and draws the selected plant view. Sized in real
// pixels, so it never stretches. Loaded on demand (default export for React.lazy).
const PlantCanvas = ({ view, simulation, reducedMotion, running }: PlantCanvasProps) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<ShowcaseRenderer | null>(null);
  const viewRef = useRef(view);
  viewRef.current = view;

  useEffect(() => {
    const container = containerRef.current;
    const ctx = canvasRef.current?.getContext("2d");
    if (!container || !ctx) return;

    const renderer = new ShowcaseRenderer(ctx, simulation, viewRef.current);
    rendererRef.current = renderer;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      renderer.resize(width, height, Math.min(2, window.devicePixelRatio || 1));
    });
    observer.observe(container);

    return () => {
      observer.disconnect();
      renderer.stop();
      rendererRef.current = null;
    };
  }, [simulation]);

  useEffect(() => {
    rendererRef.current?.setView(view);
  }, [view]);

  useEffect(() => {
    if (rendererRef.current) rendererRef.current.reducedMotion = reducedMotion;
  }, [reducedMotion, simulation]);

  useEffect(() => {
    const renderer = rendererRef.current;
    if (!renderer) return;
    if (running) renderer.start();
    else renderer.stop();
  }, [running, simulation]);

  return (
    <div ref={containerRef} className="absolute inset-0">
      <canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 h-full w-full" />
    </div>
  );
};

export default PlantCanvas;
