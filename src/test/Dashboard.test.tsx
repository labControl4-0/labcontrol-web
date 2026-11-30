import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import Dashboard from "@/pages/Dashboard";
import { ApiError } from "@/services/apiError";
import { getPlants } from "@/services/plantService";
import { getMachinesByPlant } from "@/services/machineApiService";
import { getAggregatedMetrics, getPlantSummary } from "@/services/dashboardService";
import type { AggregatedMetrics, PlantSummary } from "@/interfaces/Dashboard";

vi.mock("@/services/plantService", () => ({ getPlants: vi.fn() }));
vi.mock("@/services/machineApiService", () => ({ getMachinesByPlant: vi.fn() }));
vi.mock("@/services/dashboardService", () => ({ getPlantSummary: vi.fn(), getAggregatedMetrics: vi.fn() }));

const PLANT = { id: "plant-1", name: "Synthetic Plant", description: "", widthUnits: 10, heightUnits: 10, scale: 1 };

const SUMMARY: PlantSummary = {
  plantId: "plant-1",
  plantName: "Synthetic Plant",
  totalMachines: 3,
  activeMachines: 2,
  alertMachines: 1,
  offlineMachines: 1,
  openEventsCount: 1,
  averageTemperature: 63.2,
  averageVibration: 2.33,
  totalEnergyAccumulated: 115.85,
  averagePower: 0.8,
};

const point = (timestamp: string, temperature: number) => ({
  timestamp,
  avgTemperature: temperature,
  maxTemperature: temperature + 5,
  avgVibration: 2,
  maxVibration: 2.5,
  avgRpm: 1200,
  totalEnergyUsage: 8,
  averagePower: 0.7,
  sampleCount: 12,
});

const METRICS: AggregatedMetrics = {
  plantId: "plant-1",
  machineId: null,
  startDate: "2026-11-27T15:00:00Z",
  endDate: "2026-11-28T15:00:00Z",
  interval: "hour",
  series: [point("2026-11-28T13:00:00Z", 60), point("2026-11-28T14:00:00Z", 70)],
};

const renderDashboard = (path = "/dashboard") =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[path]}>
        <Dashboard />
      </MemoryRouter>
    </QueryClientProvider>,
  );

describe("Dashboard", () => {
  beforeEach(() => {
    vi.mocked(getPlants).mockResolvedValue([PLANT]);
    vi.mocked(getMachinesByPlant).mockResolvedValue([
      { id: "machine-1", name: "CNC-01", model: "", sectorId: null, status: "active", rawStatus: "active", position: { x: 0, y: 0 } },
    ]);
    vi.mocked(getPlantSummary).mockResolvedValue(SUMMARY);
    vi.mocked(getAggregatedMetrics).mockResolvedValue(METRICS);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("shows a loading skeleton while plants load", () => {
    vi.mocked(getPlants).mockReturnValue(new Promise(() => {}));
    renderDashboard();

    expect(screen.getByLabelText("Loading dashboard")).toHaveAttribute("aria-busy", "true");
  });

  it("explains how to start when there are no plants", async () => {
    vi.mocked(getPlants).mockResolvedValue([]);
    renderDashboard();

    expect(await screen.findByText("No plants yet")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Go to plants" })).toHaveAttribute("href", "/plants");
  });

  it("shows the API error and retries on request", { timeout: 10000 }, async () => {
    const offline = new ApiError(0, "Could not reach the server. Check your connection.");
    // The first load and its two automatic retries fail; "Try again" then succeeds
    vi.mocked(getPlants).mockRejectedValueOnce(offline).mockRejectedValueOnce(offline).mockRejectedValueOnce(offline);
    renderDashboard();

    // Network and server errors are retried twice (1 s, then 2 s) before the error shows
    const alert = await screen.findByRole("alert", {}, { timeout: 5000 });
    expect(alert).toHaveTextContent("Could not reach the server");

    fireEvent.click(within(alert).getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Plant status")).toBeInTheDocument();
    expect(getPlants).toHaveBeenCalledTimes(4);
  });

  it("flags trends whose latest point is old, and not fresh ones", async () => {
    // The fixture's points are from 28 Nov: more than two hours behind
    renderDashboard();
    expect(await screen.findByText(/No new telemetry since/)).toBeInTheDocument();
  });

  it("does not flag trends that are up to date", async () => {
    const lastHour = new Date(Date.now() - 30 * 60_000).toISOString();
    vi.mocked(getAggregatedMetrics).mockResolvedValue({ ...METRICS, series: [point(lastHour, 65)] });
    renderDashboard();
    await screen.findAllByRole("button", { name: /View as table/ });
    expect(screen.queryByText(/No new telemetry since/)).not.toBeInTheDocument();
  });

  it("shows the plant status with units and the 24-hour window", async () => {
    renderDashboard();

    expect(await screen.findByText("63.2")).toBeInTheDocument();
    expect(screen.getByText("of 3 machines")).toBeInTheDocument();
    expect(screen.getByText("1 open event")).toBeInTheDocument();
    expect(screen.getByText("115.9")).toBeInTheDocument();
    expect(screen.getByText("kWh")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /plant status/i })).toHaveTextContent("last 24 hours");
  });

  it("gives each chart a text summary and a table view", async () => {
    renderDashboard();

    const temperature = await screen.findByRole("region", { name: "Temperature (°C)" });
    expect(within(temperature).getByText(/lowest 60\.0 °C, highest 70\.0 °C, average 65\.0 °C/)).toBeInTheDocument();

    fireEvent.click(within(temperature).getByRole("button", { name: "View as table" }));
    const table = within(temperature).getByRole("table");
    expect(within(table).getAllByRole("row")).toHaveLength(3);
    expect(within(table).getByText("70.0")).toBeInTheDocument();
  });

  it("asks the API for the chosen period and interval", async () => {
    renderDashboard();
    await screen.findByText("63.2");

    fireEvent.click(screen.getByRole("button", { name: "30d" }));

    await waitFor(() =>
      expect(getAggregatedMetrics).toHaveBeenLastCalledWith(
        expect.objectContaining({ plantId: "plant-1", hours: 720, interval: "day" }),
      ),
    );
    expect(screen.getByRole("button", { name: "30d" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Day" })).toHaveAttribute("aria-pressed", "true");
  });

  it("says so when the plant sent no telemetry in the period", async () => {
    vi.mocked(getAggregatedMetrics).mockResolvedValue({ ...METRICS, series: [] });
    renderDashboard();

    expect(await screen.findByText("No telemetry in this period")).toBeInTheDocument();
  });

  it("points to the floor plan when the plant has no machines", async () => {
    vi.mocked(getPlantSummary).mockResolvedValue({ ...SUMMARY, totalMachines: 0, activeMachines: 0, offlineMachines: 0 });
    vi.mocked(getAggregatedMetrics).mockResolvedValue({ ...METRICS, series: [] });
    renderDashboard();

    expect(await screen.findByText("This plant has no machines yet")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open floor plan" })).toHaveAttribute("href", "/plants/plant-1/blueprint");
  });

  it("keeps the other sections when only the summary fails", { timeout: 10000 }, async () => {
    vi.mocked(getPlantSummary).mockRejectedValue(new ApiError(500, "The server could not process the request. Try again later."));
    renderDashboard();

    expect(await screen.findByText("Could not load the plant status", {}, { timeout: 5000 })).toBeInTheDocument();
    expect(await screen.findByRole("region", { name: "Temperature (°C)" })).toBeInTheDocument();
  });
});
