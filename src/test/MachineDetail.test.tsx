import { render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import MachineDetail from "@/pages/MachineDetail";
import { api } from "@/services/apiClient";

// Mocked at the HTTP client, so the real services and mappers run
vi.mock("@/services/apiClient", () => ({ api: { get: vi.fn(), patch: vi.fn() } }));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));

const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
const reading = (id: number, name: string, value: number, timestamp: string) => ({ id, machineId: "m1", name, value, timestamp });

beforeEach(() => {
  vi.mocked(api.get).mockImplementation(async (path: string) => {
    if (path === "/plants/p1") return { id: "p1", name: "Synthetic plant", description: "", widthUnits: 60, heightUnits: 30, scale: 1.5 };
    if (path === "/machines/plant/p1")
      return [{ id: "m1", name: "CMP-01", model: "Synthetic compressor", sectorId: "s1", posX: 0, posY: 0, status: "warning" }];
    if (path === "/sectors/plant/p1") return [{ id: "s1", name: "Utilities", color: "#5AC8FA", pointsJson: "[]" }];
    if (path === "/machine-metrics/machine/m1")
      return [
        reading(1, "Temperature", 84.6, ago(5)),
        // Vibration stopped arriving three hours ago
        reading(2, "Vibration", 2.6, ago(180)),
        reading(3, "Rpm", 2950, ago(5)),
        reading(4, "EnergyUsage", 23.4, ago(5)),
      ];
    if (path === "/machine-events/machine/m1") return [];
    if (path.startsWith("/dashboard/metrics/aggregated")) return { plantId: "p1", machineId: "m1", startDate: ago(1440), endDate: ago(0), interval: "hour", series: [] };
    throw new Error(`unexpected GET ${path}`);
  });
});

afterEach(() => vi.clearAllMocks());

const renderMachine = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={["/plants/p1/machines/m1"]}>
        <Routes>
          <Route path="/plants/:plantId/machines/:machineId" element={<MachineDetail />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );

describe("Machine page", () => {
  it("shows the latest readings and flags the one that stopped arriving", async () => {
    renderMachine();
    await screen.findByText("84.6");
    const section = screen.getByText("Latest readings").closest("section") as HTMLElement;

    const vibration = within(section).getByText("Vibration").closest("div")!;
    expect(vibration).toHaveTextContent("No new reading for 3 h");

    const temperature = within(section).getByText("Temperature").closest("div")!;
    expect(temperature).not.toHaveTextContent("No new reading");
    expect(temperature).toHaveTextContent("5 min ago");
  });

  it("reads the full history once, not on every refresh of the page", async () => {
    renderMachine();
    await screen.findByText("84.6");
    const historyCalls = vi.mocked(api.get).mock.calls.filter(([path]) => path === "/machine-metrics/machine/m1");
    expect(historyCalls).toHaveLength(1);
  });
});
