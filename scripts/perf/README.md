# Performance scenario of the web (WEB-07)

Two scripts that anyone on the team can run to repeat the measurements of the WEB-07 card.
The full report, with goals and conclusions, is in `labcontrol-docs/docs/evidencias/desempenho-web.md`.

## What you need

- API, database and Mosquitto running (`docker compose up -d` in `labcontrol-api`)
- The web running: the Docker build on `http://localhost:3000` gives numbers closest to production
- Google Chrome installed (the scripts drive it through Playwright)
- A local test account, passed through environment variables (never commit credentials)

## 1. Create the scenario (once per database)

```bash
LABCONTROL_EMAIL=... LABCONTROL_PASSWORD=... node scripts/perf/seed-load-plant.mjs
```

Creates **Metalworks Plant (synthetic)**: 5 sectors, 20 machines with real-world models,
7 days of hourly readings and 14 alerts. Readings are published to MQTT, the same path real
sensors use, so the backend's alert rules run for real (two readings above the limits raise
genuine telemetry alerts). The script only adds data and does nothing if the plant exists.

## 2. Measure

```bash
LABCONTROL_EMAIL=... LABCONTROL_PASSWORD=... WEB=http://localhost:3000 LABEL=after \
  node scripts/perf/measure-web.mjs
```

For each screen (dashboard, alerts, floor plan editor, machine page):

| Column | How it is measured |
|---|---|
| Ready (ms) | From navigation until the screen's main content is on screen |
| LCP (ms) | Largest Contentful Paint reported by Chrome |
| Load calls / Load KB | API requests and bytes on the first load |
| Req/min, KB/min | API requests and bytes per minute while the screen stays open, over a 5-minute window |
| Hidden tab | Polling requests during 3 minutes with the tab hidden (should be 0) |
| After leaving | Polling requests during 3 minutes after moving to another screen (should be 0) |

It also publishes readings above the limits to MQTT and times, in real time, how long the
alert takes to appear on the alerts screen, and reports API latency (p50/p95) from every
response it saw. The alerts it creates are resolved at the end, so the scenario stays the same.

Results are saved to `scripts/perf/results/<LABEL>.json`; `before.json` and `after.json`
are the runs of the WEB-07 card.

### Why the 5 minutes take seconds

The steady-state window uses Playwright's fake clock: it moves the app's timers forward
(`setInterval` behind each screen's refresh), so the app behaves as if 5 minutes passed.
Every request still goes to the real API and is counted. The alert delay is measured with
the real clock, because it depends on the backend and MQTT.

## Limits

- Local machine, one user, synthetic data: the numbers compare versions of the web, they
  are not a production load test.
- API latency is seen from the browser on the same machine, so it leaves out network time.
