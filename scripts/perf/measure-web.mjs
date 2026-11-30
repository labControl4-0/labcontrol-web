// Measures the monitoring screens of the web against the real API (WEB-07).
//
// For each screen (dashboard, alerts, floor plan editor, machine page) it records:
//   1. load: time until the content shows, LCP, API calls and KB downloaded on the first load
//   2. steady state: API requests and KB per minute while the screen stays open. Playwright's
//      fake clock fast-forwards the app's timers, so 5 minutes take seconds, but every request
//      still goes to the real API
//   3. leaving the screen and hiding the tab: polling requests that keep going (should be 0)
// and, for the alerts screen, the real time from an MQTT reading above the limit to the alert
// showing on screen. API latency (p50/p95) comes from every API response seen.
//
// Usage (Chrome installed; run the seed first):
//   LABCONTROL_EMAIL=... LABCONTROL_PASSWORD=... WEB=http://localhost:3000 LABEL=before \
//     node scripts/perf/measure-web.mjs
// Results go to scripts/perf/results/<LABEL>.json and a summary table to the console.

import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const WEB = process.env.WEB ?? 'http://localhost:3000';
const API = process.env.LABCONTROL_API ?? 'http://localhost:8080/api';
const MQTT_CONTAINER = process.env.MQTT_CONTAINER ?? 'labcontrol_mosquitto';
const MQTT_TOPIC = process.env.MQTT_TOPIC ?? 'lab/machine/metrics';
const PLANT_NAME = process.env.PLANT_NAME ?? 'Metalworks Plant (synthetic)';
const LABEL = process.env.LABEL ?? 'run';
const MINUTES = Number(process.env.MINUTES ?? 5);
const ALERT_SAMPLES = Number(process.env.ALERT_SAMPLES ?? 3);
const VIEWPORT = { width: 1536, height: 600 };
// Requests made by timers; any of these after leaving the screen means polling did not stop
const POLLING = /\/api\/(dashboard|machine-events|machine-metrics)\//;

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
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status}`);
  return text ? JSON.parse(text) : null;
};

const { token } = await call('POST', '/auth/login', null, { email, password });
const plant = (await call('GET', '/plants', token)).find((p) => p.name === PLANT_NAME);
if (!plant) throw new Error(`Plant "${PLANT_NAME}" not found: run scripts/perf/seed-load-plant.mjs first`);
const machines = await call('GET', `/machines/plant/${plant.id}`, token);
const detailMachine = machines.find((m) => m.name === 'CMP-01') ?? machines[0];

const SCREENS = [
  { key: 'dashboard', name: 'Dashboard', path: `/dashboard?plant=${plant.id}`, ready: 'section[aria-labelledby="status-heading"] dl' },
  { key: 'alerts', name: 'Alerts', path: `/alerts?plant=${plant.id}`, ready: '[data-event-id]' },
  { key: 'editor', name: 'Floor plan editor', path: `/plants/${plant.id}/blueprint`, ready: '[data-machine-id]' },
  { key: 'machine', name: 'Machine page', path: `/plants/${plant.id}/machines/${detailMachine.id}`, ready: 'section[aria-labelledby="readings-heading"] dl' },
];

const browser = await chromium.launch({ channel: 'chrome' });
const latencies = [];

// A fresh signed-in context that records every API response
const openContext = async () => {
  const context = await browser.newContext({ viewport: VIEWPORT });
  await context.addInitScript((t) => {
    localStorage.setItem('token', t);
    // Largest Contentful Paint, read after the content shows
    window.__lcp = 0;
    try {
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) window.__lcp = entry.startTime;
      }).observe({ type: 'largest-contentful-paint', buffered: true });
    } catch {
      // Browser without LCP support
    }
  }, token);
  const page = await context.newPage();
  const log = [];
  page.on('response', async (response) => {
    const url = response.url();
    if (!url.includes('/api/')) return;
    const timing = response.request().timing();
    let bytes = 0;
    try {
      bytes = (await response.body()).length;
    } catch {
      // Body not available (redirects, aborted requests)
    }
    const entry = { url, status: response.status(), ms: timing.responseEnd, bytes };
    log.push(entry);
    if (timing.responseEnd > 0) latencies.push({ path: new URL(url).pathname, ms: timing.responseEnd });
  });
  return { context, page, log };
};

const sum = (list, key) => list.reduce((total, item) => total + item[key], 0);
const kb = (bytes) => Math.round((bytes / 1024) * 10) / 10;
const percentile = (values, p) => {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return Math.round(sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)]);
};

const hideTab = (page) =>
  page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });

const results = { label: LABEL, web: WEB, plant: PLANT_NAME, machines: machines.length, minutes: MINUTES, date: new Date().toISOString(), screens: {} };

for (const screen of SCREENS) {
  // 1. Load, real clock
  {
    const { context, page, log } = await openContext();
    const start = Date.now();
    await page.goto(`${WEB}${screen.path}`);
    await page.waitForSelector(screen.ready, { timeout: 30_000 });
    const readyMs = Date.now() - start;
    await page.waitForTimeout(1500);
    const lcp = await page.evaluate(() => Math.round(window.__lcp));
    results.screens[screen.key] = { name: screen.name, load: { readyMs, lcpMs: lcp, requests: log.length, kb: kb(sum(log, 'bytes')) } };
    await context.close();
  }

  // 2. Steady state and 3. leaving / hiding, fake clock
  {
    const { context, page, log } = await openContext();
    await page.clock.install();
    await page.goto(`${WEB}${screen.path}`);
    await page.waitForSelector(screen.ready, { timeout: 30_000 });
    await page.waitForTimeout(1500);

    log.length = 0;
    for (let step = 0; step < MINUTES * 4; step++) {
      await page.clock.fastForward(15_000);
      await page.waitForTimeout(400);
    }
    await page.waitForTimeout(1500);
    const steady = { requestsPerMinute: Math.round((log.length / MINUTES) * 10) / 10, kbPerMinute: kb(sum(log, 'bytes') / MINUTES) };

    // Hidden tab
    await hideTab(page);
    log.length = 0;
    await page.clock.fastForward(3 * 60_000);
    await page.waitForTimeout(1500);
    const hiddenPolling = log.filter((e) => POLLING.test(e.url)).length;

    // Leave the screen inside the app (client-side navigation to the plants list)
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
      Object.defineProperty(document, 'hidden', { value: false, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.locator('a[href="/plants"]').first().click();
    await page.waitForURL(/\/plants$/);
    await page.waitForTimeout(1000);
    log.length = 0;
    await page.clock.fastForward(3 * 60_000);
    await page.waitForTimeout(1500);
    const afterLeavePolling = log.filter((e) => POLLING.test(e.url)).length;

    Object.assign(results.screens[screen.key], { steady, hiddenPolling, afterLeavePolling });
    await context.close();
  }
  console.log(`measured ${screen.name}`);
}

// 4. MQTT reading above the limit -> alert on the alerts screen, real time
{
  const { context, page } = await openContext();
  await page.goto(`${WEB}/alerts?plant=${plant.id}`);
  await page.waitForSelector('[data-event-id]');
  const target = machines.find((m) => m.name === 'LTH-02') ?? machines[1];
  const readings = [
    { temperature: 81.5 },
    { vibration: 5.4 },
    { rpm: 3600 },
    { energy: 104 },
  ].slice(0, ALERT_SAMPLES);
  const samples = [];
  for (const reading of readings) {
    const before = new Set(await page.locator('[data-event-id]').evaluateAll((rows) => rows.map((r) => r.dataset.eventId)));
    const start = Date.now();
    spawnSync('docker', ['exec', MQTT_CONTAINER, 'mosquitto_pub', '-t', MQTT_TOPIC, '-m', JSON.stringify({ machineId: target.id, messageId: `measure-${LABEL}-${start}`, ...reading })]);
    let shownMs = null;
    while (Date.now() - start < 120_000) {
      const now = await page.locator('[data-event-id]').evaluateAll((rows) => rows.map((r) => r.dataset.eventId));
      if (now.some((id) => !before.has(id))) {
        shownMs = Date.now() - start;
        break;
      }
      await page.waitForTimeout(250);
    }
    samples.push(shownMs);
  }
  results.alertToScreenMs = samples;
  await context.close();

  // Leave the scenario as it was: resolve the alerts this run created
  const events = await call('GET', `/machine-events/machine/${target.id}`, token);
  for (const event of events.filter((e) => !e.resolvedAt && e.eventType.startsWith('ALERTA_'))) {
    await call('PATCH', `/machine-events/${event.id}/resolve`, token);
  }
}

await browser.close();

const ms = latencies.map((l) => l.ms);
results.apiLatency = { samples: ms.length, p50: percentile(ms, 50), p95: percentile(ms, 95), max: percentile(ms, 100) };

mkdirSync(new URL('./results/', import.meta.url), { recursive: true });
writeFileSync(new URL(`./results/${LABEL}.json`, import.meta.url), JSON.stringify(results, null, 2));

console.log(`\n${LABEL}: ${PLANT_NAME}, ${machines.length} machines, ${MINUTES} min window\n`);
console.log('| Screen | Ready (ms) | LCP (ms) | Load calls | Load KB | Req/min | KB/min | Hidden tab | After leaving |');
console.log('|---|---|---|---|---|---|---|---|---|');
for (const s of Object.values(results.screens)) {
  console.log(`| ${s.name} | ${s.load.readyMs} | ${s.load.lcpMs} | ${s.load.requests} | ${s.load.kb} | ${s.steady.requestsPerMinute} | ${s.steady.kbPerMinute} | ${s.hiddenPolling} | ${s.afterLeavePolling} |`);
}
console.log(`\nAPI latency: p50 ${results.apiLatency.p50} ms, p95 ${results.apiLatency.p95} ms (${results.apiLatency.samples} responses)`);
console.log(`MQTT reading -> alert on screen: ${results.alertToScreenMs.map((v) => (v === null ? 'not shown' : `${(v / 1000).toFixed(1)} s`)).join(', ')}`);
