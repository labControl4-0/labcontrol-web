import { Clock, RotateCw } from "lucide-react";
import { useNow } from "@/hooks/use-now";
import { formatClock } from "@/lib/dashboardFormat";
import { isLate } from "@/lib/staleness";

interface StaleNoticeProps {
  // When the data on screen was last updated (React Query dataUpdatedAt), 0 before the first load
  updatedAt: number;
  // How often the screen refreshes
  intervalMs: number;
  // The last refresh failed while older data stays on screen
  failed: boolean;
  onRetry: () => void;
}

// Says when the numbers on screen stopped updating, instead of showing old data as if it were live
const StaleNotice = ({ updatedAt, intervalMs, failed, onRetry }: StaleNoticeProps) => {
  const now = useNow();
  if (updatedAt === 0 || (!failed && !isLate(updatedAt, intervalMs, now))) return null;

  return (
    <div
      role="status"
      className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-400/30 bg-amber-400/[0.06] px-4 py-3 text-sm text-amber-200"
    >
      <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>
        Showing data from {formatClock(new Date(updatedAt))}.{" "}
        {failed ? "The last update failed, so these numbers may be out of date." : "Updates are late, so these numbers may be out of date."}
      </span>
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex items-center gap-1 underline underline-offset-2 hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 rounded"
      >
        <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
        Try again
      </button>
    </div>
  );
};

export default StaleNotice;
