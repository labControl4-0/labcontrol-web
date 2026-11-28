import { describe, expect, it } from "vitest";
import { normalizeMachineStatus } from "@/lib/machineStatus";

describe("normalizeMachineStatus", () => {
  it("maps the values found in the API to one vocabulary", () => {
    expect(normalizeMachineStatus("active")).toBe("active");
    expect(normalizeMachineStatus("Active")).toBe("active");
    expect(normalizeMachineStatus("running")).toBe("active");
    expect(normalizeMachineStatus("Operando")).toBe("active");
    expect(normalizeMachineStatus("warning")).toBe("warning");
    expect(normalizeMachineStatus("maintenance")).toBe("warning");
    expect(normalizeMachineStatus("error")).toBe("error");
    expect(normalizeMachineStatus("stopped")).toBe("error");
  });

  it("never turns an unknown value into an alarm", () => {
    expect(normalizeMachineStatus("calibrating")).toBe("unknown");
    expect(normalizeMachineStatus("")).toBe("unknown");
    expect(normalizeMachineStatus(undefined)).toBe("unknown");
  });
});
