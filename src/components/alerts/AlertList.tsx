import { useState } from "react";
import { Link } from "react-router-dom";
import { AlertOctagon, AlertTriangle, CheckCircle2, Info, Loader2, Wrench } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { MachineEvent } from "@/interfaces/MachineEvent";
import {
  alertOrigin,
  alertSeverity,
  alertTitle,
  formatDateTime,
  formatRelative,
  isOpen,
  ORIGIN_LABEL,
  parseReading,
  SEVERITY_LABEL,
  type AlertSeverity,
} from "@/lib/alerts";
import { cn } from "@/lib/utils";

const SEVERITY_STYLE: Record<AlertSeverity, { icon: typeof AlertTriangle; badge: string; bar: string }> = {
  critical: { icon: AlertOctagon, badge: "border-red-400/40 bg-red-500/10 text-red-300", bar: "bg-red-500" },
  warning: { icon: AlertTriangle, badge: "border-amber-400/40 bg-amber-400/10 text-amber-300", bar: "bg-amber-400" },
  maintenance: { icon: Wrench, badge: "border-sky-400/40 bg-sky-400/10 text-sky-300", bar: "bg-sky-400" },
  info: { icon: Info, badge: "border-white/15 bg-white/5 text-gray-300", bar: "bg-gray-500" },
};

export const SeverityBadge = ({ severity }: { severity: AlertSeverity }) => {
  const { icon: Icon, badge } = SEVERITY_STYLE[severity];
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium", badge)}>
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {SEVERITY_LABEL[severity]}
    </span>
  );
};

export interface AlertListItem {
  event: MachineEvent;
  machineName: string;
  // Link to the machine page; omitted on the machine page itself
  machineHref?: string;
}

interface AlertListProps {
  items: AlertListItem[];
  resolvingId: string | null;
  onResolve: (event: MachineEvent) => void;
}

// One row per event: severity, what happened, where, origin, when and its state.
// The short id is the same the mobile app receives, so both can be matched.
const AlertList = ({ items, resolvingId, onResolve }: AlertListProps) => {
  const [confirm, setConfirm] = useState<AlertListItem | null>(null);
  const now = Date.now();

  return (
    <>
      <ul className="flex flex-col gap-2" aria-label="Alerts">
        {items.map((item) => {
          const { event, machineName, machineHref } = item;
          const severity = alertSeverity(event.eventType);
          const reading = parseReading(event.message);
          const open = isOpen(event);
          return (
            <li
              key={event.id}
              data-event-id={event.id}
              className={cn(
                "relative grid gap-3 overflow-hidden rounded-xl border border-white/10 bg-white/[0.03] py-3 pl-5 pr-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-center",
                !open && "opacity-70",
              )}
            >
              <span
                aria-hidden="true"
                className={cn("absolute inset-y-0 left-0 w-1", open ? SEVERITY_STYLE[severity].bar : "bg-white/10")}
              />
              <div className="flex min-w-0 flex-col gap-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <SeverityBadge severity={severity} />
                  <span className="font-semibold text-white">{alertTitle(event.eventType)}</span>
                  <span className="text-gray-500" aria-hidden="true">·</span>
                  {machineHref ? (
                    <Link
                      to={machineHref}
                      className="font-medium text-blue-300 underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 rounded"
                    >
                      {machineName}
                    </Link>
                  ) : (
                    <span className="font-medium text-gray-200">{machineName}</span>
                  )}
                  {reading && (
                    <span className="rounded-md bg-white/[0.06] px-2 py-0.5 text-xs tabular-nums text-gray-200">
                      {reading.value} <span className="text-gray-400">· limit {reading.limit}</span>
                    </span>
                  )}
                </div>
                <p className="text-sm text-gray-300 break-words">{event.message || "No message"}</p>
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-400">
                  <span>{ORIGIN_LABEL[alertOrigin(event.eventType)]}</span>
                  <time dateTime={event.createdAt} title={formatDateTime(event.createdAt)}>
                    {formatRelative(event.createdAt, now)} · {formatDateTime(event.createdAt)}
                  </time>
                  <span className="font-mono text-gray-500" title={event.id}>
                    ID {event.id.slice(0, 8)}
                  </span>
                </p>
              </div>
              <div className="flex items-center gap-2 md:justify-end">
                {open ? (
                  <button
                    type="button"
                    onClick={() => setConfirm(item)}
                    disabled={resolvingId === event.id}
                    aria-label={`Resolve ${alertTitle(event.eventType)} on ${machineName}`}
                    className="inline-flex h-9 items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3 text-sm font-medium text-gray-100 transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 disabled:cursor-wait disabled:opacity-60"
                  >
                    {resolvingId === event.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    )}
                    Resolve
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-sm text-green-300">
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    Resolved {formatRelative(event.resolvedAt!, now)}
                  </span>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      <AlertDialog open={confirm !== null} onOpenChange={(open) => !open && setConfirm(null)}>
        {confirm && (
          // The monitoring pages are always dark, whatever the app theme
          <AlertDialogContent translate="no" className="border-white/10 bg-[#111827] text-white">
            <AlertDialogHeader>
              <AlertDialogTitle>Resolve this alert?</AlertDialogTitle>
              <AlertDialogDescription className="text-gray-300">
                {alertTitle(confirm.event.eventType)} on {confirm.machineName}
                {parseReading(confirm.event.message) ? ` (${parseReading(confirm.event.message)!.value})` : ""}, raised{" "}
                {formatDateTime(confirm.event.createdAt)}. It will show as resolved for everyone, on the web and in the
                mobile app.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel className="border-white/15 bg-white/5 text-gray-100 hover:bg-white/10 hover:text-white">
                Cancel
              </AlertDialogCancel>
              <AlertDialogAction
                className="bg-blue-600 text-white hover:bg-blue-500"
                onClick={() => {
                  onResolve(confirm.event);
                  setConfirm(null);
                }}
              >
                Resolve alert
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        )}
      </AlertDialog>
    </>
  );
};

export default AlertList;
