import type { MachineStatus } from "../MachineStatusDot";

// Demo plant shown on the sign-in screens. Everything here is simulated: the
// showcase never reads the API, and the UI labels the readings as simulated.

// Floor in metres: three sectors and a conveyor down the middle aisle that leaves through a dock
export const FLOOR_W = 60;
export const FLOOR_D = 28;
export const BELT_Y = 14;

export interface Sector {
  name: string;
  x0: number;
  x1: number;
}

export const SECTORS: Sector[] = [
  { name: "Stamping", x0: 0, x1: 18 },
  { name: "Machining", x0: 18, x1: 40 },
  { name: "Finishing", x0: 40, x1: 60 },
];

interface MachineType {
  // Height in metres (3D views), running temperature in °C and power in kW
  h: number;
  temp: number;
  power: number;
}

const TYPES: Record<string, MachineType> = {
  PRS: { h: 3.4, temp: 41, power: 22 },
  SHR: { h: 2.2, temp: 36, power: 9 },
  CNC: { h: 2.6, temp: 52, power: 15 },
  WLD: { h: 2.2, temp: 61, power: 11 },
  RBT: { h: 2.9, temp: 39, power: 5.2 },
  PCK: { h: 1.8, temp: 33, power: 3.6 },
};

// id, x, y, width, depth (metres). Listed column by column so entrances sweep left to right.
const LAYOUT: [string, number, number, number, number][] = [
  ["PRS-01", 2, 3, 6, 5],
  ["PRS-02", 2, 20, 6, 5],
  ["SHR-01", 10.5, 3, 4.5, 5],
  ["SHR-02", 10.5, 20, 4.5, 5],
  ["CNC-01", 21, 3, 6, 5],
  ["CNC-03", 21, 20, 6, 5],
  ["CNC-02", 31, 3, 6, 5],
  ["CNC-04", 31, 20, 6, 5],
  ["WLD-01", 43, 3, 5, 5],
  ["WLD-02", 43, 20, 5, 5],
  ["RBT-01", 51.5, 3, 5, 5],
  ["PCK-01", 51.5, 20, 6, 5],
];

export type Metric = "temp" | "vib";
export type StatusCounts = Record<MachineStatus, number>;

export interface Reading {
  temp: number;
  vib: number;
  power: number;
}

export interface SimMachine {
  id: string;
  index: number;
  x: number;
  y: number;
  w: number;
  d: number;
  cx: number;
  cy: number;
  h: number;
  // Top row faces the conveyor from above in the drawing
  top: boolean;
  base: MachineType;
  status: MachineStatus;
  // Reading that caused the current warning or stop
  metric: Metric | null;
  temp: number;
  tempTarget: number;
  tau: number;
  vibBase: number;
  vib: number;
  vibTarget: number;
  power: number;
  powerTarget: number;
  // Status weights eased over time, so colours cross-fade instead of jumping
  mix: Record<MachineStatus, number>;
  // 1 right after the floor plan sweep reads the machine, then fades
  polled: number;
}

export interface StatusEvent {
  t: number;
  id: string;
  status: MachineStatus;
  metric?: Metric;
}

// A 32-second shift story that loops: a weld cell vibrates, a CNC overheats and stops, a press shakes.
// It ends with every machine running again, so the loop has no jump.
export const LOOP_SECONDS = 32;
export const STORY: StatusEvent[] = [
  { t: 2, id: "WLD-02", status: "warning", metric: "vib" },
  { t: 6, id: "CNC-04", status: "warning", metric: "temp" },
  { t: 12, id: "CNC-04", status: "stopped", metric: "temp" },
  { t: 16, id: "WLD-02", status: "running" },
  { t: 19, id: "PRS-02", status: "warning", metric: "vib" },
  { t: 23, id: "CNC-04", status: "running" },
  { t: 28, id: "PRS-02", status: "running" },
];

const STATUSES: MachineStatus[] = ["running", "warning", "stopped"];
// Readings refresh twice a second, like a telemetry feed, so the digits stay readable
const READ_INTERVAL = 0.5;

function createMachines(): SimMachine[] {
  return LAYOUT.map(([id, x, y, w, d], index) => {
    const base = TYPES[id.slice(0, 3)];
    const vibBase = 2.1 + (index % 4) * 0.3;
    return {
      id,
      index,
      x,
      y,
      w,
      d,
      cx: x + w / 2,
      cy: y + d / 2,
      h: base.h,
      top: y < BELT_Y,
      base,
      status: "running",
      metric: null,
      temp: base.temp,
      tempTarget: base.temp,
      tau: 4,
      vibBase,
      vib: vibBase,
      vibTarget: vibBase,
      power: base.power,
      powerTarget: base.power,
      mix: { running: 1, warning: 0, stopped: 0 },
      polled: 0,
    };
  });
}

export class PlantSimulation {
  readonly machines: SimMachine[];
  // Seconds since the simulation started, and position inside the story loop
  clock = 0;
  loopT = 0;
  // Machine that most recently left "running" and still needs attention
  focus: SimMachine | null = null;

  private readonly byId: Map<string, SimMachine>;
  private stack: SimMachine[] = [];
  private listeners = new Set<(counts: StatusCounts) => void>();
  private readings = new Map<SimMachine, { at: number; value: Reading }>();

  constructor(
    private readonly story: StatusEvent[] = STORY,
    private readonly loop: number = LOOP_SECONDS,
  ) {
    this.machines = createMachines();
    this.byId = new Map(this.machines.map((machine) => [machine.id, machine]));
  }

  subscribe(listener: (counts: StatusCounts) => void) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  counts(): StatusCounts {
    const counts: StatusCounts = { running: 0, warning: 0, stopped: 0 };
    for (const machine of this.machines) counts[machine.status]++;
    return counts;
  }

  step(dt: number) {
    this.clock += dt;
    let next = this.loopT + dt;
    if (next >= this.loop) {
      this.fire(this.loopT, this.loop);
      next -= this.loop;
      this.fire(-1, next);
    } else {
      this.fire(this.loopT, next);
    }
    this.loopT = next;

    const kVib = 1 - Math.exp(-dt / 1.2);
    const kPower = 1 - Math.exp(-dt / 1.5);
    const kMix = 1 - Math.exp(-dt / 0.2);
    for (const m of this.machines) {
      m.temp += (m.tempTarget - m.temp) * (1 - Math.exp(-dt / m.tau));
      m.vib += (m.vibTarget - m.vib) * kVib;
      m.power += (m.powerTarget - m.power) * kPower;
      for (const status of STATUSES) m.mix[status] += ((m.status === status ? 1 : 0) - m.mix[status]) * kMix;
      m.polled = Math.max(0, m.polled - dt * 1.4);
    }
  }

  readout(m: SimMachine): Reading {
    const cached = this.readings.get(m);
    if (cached && this.clock - cached.at < READ_INTERVAL) return cached.value;
    const t = this.clock;
    const value: Reading = {
      temp: m.temp + 0.3 * Math.sin(t * 1.7 + m.index),
      vib: m.vib > 0.05 ? Math.max(0, m.vib + 0.12 * Math.sin(t * 3.1 + m.index * 2)) : 0,
      power: m.power * (1 + 0.02 * Math.sin(t * 1.1 + m.index)),
    };
    this.readings.set(m, { at: t, value });
    return value;
  }

  private fire(from: number, to: number) {
    for (const event of this.story) if (event.t > from && event.t <= to) this.apply(event);
  }

  private apply(event: StatusEvent) {
    const m = this.byId.get(event.id);
    if (!m) return;
    const b = m.base;
    m.status = event.status;
    m.metric = event.metric ?? null;

    if (event.status === "running") {
      m.tempTarget = b.temp;
      m.tau = 4;
      m.vibTarget = m.vibBase;
      m.powerTarget = b.power;
    } else if (event.status === "warning") {
      if (event.metric === "temp") {
        m.tempTarget = 92;
        m.tau = 3;
        m.vibTarget = m.vibBase + 1.1;
      } else {
        m.tempTarget = b.temp + 9;
        m.tau = 5;
        m.vibTarget = 7.8;
      }
      m.powerTarget = b.power * 1.12;
    } else {
      // Stopped: cools down slowly, no vibration, standby power
      m.tempTarget = 58;
      m.tau = 10;
      m.vibTarget = 0;
      m.powerTarget = 0.4;
    }

    this.stack = this.stack.filter((machine) => machine !== m);
    if (event.status !== "running") this.stack.push(m);
    this.focus = this.stack[this.stack.length - 1] ?? null;
    this.readings.delete(m);

    const counts = this.counts();
    for (const listener of this.listeners) listener(counts);
  }
}
