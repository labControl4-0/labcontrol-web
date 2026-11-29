import { Factory } from "lucide-react";
import { cn } from "@/lib/utils";

interface BrandMarkProps {
  className?: string;
  // The sign-in screens are always dark; app bars follow the theme
  textClassName?: string;
}

// SVG icon instead of the icon-font ligature: browser translation rewrote the
// ligature text ("precision_manufacturing") and broke the layout.
const BrandMark = ({ className, textClassName = "text-white" }: BrandMarkProps) => {
  return (
    <div className={cn("flex items-center gap-2.5", className)} translate="no">
      <Factory className="h-6 w-6 text-blue-400" strokeWidth={1.8} aria-hidden="true" />
      <span className={cn("text-[17px] font-bold tracking-tight", textClassName)}>LabControl 4.0</span>
    </div>
  );
};

export default BrandMark;
