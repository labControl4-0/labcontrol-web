import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

const selectClassName =
  "h-10 min-w-0 rounded-lg border border-white/10 bg-[#111827] px-3 text-sm text-white [color-scheme:dark] focus-visible:border-blue-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 disabled:opacity-60";

const labelClassName = "text-xs font-medium text-gray-400";

// Labelled native select used by the monitoring filters
export const FilterSelect = ({
  id,
  label,
  value,
  onChange,
  disabled,
  className,
  children,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  className?: string;
  children: ReactNode;
}) => (
  <div className={cn("flex flex-col gap-1.5", className)}>
    <label htmlFor={id} className={labelClassName}>
      {label}
    </label>
    <select id={id} className={selectClassName} value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled}>
      {children}
    </select>
  </div>
);

// Segmented control: one choice of a few, all visible
export const Segmented = <T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: ReactNode }[];
  value: T;
  onChange: (value: T) => void;
}) => (
  <div className="flex flex-col gap-1.5">
    <span className={labelClassName} id={`${label}-label`}>
      {label}
    </span>
    <div role="group" aria-labelledby={`${label}-label`} className="flex h-10 rounded-lg border border-white/10 bg-[#111827] p-1">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={cn(
            "min-w-[3.25rem] rounded-md px-3 text-sm font-medium text-gray-400 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500",
            option.value === value && "bg-blue-600 text-white hover:text-white",
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  </div>
);
