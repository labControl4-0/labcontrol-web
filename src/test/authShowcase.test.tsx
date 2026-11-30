import { afterEach, describe, it, expect, vi } from "vitest";
import { act, fireEvent, render, renderHook, screen, within } from "@testing-library/react";
import { useViewRotation } from "@/hooks/use-view-rotation";
import AuthShowcase from "@/components/auth/AuthShowcase";
import PasswordStrength from "@/components/auth/PasswordStrength";
import { strengthLevel } from "@/components/auth/passwordScore";
import { COLORS } from "@/components/auth/showcase/canvasKit";
import { LOOP_SECONDS, PlantSimulation, STORY } from "@/components/auth/showcase/plantModel";
import { PLANT_VIEW_IDS, ROTATION_MS } from "@/components/auth/showcase/plantViews";
import { rampAt } from "@/components/auth/showcase/temperatureRamp";

// Advances the simulation in frame-sized steps, like the animation loop does
const run = (sim: PlantSimulation, seconds: number) => {
  for (let elapsed = 0; elapsed < seconds - 1e-9; elapsed += 0.05) sim.step(Math.min(0.05, seconds - elapsed));
};
const statusOf = (sim: PlantSimulation, id: string) => sim.machines.find((m) => m.id === id)?.status;

describe("plant simulation", () => {
  it("starts with every machine running", () => {
    const sim = new PlantSimulation();

    expect(sim.machines).toHaveLength(12);
    expect(sim.counts()).toEqual({ running: 12, warning: 0, stopped: 0 });
    expect(sim.focus).toBeNull();
  });

  it("plays the story: the CNC overheats past 80 °C before it stops", () => {
    const sim = new PlantSimulation();

    run(sim, 2.1);
    expect(statusOf(sim, "WLD-02")).toBe("warning");

    run(sim, 9.8); // t = 11.9
    const cnc = sim.machines.find((m) => m.id === "CNC-04")!;
    expect(cnc.status).toBe("warning");
    expect(cnc.temp).toBeGreaterThan(80);

    run(sim, 0.2); // t = 12.1
    expect(cnc.status).toBe("stopped");
    expect(sim.counts()).toEqual({ running: 10, warning: 1, stopped: 1 });
  });

  it("points at the latest machine that still needs attention", () => {
    const sim = new PlantSimulation();

    run(sim, 12.1);
    expect(sim.focus?.id).toBe("CNC-04");

    run(sim, 4); // t = 16.1: the weld cell recovers, the stopped CNC keeps the focus
    expect(sim.focus?.id).toBe("CNC-04");

    run(sim, 3); // t = 19.1: the press starts shaking
    expect(sim.focus?.id).toBe("PRS-02");

    run(sim, 9); // t = 28.1: everything runs again
    expect(sim.focus).toBeNull();
  });

  it("loops back to every machine running and reports each change", () => {
    const sim = new PlantSimulation();
    const listener = vi.fn();
    sim.subscribe(listener);

    run(sim, LOOP_SECONDS + 0.1);

    expect(listener).toHaveBeenCalledTimes(STORY.length);
    expect(sim.counts()).toEqual({ running: 12, warning: 0, stopped: 0 });

    run(sim, 2.1);
    expect(statusOf(sim, "WLD-02")).toBe("warning");
  });

  it("refreshes readings at most twice a second", () => {
    const sim = new PlantSimulation();
    const machine = sim.machines[0];

    const first = sim.readout(machine);
    run(sim, 0.3);
    expect(sim.readout(machine)).toBe(first);

    run(sim, 0.3);
    expect(sim.readout(machine)).not.toBe(first);
  });
});

describe("thermal map ramp", () => {
  it("goes from a faint blue floor to red at the top of the scale", () => {
    const [cool, coolAlpha] = rampAt(21);
    const [hot, hotAlpha] = rampAt(88);

    expect(cool[2]).toBeGreaterThan(cool[0]);
    expect(coolAlpha).toBeLessThan(0.5);
    expect(hot).toEqual(COLORS.stop);
    expect(hotAlpha).toBe(1);
    expect(rampAt(120)).toEqual(rampAt(88));
  });
});

describe("useViewRotation", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  const options = { intervalMs: 4000, enabled: true, startPaused: false };

  it("moves to the next view on every interval and wraps around", () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useViewRotation(PLANT_VIEW_IDS, options));

    expect(result.current.current).toBe("floor-plan");
    act(() => vi.advanceTimersByTime(4000));
    expect(result.current.current).toBe("digital-twin");
    act(() => vi.advanceTimersByTime(4000));
    act(() => vi.advanceTimersByTime(4000));
    expect(result.current.current).toBe("floor-plan");
  });

  it("holds a view the viewer picks until they press play", () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useViewRotation(PLANT_VIEW_IDS, options));

    act(() => result.current.select("thermal-map"));
    act(() => vi.advanceTimersByTime(12000));
    expect(result.current.current).toBe("thermal-map");
    expect(result.current.paused).toBe(true);

    act(() => result.current.togglePaused());
    act(() => vi.advanceTimersByTime(4000));
    expect(result.current.current).toBe("floor-plan");
  });

  it("stays still while disabled or asked to start paused", () => {
    vi.useFakeTimers();
    const hidden = renderHook(() => useViewRotation(PLANT_VIEW_IDS, { ...options, enabled: false }));
    const reduced = renderHook(() => useViewRotation(PLANT_VIEW_IDS, { ...options, startPaused: true }));

    act(() => vi.advanceTimersByTime(12000));

    expect(hidden.result.current.current).toBe("floor-plan");
    expect(reduced.result.current.current).toBe("floor-plan");
    expect(reduced.result.current.rotating).toBe(false);
  });
});

describe("AuthShowcase", () => {
  const originalMatchMedia = window.matchMedia;

  afterEach(() => {
    vi.useRealTimers();
    window.matchMedia = originalMatchMedia;
  });

  it("describes the simulated plant and counts machines by status", () => {
    render(<AuthShowcase />);

    expect(
      screen.getByRole("img", { name: /^Floor plan drawing of a demo plant with 12 machines in 3 sectors: 12 running/ }),
    ).toBeInTheDocument();
    const legend = screen.getByRole("list", { name: "Machine status legend" });
    expect(within(legend).getByText("Running").parentElement).toHaveTextContent("Running12");
    expect(screen.getByText("Simulated readings for illustration")).toBeInTheDocument();
  });

  it("rotates the views on its own", () => {
    vi.useFakeTimers();
    render(<AuthShowcase />);

    act(() => vi.advanceTimersByTime(ROTATION_MS));

    expect(screen.getByRole("button", { name: "Digital twin" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("img", { name: /^3D model of a demo plant/ })).toBeInTheDocument();
  });

  it("holds the view the viewer picks and swaps the legend for the temperature scale", () => {
    vi.useFakeTimers();
    render(<AuthShowcase />);

    fireEvent.click(screen.getByRole("button", { name: "Thermal map" }));
    act(() => vi.advanceTimersByTime(ROTATION_MS * 3));

    expect(screen.getByRole("button", { name: "Thermal map" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("group", { name: "Floor temperature scale" })).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Machine status legend" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Play view rotation" })).toBeInTheDocument();
  });

  it("can be paused and resumed", () => {
    vi.useFakeTimers();
    render(<AuthShowcase />);

    fireEvent.click(screen.getByRole("button", { name: "Pause view rotation" }));
    act(() => vi.advanceTimersByTime(ROTATION_MS * 2));
    expect(screen.getByRole("button", { name: "Floor plan" })).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(screen.getByRole("button", { name: "Play view rotation" }));
    act(() => vi.advanceTimersByTime(ROTATION_MS));
    expect(screen.getByRole("button", { name: "Digital twin" })).toHaveAttribute("aria-pressed", "true");
  });

  it("does not rotate when the viewer prefers reduced motion", () => {
    vi.useFakeTimers();
    window.matchMedia = ((query: string) => ({
      ...originalMatchMedia(query),
      matches: query === "(prefers-reduced-motion: reduce)",
    })) as typeof window.matchMedia;
    render(<AuthShowcase />);

    act(() => vi.advanceTimersByTime(ROTATION_MS * 2));

    expect(screen.getByRole("button", { name: "Floor plan" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Play view rotation" })).toBeInTheDocument();
  });
});

describe("password strength", () => {
  it("grades passwords as weak, fair or strong", () => {
    expect(strengthLevel("abc")).toBe("weak");
    expect(strengthLevel("Password1")).toBe("fair");
    expect(strengthLevel("Example-Pass-2026")).toBe("strong");
  });

  it("announces the level and hides when the password is empty", () => {
    const { rerender } = render(<PasswordStrength id="strength" password="" />);
    expect(screen.queryByText(/password strength/i)).not.toBeInTheDocument();

    rerender(<PasswordStrength id="strength" password="Example-Pass-2026" />);
    expect(screen.getByText(/password strength/i).parentElement).toHaveTextContent("Strong");
  });
});
