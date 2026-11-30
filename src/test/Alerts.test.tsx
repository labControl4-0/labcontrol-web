import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Alerts from "@/pages/Alerts";
import { api } from "@/services/apiClient";
import { ApiError } from "@/services/apiError";
import type { MachineEvent } from "@/interfaces/MachineEvent";

// Mocked at the HTTP client, so the real services run: plants, machines, per-machine events and resolve
vi.mock("@/services/apiClient", () => ({ api: { get: vi.fn(), patch: vi.fn() } }));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));

const apiMachine = (id: string, name: string) => ({ id, name, model: "", sectorId: null, posX: 0, posY: 0, status: "active" });

const telemetryAlert: MachineEvent = {
  id: "b129a4b4-0000-4000-8000-000000000001",
  machineId: "m1",
  eventType: "ALERTA_TEMPERATURA",
  message: "Temperatura crítica na máquina 'CNC-11': 92.5°C (Limite: 80°C)",
  createdAt: new Date(Date.now() - 5 * 60_000).toISOString(),
  resolvedAt: null,
};

const failureReport: MachineEvent = {
  id: "c0ffee00-0000-4000-8000-000000000002",
  machineId: "m2",
  eventType: "failure",
  message: "Belt broke",
  createdAt: new Date(Date.now() - 60 * 60_000).toISOString(),
  resolvedAt: null,
};

const resolvedNote: MachineEvent = {
  id: "d00d0000-0000-4000-8000-000000000003",
  machineId: "m1",
  eventType: "note",
  message: "Checked",
  createdAt: new Date(Date.now() - 3 * 3_600_000).toISOString(),
  resolvedAt: new Date(Date.now() - 2 * 3_600_000).toISOString(),
};

let eventsByMachine: Record<string, MachineEvent[] | Error>;
let openEventsCount: number;

const eventCalls = () => vi.mocked(api.get).mock.calls.filter(([path]) => String(path).startsWith("/machine-events/")).length;

beforeEach(() => {
  eventsByMachine = { m1: [telemetryAlert, resolvedNote], m2: [failureReport] };
  openEventsCount = 2;
  vi.mocked(api.get).mockImplementation(async (path: string) => {
    if (path === "/plants") return [{ id: "p1", name: "Synthetic plant", description: "", widthUnits: 60, heightUnits: 30, scale: 1.5 }];
    if (path === "/machines/plant/p1") return [apiMachine("m1", "CNC-11"), apiMachine("m2", "PRS-21")];
    if (path === "/dashboard/plants/p1/summary") return { plantId: "p1", openEventsCount };
    const match = path.match(/^\/machine-events\/machine\/(.+)$/);
    if (match) {
      const result = eventsByMachine[match[1]] ?? [];
      if (result instanceof Error) throw result;
      return result;
    }
    throw new Error(`unexpected GET ${path}`);
  });
});

afterEach(() => vi.clearAllMocks());

let client: QueryClient;

const renderAlerts = (path = "/alerts?plant=p1") =>
  render(
    <QueryClientProvider client={(client = new QueryClient({ defaultOptions: { queries: { retry: false } } }))}>
      <MemoryRouter initialEntries={[path]}>
        <Alerts />
      </MemoryRouter>
    </QueryClientProvider>,
  );

const rowOf = (event: MachineEvent) => document.querySelector(`[data-event-id="${event.id}"]`) as HTMLElement;

describe("Alert centre", () => {
  it("lists open alerts of every machine, most severe first, with origin, reading and the shared id", async () => {
    renderAlerts();
    await screen.findByText("Temperature above limit");

    const rows = screen.getAllByRole("listitem");
    expect(rows).toHaveLength(2);
    // Critical failure report comes before the telemetry warning
    expect(rows[0]).toHaveTextContent("Failure reported");
    expect(rows[0]).toHaveTextContent("Critical");
    expect(rows[0]).toHaveTextContent("Reported by a user");

    const telemetry = rowOf(telemetryAlert);
    expect(telemetry).toHaveTextContent("Warning");
    expect(telemetry).toHaveTextContent("92.5°C · limit 80°C");
    expect(telemetry).toHaveTextContent("Telemetry (MQTT)");
    expect(telemetry).toHaveTextContent("ID b129a4b4");
    expect(within(telemetry).getByRole("link", { name: "CNC-11" })).toHaveAttribute("href", "/plants/p1/machines/m1");
    // The resolved note stays out of the "Open" view
    expect(rowOf(resolvedNote)).toBeNull();
  });

  it("resolves after confirming, through the mobile app's route, and takes it out of the open list", async () => {
    vi.mocked(api.patch).mockResolvedValueOnce({ ...telemetryAlert, resolvedAt: new Date().toISOString() });
    renderAlerts();
    await screen.findByText("Temperature above limit");

    fireEvent.click(within(rowOf(telemetryAlert)).getByRole("button", { name: /Resolve/ }));
    const dialog = await screen.findByRole("alertdialog");
    expect(dialog).toHaveTextContent("Temperature above limit on CNC-11 (92.5°C)");
    expect(dialog).toHaveTextContent("on the web and in the mobile app");
    expect(api.patch).not.toHaveBeenCalled();

    const callsBeforeResolve = eventCalls();
    fireEvent.click(within(dialog).getByRole("button", { name: "Resolve alert" }));
    // Same route the mobile app calls
    await waitFor(() => expect(api.patch).toHaveBeenCalledWith(`/machine-events/${telemetryAlert.id}/resolve`));
    await waitFor(() => expect(rowOf(telemetryAlert)).toBeNull());
    expect(screen.getByRole("button", { name: "Open (1)" })).toBeInTheDocument();
    // The summary is adjusted locally, so the next check does not read every machine again
    openEventsCount = 1;
    await client.refetchQueries({ queryKey: ["dashboard-summary", "p1"] });
    expect(eventCalls()).toBe(callsBeforeResolve);
  });

  it("keeps the alert open when the API refuses the resolution", async () => {
    const { toast } = await import("sonner");
    vi.mocked(api.patch).mockRejectedValueOnce(new ApiError(403, "You don't have permission to do this."));
    renderAlerts();
    await screen.findByText("Temperature above limit");

    fireEvent.click(within(rowOf(telemetryAlert)).getByRole("button", { name: /Resolve/ }));
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Resolve alert" }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Could not resolve the alert.", {
        description: "You don't have permission to do this.",
      }),
    );
    expect(rowOf(telemetryAlert)).toHaveTextContent("Resolve");
  });

  it("shows resolved alerts and filters by severity", async () => {
    renderAlerts("/alerts?plant=p1&status=all&severity=info");
    const note = await screen.findByText("Note");
    expect(note.closest("li")).toHaveTextContent("Resolved");
    expect(rowOf(telemetryAlert)).toBeNull();
    expect(rowOf(failureReport)).toBeNull();
  });

  it("still lists the other machines when one machine's alerts cannot be read", async () => {
    eventsByMachine = { m1: [telemetryAlert], m2: new ApiError(500, "The server could not process the request. Try again later.") };
    renderAlerts();
    await screen.findByText("Temperature above limit");
    expect(screen.getByText(/Could not read the alerts of PRS-21/)).toBeInTheDocument();
  });

  it("says the alerts could not be loaded when the machine list fails, instead of loading forever", async () => {
    const answer = vi.mocked(api.get).getMockImplementation()!;
    vi.mocked(api.get).mockImplementation(async (path: string) => {
      if (path === "/machines/plant/p1") throw new ApiError(500, "The server could not process the request. Try again later.");
      return answer(path);
    });
    renderAlerts();
    // Server errors are retried twice (1 s, then 2 s) before the error shows
    expect(await screen.findByText("Could not load the alerts", {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });

  it("shows the open count from the plant summary in the menu", async () => {
    openEventsCount = 5;
    renderAlerts();
    await screen.findByText("Temperature above limit");
    await waitFor(() => expect(screen.getByRole("navigation", { name: "Main" })).toHaveTextContent("Alerts5 open"));
  });

  it("reads every machine again only when the plant summary reports a different open count", async () => {
    renderAlerts();
    await screen.findByText("Temperature above limit");
    await waitFor(() => expect(screen.getByRole("navigation", { name: "Main" })).toHaveTextContent("Alerts2 open"));
    const afterLoad = eventCalls();
    expect(afterLoad).toBe(2);

    // Summary checked again with the same count: the list is not read again
    await client.refetchQueries({ queryKey: ["dashboard-summary", "p1"] });
    expect(eventCalls()).toBe(afterLoad);

    // A new alert arrives (e.g. from telemetry): the count changes and the list is read again
    const newAlert = { ...telemetryAlert, id: "e0e0e0e0-0000-4000-8000-000000000009", message: "New one: 95.0°C (Limite: 80°C)" };
    eventsByMachine = { m1: [newAlert, telemetryAlert, resolvedNote], m2: [failureReport] };
    openEventsCount = 3;
    await client.refetchQueries({ queryKey: ["dashboard-summary", "p1"] });
    await waitFor(() => expect(rowOf(newAlert)).not.toBeNull());
    expect(eventCalls()).toBe(afterLoad + 2);
  });

  it("keeps the list and says so when checking for changes fails", async () => {
    renderAlerts();
    await screen.findByText("Temperature above limit");
    vi.mocked(api.get).mockImplementation(async () => {
      throw new ApiError(500, "The server could not process the request. Try again later.");
    });
    await client.refetchQueries({ queryKey: ["dashboard-summary", "p1"] });
    expect(await screen.findByText(/The last update failed/)).toBeInTheDocument();
    expect(screen.getByText("Temperature above limit")).toBeInTheDocument();
  });

  it("says when there is nothing open", async () => {
    eventsByMachine = { m1: [resolvedNote], m2: [] };
    renderAlerts();
    expect(await screen.findByText("No open alerts")).toBeInTheDocument();
  });
});
