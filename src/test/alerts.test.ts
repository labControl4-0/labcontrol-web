import { describe, expect, it } from "vitest";
import {
  alertMetric,
  alertOrigin,
  alertSeverity,
  alertTitle,
  compareAlerts,
  formatRelative,
  latestReadings,
  parseReading,
} from "@/lib/alerts";
import type { MachineEvent } from "@/interfaces/MachineEvent";

const event = (id: string, eventType: string, createdAt: string, resolvedAt: string | null = null): MachineEvent => ({
  id,
  machineId: "m1",
  eventType,
  message: "",
  createdAt,
  resolvedAt,
});

describe("alert classification", () => {
  it("follows the backend rules for MQTT telemetry alerts", () => {
    expect(alertSeverity("ALERTA_TEMPERATURA")).toBe("warning");
    expect(alertOrigin("ALERTA_TEMPERATURA")).toBe("telemetry");
    expect(alertMetric("ALERTA_VIBRACAO")).toBe("vibration");
    expect(alertMetric("ALERTA_CONSUMO")).toBe("energy");
    expect(alertTitle("ALERTA_RPM")).toBe("Rotation above limit");
  });

  it("classifies events created by the mobile app and by hand", () => {
    expect(alertSeverity("failure")).toBe("critical");
    expect(alertSeverity("Warning")).toBe("warning");
    expect(alertSeverity("maintenance")).toBe("maintenance");
    expect(alertSeverity("note")).toBe("info");
    expect(alertOrigin("failure")).toBe("user");
    expect(alertOrigin("OFFLINE_EVENT")).toBe("offline");
    expect(alertOrigin("Synthetic")).toBe("user");
    expect(alertMetric("failure")).toBeNull();
    expect(alertTitle("OFFLINE_EVENT")).toBe("Offline event");
    expect(alertTitle("Warning")).toBe("Warning reported");
    expect(alertTitle("failure")).toBe("Failure reported");
  });

  it("reads the value and the limit out of a telemetry message", () => {
    expect(parseReading("Temperatura crítica na máquina 'CNC-01': 85.0°C (Limite: 80°C)")).toEqual({
      value: "85.0°C",
      limit: "80°C",
    });
    expect(parseReading("Vibração excessiva na máquina 'X': 6.20 mm/s (Limite: 5 mm/s)")).toEqual({
      value: "6.20 mm/s",
      limit: "5 mm/s",
    });
    expect(parseReading("Synthetic: temperature above threshold")).toBeNull();
  });
});

describe("alert order", () => {
  it("puts open alerts first, most severe then newest, and resolved ones after", () => {
    const list = [
      event("resolved", "failure", "2026-11-28T10:00:00Z", "2026-11-28T11:00:00Z"),
      event("old-warning", "ALERTA_RPM", "2026-11-28T08:00:00Z"),
      event("new-warning", "warning", "2026-11-28T12:00:00Z"),
      event("critical", "failure", "2026-11-27T08:00:00Z"),
    ];
    expect([...list].sort(compareAlerts).map((e) => e.id)).toEqual(["critical", "new-warning", "old-warning", "resolved"]);
  });
});

describe("time and readings", () => {
  it("says how long ago an alert happened", () => {
    const now = Date.parse("2026-11-28T12:00:00Z");
    expect(formatRelative("2026-11-28T11:59:40Z", now)).toBe("just now");
    expect(formatRelative("2026-11-28T11:45:00Z", now)).toBe("15 min ago");
    expect(formatRelative("2026-11-28T09:00:00Z", now)).toBe("3 h ago");
    expect(formatRelative("2026-11-26T12:00:00Z", now)).toBe("2 days ago");
  });

  it("keeps the newest reading of each metric", () => {
    const latest = latestReadings([
      { id: 1, machineId: "m1", name: "Temperature", value: 60, timestamp: "2026-11-28T10:00:00Z" },
      { id: 2, machineId: "m1", name: "Temperature", value: 85, timestamp: "2026-11-28T11:00:00Z" },
      { id: 3, machineId: "m1", name: "Rpm", value: 1200, timestamp: "2026-11-28T09:00:00Z" },
      // A message without vibration is stored as 0: not a reading
      { id: 4, machineId: "m1", name: "Rpm", value: 0, timestamp: "2026-11-28T11:00:00Z" },
      { id: 5, machineId: "m1", name: "Vibration", value: 0, timestamp: "2026-11-28T11:00:00Z" },
    ]);
    expect(latest.temperature?.value).toBe(85);
    expect(latest.rpm?.value).toBe(1200);
    expect(latest.vibration).toBeUndefined();
  });
});
