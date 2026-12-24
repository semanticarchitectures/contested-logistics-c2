# OPERATION LUZON LIFELINE — Palantir Foundry MV250 Cargo UAV C2

A dual-mode **Palantir Foundry OSDK v2** demonstration application for planning, dispatching, and monitoring a **50-aircraft BETA Technologies MV250** autonomous cargo UAV fleet conducting disaster relief and contested logistics operations across **Luzon** in the aftermath of Super Typhoon *Amihan*, drawing supplies from **Southern Philippine strategic hubs** (Mactan-Cebu, Iloilo, Puerto Princesa, Tacloban, Bicol).

## Key Capabilities

- **Authentic Palantir Foundry Ontology v2 (`foundry/ontology/ontology.json`)**:
  - **7 Object Types**: `Mv250Aircraft`, `Airfield`, `TransportMission`, `FlightPlan`, `C2Message`, `WeatherHazard`, and `CargoDemand`.
  - **6 Link Types**: Full traversable relationships across aircraft, home bases, missions, pickup/delivery airfields, flight plans, and C2 message traffic.
  - **7 Ontology Action Types (`applyAction`)**: `createTransportMission`, `assignAircraftToMission`, `rerouteFlightPlan`, `divertAircraft`, `sendC2Message`, `acknowledgeC2Message`, and `autoDispatchFleet` (AIP-style demand matcher).
- **BETA Technologies MV250 Flight Physics & Performance Envelope (`shared/mv250Specs.ts`)**:
  - Series hybrid-electric VTOL (GE Aerospace 1.3 MW turbogenerator + Sikorsky MATRIX™ autonomy).
  - Enforces the real payload-range curve: **250+ nm @ 2,000 lbs** (tactical full payload), **750+ nm @ 1,000 lbs** (intra-theater southern hub air-bridge), **1,300+ nm ferry**, **175 kt cruise**, **250 cu ft / 3 JMIC** cabin capacity, and **1.0 MW offboard ground power** export.
  - Enforces airfield runway compatibility (blocks CTOL landings at obstructed or austere VTOL-only LZs like Baler `RPUR`, `LZ-CASIGURAN`, and `LZ-BONTOC`).
- **Dual-Mode OSDK v2 Client (`src/osdk/client.ts`)**:
  - **Local Foundry Emulator Mode (default)**: Starts immediately with an Express Foundry Ontology v2 REST emulator (`/api/v2/ontologies/{rid}/objects/{type}`, `/actions/{type}/apply`) and a 1 Hz real-time 50-UAV simulation engine streamed via SSE.
  - **Live Palantir Foundry Mode**: Connects to a real Palantir Foundry enrollment via `@osdk/client` + `@osdk/oauth` (`createClient`, `createPublicOauthClient`) configurable in `.env` or live inside the UI.

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. (Optional) Regenerate Palantir Foundry CSV/JSON backing datasets
npm run seed

# 3. Run the local Foundry Ontology Emulator + Tactical C2 Web App
npm run dev
```

Open **http://localhost:5173** in your browser.

## Deploying to a Live Palantir Foundry Enrollment

1. **Backing Datasets**: Upload `foundry/datasets/*.csv` or deploy `foundry/transforms/seed_theater_datasets.py` in a Foundry Python Transforms Code Repository.
2. **Ontology**: Import the 7 Object Types, 6 Link Types, and 7 Action Types defined in `foundry/ontology/ontology.json` in Foundry Ontology Manager.
3. **Functions on Objects**: Deploy `foundry/functions/src/index.ts` in a Foundry TypeScript Functions repository to back the Ontology Actions.
4. **Developer Console & OSDK**: Create an OSDK application matching `foundry/ontology/osdk-package.manifest.json`, then click **Foundry Local** in the top bar (or configure `.env` from `.env.example`) to switch to **Live Palantir Foundry Mode**.

## Verification

```bash
npm test   # Runs MV250 envelope, Foundry Action validation, and 50-UAV simulation tests
npm run build
```
