// Creates the synthetic scenario used to measure the web (WEB-07) and to demo it:
// "Metalworks Plant (synthetic)", a small metalworking plant with 5 sectors, 20 machines,
// 7 days of hourly readings per machine and a realistic mix of alerts.
//
// Readings go through MQTT, the same path real sensors use (one message per machine and hour,
// with all four metrics), so the backend ingestion and its alert rules run for real: two recent
// readings above the limits raise genuine telemetry alerts. Plants, sectors, machines and
// operator reports go through the API. The script only adds data; it never updates or deletes.
//
// Usage (API on :8080, Mosquitto container named labcontrol_mosquitto):
//   LABCONTROL_EMAIL=... LABCONTROL_PASSWORD=... node scripts/perf/seed-load-plant.mjs

import { spawnSync } from 'node:child_process';

const API = process.env.LABCONTROL_API ?? 'http://localhost:8080/api';
const MQTT_CONTAINER = process.env.MQTT_CONTAINER ?? 'labcontrol_mosquitto';
const MQTT_TOPIC = process.env.MQTT_TOPIC ?? 'lab/machine/metrics';
export const PLANT_NAME = 'Metalworks Plant (synthetic)';
const HOURS = 24 * 7;

// Canvas coordinates of the floor plan (multiples of the 20-unit grid)
const SECTORS = [
  { key: 'machining', name: 'Machining', type: 'industrial', color: '#007AFF', points: [[160, 100], [560, 100], [560, 320], [160, 320]] },
  // L-shaped welding hall
  { key: 'welding', name: 'Welding', type: 'industrial', color: '#FF9500', points: [[600, 100], [1000, 100], [1000, 220], [820, 220], [820, 320], [600, 320]] },
  { key: 'assembly', name: 'Assembly', type: 'industrial', color: '#34C759', points: [[160, 360], [560, 360], [560, 560], [160, 560]] },
  { key: 'paint', name: 'Paint & Finishing', type: 'industrial', color: '#AF52DE', points: [[600, 360], [820, 360], [820, 560], [600, 560]] },
  { key: 'utilities', name: 'Utilities', type: 'storage', color: '#5AC8FA', points: [[860, 260], [1000, 260], [1000, 560], [860, 560]] },
];

// Typical operating ranges per machine kind (all below the alert limits: 80 °C, 5 mm/s, 3500 RPM, 100 kWh)
const PROFILE = {
  cnc: { temperature: 52, vibration: 1.8, rpm: 3000, energy: 9 },
  lathe: { temperature: 48, vibration: 1.4, rpm: 2400, energy: 7 },
  robot: { temperature: 61, vibration: 0.9, rpm: 1200, energy: 12 },
  press: { temperature: 45, vibration: 3.1, rpm: 600, energy: 18 },
  conveyor: { temperature: 38, vibration: 1.1, rpm: 900, energy: 3 },
  booth: { temperature: 58, vibration: 0.6, rpm: 1500, energy: 15 },
  compressor: { temperature: 70, vibration: 2.4, rpm: 2900, energy: 22 },
};

const MACHINES = [
  ['CNC-01', 'Haas VF-2 vertical machining centre', 'machining', 'cnc', [220, 160], 'active'],
  ['CNC-02', 'Haas VF-2 vertical machining centre', 'machining', 'cnc', [320, 160], 'active'],
  ['CNC-03', 'DMG Mori NHX 4000 horizontal centre', 'machining', 'cnc', [420, 160], 'warning'],
  ['LTH-01', 'Romi GL 240 CNC lathe', 'machining', 'lathe', [220, 260], 'active'],
  ['LTH-02', 'Romi GL 240 CNC lathe', 'machining', 'lathe', [320, 260], 'active'],
  ['GRD-01', 'Okamoto ACC-63 surface grinder', 'machining', 'cnc', [480, 260], 'active'],
  ['WLD-R1', 'Fanuc ARC Mate 100iD welding robot', 'welding', 'robot', [660, 160], 'active'],
  ['WLD-R2', 'Fanuc ARC Mate 100iD welding robot', 'welding', 'robot', [760, 160], 'active'],
  ['WLD-R3', 'Yaskawa AR1440 welding robot', 'welding', 'robot', [880, 160], 'error'],
  ['WLD-04', 'Lincoln Power Wave S500 welder', 'welding', 'robot', [680, 280], 'active'],
  ['PRS-01', 'Schuler 250 t mechanical press', 'assembly', 'press', [220, 420], 'active'],
  ['PRS-02', 'Schuler 250 t mechanical press', 'assembly', 'press', [320, 420], 'warning'],
  ['ASM-01', 'Assembly cell with torque station', 'assembly', 'robot', [440, 420], 'active'],
  ['CNV-01', 'Interroll belt conveyor', 'assembly', 'conveyor', [260, 510], 'active'],
  ['CNV-02', 'Interroll belt conveyor', 'assembly', 'conveyor', [420, 510], 'active'],
  ['PNT-01', 'Wagner powder coating booth', 'paint', 'booth', [660, 420], 'active'],
  ['OVN-01', 'Curing oven 220 °C', 'paint', 'booth', [760, 420], 'active'],
  ['PNT-02', 'Graco robotic spray cell', 'paint', 'robot', [700, 510], 'active'],
  ['CMP-01', 'Atlas Copco GA 37 air compressor', 'utilities', 'compressor', [920, 320], 'warning'],
  ['CHL-01', 'Carrier 30RB process chiller', 'utilities', 'compressor', [920, 460], 'active'],
];

// What operators report in the mobile app: [machine, type, message, resolved]
const REPORTS = [
  ['WLD-R3', 'failure', 'Torch collision detected; robot stopped in safe position', false],
  ['PRS-02', 'warning', 'Abnormal noise on the flywheel during the morning shift', false],
  ['CNC-03', 'maintenance', 'Spindle lubrication due (2,000 h)', false],
  ['CMP-01', 'warning', 'Outlet air temperature rising for the last two days', false],
  ['PNT-01', 'maintenance', 'Replace booth filters before Friday', false],
  ['CNV-02', 'note', 'Belt tension adjusted by maintenance team', false],
  ['CNC-01', 'maintenance', 'Tool changer calibration completed', true],
  ['LTH-01', 'warning', 'Chuck pressure low; adjusted to 25 bar', true],
  ['WLD-R1', 'failure', 'Wire feeder jam; cleared and restarted', true],
  ['ASM-01', 'note', 'Torque station recalibrated after audit', true],
  ['OVN-01', 'warning', 'Temperature overshoot during warm-up', true],
  ['PRS-01', 'maintenance', 'Hydraulic oil changed', true],
];

const email = process.env.LABCONTROL_EMAIL;
const password = process.env.LABCONTROL_PASSWORD;
if (!email || !password) {
  console.error('Set LABCONTROL_EMAIL and LABCONTROL_PASSWORD (a local test account).');
  process.exit(1);
}

const call = async (method, path, token, body) => {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : null;
};

const { token } = await call('POST', '/auth/login', null, { email, password });

const existing = (await call('GET', '/plants', token)).find((p) => p.name === PLANT_NAME);
if (existing) {
  console.log(`"${PLANT_NAME}" already exists (${existing.id}); nothing to do.`);
  process.exit(0);
}

const plant = await call('POST', '/plants', token, {
  name: PLANT_NAME,
  description: 'Synthetic metalworking plant used for demos and the WEB-07 performance measurements',
  scale: 1.5,
  widthUnits: 60,
  heightUnits: 30,
});

const sectorIds = {};
for (const s of SECTORS) {
  const created = await call('POST', '/sectors', token, {
    plantId: plant.id,
    name: s.name,
    type: s.type,
    color: s.color,
    points: s.points.map(([X, Y]) => ({ X, Y })),
    areaM2: 0,
  });
  sectorIds[s.key] = created.id;
}

const machines = {};
for (const [name, model, sector, kind, [posX, posY], status] of MACHINES) {
  const created = await call('POST', '/machines', token, {
    plantId: plant.id,
    sectorId: sectorIds[sector],
    name,
    model,
    posX,
    posY,
    status,
  });
  machines[name] = { ...created, kind };
}

// 7 days of hourly readings, ending 5 minutes ago, following each machine's profile
const now = Date.now();
const lines = [];
Object.values(machines).forEach((machine, m) => {
  const p = PROFILE[machine.kind];
  for (let h = HOURS; h >= 0; h--) {
    const shift = Math.sin(((h % 24) / 24) * Math.PI * 2); // day/night load cycle
    const noise = Math.sin(h * 1.7 + m) * 0.3;
    lines.push(
      JSON.stringify({
        machineId: machine.id,
        messageId: `seed-${machine.id}-${h}`,
        timestamp: new Date(now - h * 3_600_000 - 5 * 60_000).toISOString(),
        temperature: +(p.temperature + shift * 4 + noise * 3).toFixed(1),
        vibration: +(p.vibration * (1 + shift * 0.15 + noise * 0.1)).toFixed(2),
        rpm: Math.round(p.rpm * (1 + shift * 0.08)),
        energy: +(p.energy * (1 + shift * 0.25 + noise * 0.1)).toFixed(2),
      }),
    );
  }
});
// Two readings above the limits: the backend's MQTT rules raise real telemetry alerts for them
lines.push(JSON.stringify({ machineId: machines['CMP-01'].id, messageId: `seed-hot-${now}`, temperature: 84.6, vibration: 2.6, rpm: 2950, energy: 23.4 }));
lines.push(JSON.stringify({ machineId: machines['PRS-02'].id, messageId: `seed-vib-${now}`, temperature: 47.2, vibration: 6.3, rpm: 610, energy: 18.9 }));

const pub = spawnSync('docker', ['exec', '-i', MQTT_CONTAINER, 'mosquitto_pub', '-t', MQTT_TOPIC, '-l'], {
  input: lines.join('\n') + '\n',
  encoding: 'utf8',
});
if (pub.status !== 0) throw new Error(`mosquitto_pub failed: ${pub.stderr}`);

for (const [name, eventType, message, resolved] of REPORTS) {
  const event = await call('POST', '/machine-events', token, { machineId: machines[name].id, eventType, message });
  if (resolved) await call('PATCH', `/machine-events/${event.id}/resolve`, token);
}

const open = REPORTS.filter((r) => !r.at(-1)).length;
console.log(`Created "${PLANT_NAME}" (${plant.id})`);
console.log(`  ${SECTORS.length} sectors, ${MACHINES.length} machines, ${lines.length} MQTT readings`);
console.log(`  ${REPORTS.length} operator reports (${open} open) + 2 telemetry alerts raised by the backend`);
