// One vocabulary for machine status across the editor. The API stores free text
// ("active", "Active", "running", "Operando", "stopped"...), so every screen
// normalizes it here instead of comparing raw strings.

export type MachineStatus = "active" | "warning" | "error" | "unknown";

const ACTIVE = ["active", "running", "online", "ok", "operating", "ativa", "ativo", "operando", "rodando"];
const WARNING = ["warning", "alert", "maintenance", "idle", "alerta", "manutencao", "manutenção", "atencao", "atenção"];
const ERROR = ["error", "stopped", "offline", "down", "fault", "failure", "critical", "parada", "parado", "falha", "erro"];

export const normalizeMachineStatus = (raw: string | null | undefined): MachineStatus => {
  const value = (raw ?? "").trim().toLowerCase();
  if (ACTIVE.includes(value)) return "active";
  if (WARNING.includes(value)) return "warning";
  if (ERROR.includes(value)) return "error";
  return "unknown";
};

export const MACHINE_STATUS_LABEL: Record<MachineStatus, string> = {
  active: "Active",
  warning: "Warning",
  error: "Error",
  unknown: "Unknown",
};

// Tailwind background classes for the status dot in HTML
export const MACHINE_STATUS_BG: Record<MachineStatus, string> = {
  active: "bg-status-active",
  warning: "bg-status-warning",
  error: "bg-status-error",
  unknown: "bg-muted-foreground",
};

// SVG fill values for the status dot on the canvas
export const MACHINE_STATUS_FILL: Record<MachineStatus, string> = {
  active: "hsl(var(--status-active))",
  warning: "hsl(var(--status-warning))",
  error: "hsl(var(--status-error))",
  unknown: "hsl(var(--muted-foreground))",
};

// Status values the user can pick in the machine form; saved to the API as written here
export const EDITABLE_STATUSES: Exclude<MachineStatus, "unknown">[] = ["active", "warning", "error"];
