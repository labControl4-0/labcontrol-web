import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

// Placeholder with the outline of the content it stands for, while data loads
export const Skeleton = ({ className }: { className?: string }) => (
  <div aria-hidden="true" className={cn("animate-pulse rounded-lg bg-white/[0.06] motion-reduce:animate-none", className)} />
);

interface StateMessageProps {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
  tone?: "neutral" | "error";
  className?: string;
}

// Empty and error states: say what happened and what to do next
export const StateMessage = ({ icon, title, description, action, tone = "neutral", className }: StateMessageProps) => (
  <div
    role={tone === "error" ? "alert" : "status"}
    className={cn(
      "flex flex-col items-center justify-center gap-3 rounded-2xl border px-6 py-12 text-center",
      tone === "error" ? "border-red-400/30 bg-red-500/[0.06]" : "border-white/10 bg-white/[0.03]",
      className,
    )}
  >
    <div className={cn("text-gray-400", tone === "error" && "text-red-300")} aria-hidden="true">
      {icon}
    </div>
    <div className="flex max-w-md flex-col gap-1">
      <p className="text-base font-semibold text-white">{title}</p>
      <p className="text-sm leading-relaxed text-gray-400">{description}</p>
    </div>
    {action}
  </div>
);

export const stateActionClassName =
  "mt-1 inline-flex h-10 items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-4 text-sm font-medium text-gray-100 transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400";
