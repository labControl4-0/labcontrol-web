# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Primary (confirmed):** production supervisor or shift lead at a desktop computer during the shift. They need to see at a glance how many machines are stopped or in alert, where the problem is in the plant, and how temperature and energy are trending, so they can direct the maintenance team.
- **Secondary (from `labcontrol-docs/docs/negocio/validacao.md`):** machine operators and maintenance technicians on the shop floor, who receive alerts and use the plant map. Their main surface is the mobile app; the web serves them on shared screens.
- **Evaluators:** the Projeto Integrador IV (UniSENAI) panel. 35% of the grade is an end-to-end live demo of backend, web, mobile and IoT working together.

## Product Purpose

LabControl 4.0 is an industrial monitoring platform. Users draw the plant floor (sectors and machines), and machines report telemetry (temperature, vibration, RPM, energy, power) over MQTT to a .NET API. The web lets supervisors see machine status on the plant map, follow aggregated metrics and react to alerts.

Success, measured in the team's user validation (`validacao.md`):
- time to acknowledge a failure (MTTA) under 2 minutes, 1 min 12 s achieved;
- time to locate a critical asset under 1 minute, 38 s achieved via the web plant map.

## Positioning

Spatial monitoring: status and alerts are tied to where each machine physically sits on the plant floor plan drawn in the product, not just listed in tables.

## Operating Context

- **Workflow:** an alert happens (e.g. a CNC reaches a critical temperature) → the supervisor triages it → they locate the machine and sector on the plan → they dispatch maintenance.
- **Environment:** shop floors under strong artificial light. Validation found that small plant-map icons lose legibility there, and recommended a high-contrast dark industrial mode (tracked in WEB-06).
- **Telemetry source:** a Node-RED/Mosquitto simulator in Docker. There are no physical ESP32 sensors in production (`escopo-eap.md`).

## Capabilities and Constraints

- **Stack:** React 18, Vite, TypeScript, Tailwind, shadcn/ui and recharts. The web runs in Docker behind nginx, which proxies `/api` to the .NET 9 API.
- **Auth:** JWT that lasts 2 hours, with no refresh token. All API access goes through `src/services/apiClient.ts`, and protected routes go through `RequireAuth` (WEB-01).
- **Dashboard data (BE-09, branch `api` of `labcontrol-api`, reported finished by the backend owner):**
  - `GET /api/dashboard/plants/{plantId}/summary`
  - `GET /api/dashboard/metrics/aggregated`, filtered by plant, machine, period, and an hour or day interval.
- **Machine status values:** `active`, `warning` and `error` in the editor; running, warning and stopped in the UI vocabulary.
- **Language:** the UI is in English, a decision confirmed by the user.
- **Undecided:** backend roles and permissions (none exist yet, so 403 never happens today), and a plant versions endpoint (WEB-04).

## Brand Commitments

- **Name:** "LabControl 4.0". The older spelling "LabControll" was a typo and was corrected.
- **Status colors:** green (running), amber (warning) and red (stopped). Operators in validation said the amber/red alert colors "catch attention right away", so these colors are a commitment.

## Evidence on Hand

- User validation results and quotes in `labcontrol-docs/docs/negocio/validacao.md`. They are anonymized, so participant identities must not be invented or exposed.
- **No real production data exists.** Telemetry comes from the simulator. The web must never present mock or simulated numbers as real data; WEB-02 makes this an acceptance criterion.

## Product Principles

1. Status first: what is stopped or in alert, and where, before anything else.
2. Real data or an honest state. Loading, empty and error states beat placeholder numbers.
3. Every number carries its unit and its time window.
4. Legible in harsh light: contrast and size over decoration.
5. Familiar operating patterns. Supervisors use this mid-shift, under pressure.

## Accessibility & Inclusion

- Contrast must hold under strong artificial light (from validation).
- Charts need a textual reading (WEB-06 acceptance criterion).
- Controls need accessible names, visible focus and keyboard use (WEB-06).
