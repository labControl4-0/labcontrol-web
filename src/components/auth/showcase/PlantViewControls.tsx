import { Pause, Play } from "lucide-react";
import { cn } from "@/lib/utils";
import type { PlantViewId } from "./plantViews";

interface PlantViewControlsProps {
  views: readonly { id: PlantViewId; label: string }[];
  current: PlantViewId;
  // Rotation is running right now (shows the progress line under the current view)
  rotating: boolean;
  paused: boolean;
  intervalMs: number;
  onSelect: (id: PlantViewId) => void;
  onTogglePaused: () => void;
  className?: string;
}

// Picks a view (which holds it) and pauses or resumes the rotation
const PlantViewControls = ({
  views,
  current,
  rotating,
  paused,
  intervalMs,
  onSelect,
  onTogglePaused,
  className,
}: PlantViewControlsProps) => {
  return (
    <div
      role="group"
      aria-label="Plant view"
      className={cn("flex items-center gap-0.5 rounded-[9px] border border-blue-300/15 bg-white/[0.02] p-[3px]", className)}
    >
      {views.map((view) => {
        const active = view.id === current;
        return (
          <button
            key={view.id}
            type="button"
            aria-pressed={active}
            onClick={() => onSelect(view.id)}
            className={cn(
              "relative rounded-md px-2.5 py-1.5 text-[12.5px] font-medium leading-tight transition-colors",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400",
              active ? "bg-blue-400/15 text-white" : "text-gray-400 hover:text-white",
            )}
          >
            {view.label}
            {/* Time left before the next view; remounts (and restarts) whenever the rotation re-arms */}
            {active && rotating && (
              <span
                aria-hidden="true"
                className="auth-progress absolute inset-x-2.5 bottom-[3px] h-px rounded-full bg-blue-300/70"
                style={{ animationDuration: `${intervalMs}ms` }}
              />
            )}
          </button>
        );
      })}
      <button
        type="button"
        onClick={onTogglePaused}
        aria-label={paused ? "Play view rotation" : "Pause view rotation"}
        title={paused ? "Play view rotation" : "Pause view rotation"}
        className="grid h-7 w-7 place-items-center rounded-md text-gray-400 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
      >
        {paused ? (
          <Play className="h-3.5 w-3.5" aria-hidden="true" />
        ) : (
          <Pause className="h-3.5 w-3.5" aria-hidden="true" />
        )}
      </button>
    </div>
  );
};

export default PlantViewControls;
