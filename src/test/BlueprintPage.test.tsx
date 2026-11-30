import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import BlueprintPage from "@/pages/BlueprintPage";
import { getPlantById } from "@/services/plantService";
import { createSector, deleteSector, getSectorsByPlant, updateSector } from "@/services/sectorService";
import { deleteMachine, getMachinesByPlant, updateMachineApi } from "@/services/machineApiService";
import { ApiError } from "@/services/apiError";
import type { Machine, Sector } from "@/types/editor";

vi.mock("@/services/plantService", () => ({ getPlantById: vi.fn() }));
vi.mock("@/services/sectorService", () => ({
  getSectorsByPlant: vi.fn(),
  createSector: vi.fn(),
  updateSector: vi.fn(),
  deleteSector: vi.fn(),
}));
vi.mock("@/services/machineApiService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/machineApiService")>()),
  getMachinesByPlant: vi.fn(),
  createMachineApi: vi.fn(),
  updateMachineApi: vi.fn(),
  deleteMachine: vi.fn(),
}));
vi.mock("@/services/dashboardService", () => ({
  getPlantSummary: vi.fn().mockResolvedValue({ plantId: "p1", openEventsCount: 3 }),
  getAggregatedMetrics: vi.fn(),
}));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));

// The editor also reads open alerts for the bell, through React Query
const Providers = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <TooltipProvider>{children}</TooltipProvider>
  </QueryClientProvider>
);

const SERVER_ERROR = "The server could not process the request. Try again later.";

const assembly: Sector = {
  id: "s1",
  plantId: "p1",
  name: "Assembly",
  color: "#007AFF",
  type: "industrial",
  points: [
    { x: 160, y: 120 },
    { x: 560, y: 120 },
    { x: 560, y: 420 },
    { x: 160, y: 420 },
  ],
  areaM2: 0,
};

const machine = (id: string, name: string, x: number, y: number, rawStatus: string): Machine => ({
  id,
  name,
  model: `${name} model`,
  sectorId: "s1",
  position: { x, y },
  status: rawStatus.toLowerCase() === "warning" ? "warning" : "active",
  rawStatus,
});

// jsdom 20 has no PointerEvent; React only needs a MouseEvent with a pointerId
beforeAll(() => {
  class PointerEventStub extends MouseEvent {
    pointerId: number;
    constructor(type: string, init: PointerEventInit = {}) {
      super(type, init);
      this.pointerId = init.pointerId ?? 1;
    }
  }
  Object.defineProperty(window, "PointerEvent", { writable: true, value: PointerEventStub });
});

beforeEach(() => {
  vi.mocked(getPlantById).mockResolvedValue({
    id: "p1",
    name: "Synthetic plant",
    description: "",
    widthUnits: 60,
    heightUnits: 30,
    scale: 1.5,
  });
  vi.mocked(getSectorsByPlant).mockResolvedValue([assembly]);
  vi.mocked(getMachinesByPlant).mockResolvedValue([
    machine("m1", "CNC-11", 240, 200, "Active"),
    machine("m2", "LTH-12", 400, 320, "warning"),
  ]);
});

afterEach(() => vi.clearAllMocks());

const renderEditor = async () => {
  render(
    <Providers>
      <MemoryRouter initialEntries={["/plants/p1/blueprint"]}>
        <Routes>
          <Route path="/plants/:plantId/blueprint" element={<BlueprintPage />} />
        </Routes>
      </MemoryRouter>
    </Providers>,
  );
  await screen.findByTestId("floor-plan-canvas");
};

const canvas = () => screen.getByTestId("floor-plan-canvas");

// The editor fits the plan to the window on load: convert plan coordinates with the current transform
const toScreen = (x: number, y: number) => {
  const transform = canvas().querySelector(":scope > g")!.getAttribute("transform")!;
  const [, tx, ty, s] = transform.match(/translate\(([^,]+),([^)]+)\) scale\(([^)]+)\)/)!.map(Number);
  return { clientX: x * s + tx, clientY: y * s + ty };
};

const clickPlan = (x: number, y: number, target: Element = canvas()) => {
  const at = toScreen(x, y);
  fireEvent.pointerDown(target, { ...at, button: 0, pointerId: 1 });
  fireEvent.pointerUp(canvas(), { ...at, button: 0, pointerId: 1 });
};

const press = (key: string, init: KeyboardEventInit = {}) => fireEvent.keyDown(window, { key, ...init });

describe("BlueprintPage editor flow", () => {
  it("keeps the drawn outline and the typed name when saving a sector fails, then saves on retry", async () => {
    await renderEditor();
    press("d");
    clickPlan(160, 480);
    clickPlan(360, 480);
    clickPlan(360, 560);
    clickPlan(160, 560);
    clickPlan(160, 480);

    const dialog = await screen.findByRole("dialog", { name: "New sector" });
    fireEvent.change(within(dialog).getByLabelText("Sector name"), { target: { value: "Storage Bay" } });

    vi.mocked(createSector).mockRejectedValueOnce(new ApiError(500, SERVER_ERROR));
    fireEvent.click(within(dialog).getByRole("button", { name: "Create" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(SERVER_ERROR);
    expect(within(dialog).getByLabelText("Sector name")).toHaveValue("Storage Bay");
    expect(canvas().querySelector('path[stroke-dasharray="6 4"]')).not.toBeNull();

    vi.mocked(createSector).mockResolvedValueOnce({ ...assembly, id: "s2", name: "Storage Bay" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Create" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "New sector" })).not.toBeInTheDocument());

    expect(createSector).toHaveBeenLastCalledWith("p1", {
      name: "Storage Bay",
      color: "#007AFF",
      type: "custom",
      areaM2: 0,
      points: [
        { x: 160, y: 480 },
        { x: 360, y: 480 },
        { x: 360, y: 560 },
        { x: 160, y: 560 },
      ],
    });
  });

  it("draws a rectangular sector by dragging with the square tool", async () => {
    await renderEditor();
    press("s");
    fireEvent.pointerDown(canvas(), { ...toScreen(160, 480), button: 0, pointerId: 1 });
    fireEvent.pointerMove(canvas(), { ...toScreen(360, 560), pointerId: 1 });
    expect(screen.getByTestId("rectangle-preview")).toBeInTheDocument();
    fireEvent.pointerUp(canvas(), { ...toScreen(360, 560), button: 0, pointerId: 1 });

    const dialog = await screen.findByRole("dialog", { name: "New sector" });
    fireEvent.change(within(dialog).getByLabelText("Sector name"), { target: { value: "Dock" } });
    vi.mocked(createSector).mockResolvedValueOnce({ ...assembly, id: "s3", name: "Dock" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Create" }));
    await waitFor(() =>
      expect(createSector).toHaveBeenCalledWith("p1", expect.objectContaining({
        name: "Dock",
        points: [
          { x: 160, y: 480 },
          { x: 360, y: 480 },
          { x: 360, y: 560 },
          { x: 160, y: 560 },
        ],
      })),
    );
  });

  it("blocks a sector name already used in the plant, ignoring case", async () => {
    await renderEditor();
    press("s");
    fireEvent.pointerDown(canvas(), { ...toScreen(160, 480), button: 0, pointerId: 1 });
    fireEvent.pointerMove(canvas(), { ...toScreen(360, 560), pointerId: 1 });
    fireEvent.pointerUp(canvas(), { ...toScreen(360, 560), button: 0, pointerId: 1 });

    const dialog = await screen.findByRole("dialog", { name: "New sector" });
    fireEvent.change(within(dialog).getByLabelText("Sector name"), { target: { value: " assembly " } });
    expect(within(dialog).getByText('A sector named "assembly" already exists in this plant.')).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Create" })).toBeDisabled();
  });

  it("shows the active tool in the mouse cursor", async () => {
    await renderEditor();
    expect(canvas().style.cursor).toBe("default");
    press("d");
    expect(canvas().style.cursor).toContain("data:image/svg+xml");
    const pencil = canvas().style.cursor;
    press("s");
    expect(canvas().style.cursor).toContain("data:image/svg+xml");
    expect(canvas().style.cursor).not.toBe(pencil);
    press("m");
    // Outside every sector the machine tool says it cannot place there
    fireEvent.pointerMove(canvas(), { ...toScreen(700, 520), pointerId: 1 });
    expect(canvas().style.cursor).toBe("not-allowed");
    fireEvent.pointerMove(canvas(), { ...toScreen(300, 300), pointerId: 1 });
    expect(canvas().style.cursor).toContain("data:image/svg+xml");
  });

  it("refuses an outline that overlaps another sector and keeps the corners", async () => {
    const { toast } = await import("sonner");
    await renderEditor();
    press("d");
    clickPlan(500, 200);
    clickPlan(700, 200);
    clickPlan(700, 300);
    clickPlan(500, 300);
    clickPlan(500, 200);

    expect(toast.error).toHaveBeenCalledWith('Sectors can\'t overlap. This one overlaps "Assembly".', expect.anything());
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(canvas().querySelectorAll('g[pointer-events="none"] circle[fill="hsl(var(--primary))"]')).toHaveLength(4);
  });

  it("moves a machine sending every field, and keeps the new spot with Retry when saving fails", async () => {
    await renderEditor();
    const cnc = canvas().querySelector('[data-machine-id="m1"]')!;
    vi.mocked(updateMachineApi).mockRejectedValueOnce(new ApiError(500, SERVER_ERROR));

    fireEvent.pointerDown(cnc.querySelector("rect")!, { ...toScreen(240, 200), button: 0, pointerId: 1 });
    fireEvent.pointerMove(canvas(), { ...toScreen(320, 200), pointerId: 1 });
    fireEvent.pointerUp(canvas(), { ...toScreen(320, 200), button: 0, pointerId: 1 });

    expect(updateMachineApi).toHaveBeenCalledWith("m1", {
      sectorId: "s1",
      name: "CNC-11",
      model: "CNC-11 model",
      posX: 320,
      posY: 200,
      // The raw value is sent back untouched
      status: "Active",
    });
    expect(await screen.findByText("1 change not saved")).toBeInTheDocument();
    expect(cnc).toHaveAttribute("transform", "translate(320,200)");

    vi.mocked(updateMachineApi).mockResolvedValueOnce(undefined);
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("All changes saved")).toBeInTheDocument();
    expect(updateMachineApi).toHaveBeenCalledTimes(2);
  });

  it("puts a machine dropped outside every sector back where it was", async () => {
    await renderEditor();
    const cnc = canvas().querySelector('[data-machine-id="m1"]')!;
    fireEvent.pointerDown(cnc.querySelector("rect")!, { ...toScreen(240, 200), button: 0, pointerId: 1 });
    fireEvent.pointerMove(canvas(), { ...toScreen(700, 500), pointerId: 1 });
    fireEvent.pointerUp(canvas(), { ...toScreen(700, 500), button: 0, pointerId: 1 });

    expect(updateMachineApi).not.toHaveBeenCalled();
    expect(cnc).toHaveAttribute("transform", "translate(240,200)");
  });

  it("asks before deleting a sector, naming the machines that go with it", async () => {
    await renderEditor();
    clickPlan(300, 380, canvas().querySelector('[data-sector-id="s1"] path')!);
    fireEvent.click(await screen.findByRole("button", { name: "Delete sector Assembly" }));

    const confirm = await screen.findByRole("alertdialog");
    expect(confirm).toHaveTextContent('Delete sector "Assembly" and its 2 machines?');
    expect(confirm).toHaveTextContent("These machines will also be deleted: CNC-11, LTH-12.");
    expect(deleteSector).not.toHaveBeenCalled();

    vi.mocked(deleteSector).mockResolvedValueOnce(undefined);
    fireEvent.click(within(confirm).getByRole("button", { name: "Delete sector" }));
    await waitFor(() => expect(deleteSector).toHaveBeenCalledWith("s1"));
    // Machines linked by sectorId are removed by the API itself
    expect(deleteMachine).not.toHaveBeenCalled();
    await waitFor(() => expect(canvas().querySelector('[data-sector-id="s1"]')).toBeNull());
  });

  it("edits a sector keeping its outline, and never treats typing as shortcuts", async () => {
    await renderEditor();
    clickPlan(300, 380, canvas().querySelector('[data-sector-id="s1"] path')!);
    fireEvent.click(await screen.findByRole("button", { name: "Edit sector Assembly" }));

    const dialog = await screen.findByRole("dialog", { name: "Edit sector" });
    const name = within(dialog).getByLabelText("Sector name");
    for (const key of ["s", "d", "m", "g", "Backspace", "Delete"]) fireEvent.keyDown(name, { key });
    expect(screen.getByRole("button", { name: /Select and move/ })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Show grid (G)" })).toHaveAttribute("aria-pressed", "true");

    fireEvent.change(name, { target: { value: "Assembly Line A" } });
    vi.mocked(updateSector).mockResolvedValueOnce(undefined);
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(updateSector).toHaveBeenCalledWith("s1", {
        name: "Assembly Line A",
        color: "#007AFF",
        type: "industrial",
        points: assembly.points,
        areaM2: 0,
      }),
    );
  });

  it("zooms the plan on ctrl+wheel without letting the browser zoom the page", async () => {
    await renderEditor();
    const before = screen.getByRole("button", { name: /Reset to 100%/ }).textContent;
    const wheel = new WheelEvent("wheel", { deltaY: -100, ctrlKey: true, cancelable: true, bubbles: true });
    act(() => {
      canvas().dispatchEvent(wheel);
    });
    expect(wheel.defaultPrevented).toBe(true);
    expect(screen.getByRole("button", { name: /Reset to 100%/ }).textContent).not.toBe(before);
  });

  it("counts open alerts on the bell from the plant summary, in one request", async () => {
    const { getPlantSummary } = await import("@/services/dashboardService");
    await renderEditor();
    expect(await screen.findByRole("link", { name: "Alerts, 3 open" })).toHaveAttribute("href", "/alerts?plant=p1");
    expect(getPlantSummary).toHaveBeenCalledTimes(1);
    expect(getPlantSummary).toHaveBeenCalledWith("p1");
  });

  it("shows an error with a way back when the plant cannot be loaded", async () => {
    vi.mocked(getPlantById).mockRejectedValueOnce(new ApiError(404, "The requested item was not found."));
    render(
      <Providers>
        <MemoryRouter initialEntries={["/plants/missing/blueprint"]}>
          <Routes>
            <Route path="/plants/:plantId/blueprint" element={<BlueprintPage />} />
          </Routes>
        </MemoryRouter>
      </Providers>,
    );
    expect(await screen.findByText("Could not open this floor plan")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to plants" })).toHaveAttribute("href", "/plants");
    expect(screen.queryByTestId("floor-plan-canvas")).not.toBeInTheDocument();
  });
});
