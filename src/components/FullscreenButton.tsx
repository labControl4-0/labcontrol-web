import { Maximize, Minimize } from "lucide-react";
import { useFullscreen } from "@/hooks/use-fullscreen";
import { cn } from "@/lib/utils";

interface FullscreenButtonProps {
  className?: string;
}

// Discreet icon button that puts the page in full screen and back (handy for presentations).
// Renders nothing where the browser does not support full screen.
const FullscreenButton = ({ className }: FullscreenButtonProps) => {
  const { supported, active, toggle } = useFullscreen();
  if (!supported) return null;

  const label = active ? "Exit full screen" : "Enter full screen";

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={label}
      aria-pressed={active}
      title={label}
      className={cn(
        "grid h-8 w-8 place-items-center rounded-md text-gray-500 transition-colors",
        "hover:bg-white/5 hover:text-gray-200 focus-visible:text-gray-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400",
        className,
      )}
    >
      {active ? <Minimize className="h-4 w-4" aria-hidden="true" /> : <Maximize className="h-4 w-4" aria-hidden="true" />}
    </button>
  );
};

export default FullscreenButton;
