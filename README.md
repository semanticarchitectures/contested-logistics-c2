# OPERATION LUZON LIFELINE — Palantir Foundry Notional Cargo UAS C2

A dual-mode **Palantir Foundry OSDK v2** demonstration application for planning, dispatching, and monitoring a **50-aircraft notional cargo UAS** fleet conducting disaster relief and contested logistics operations across **Luzon** in the aftermath of Super Typhoon *Amihan*, drawing supplies from **Southern Philippine strategic hubs** (Mactan-Cebu, Iloilo, Puerto Princesa, Tacloban, Bicol).

## Key Capabilities

- **Authentic Palantir Foundry Ontology v2 (`foundry/ontology/ontology.json`)**:
  - **7 Object Types**: `CargoUas`, `Airfield`, `TransportMission`, `FlightPlan`, `C2Message`, `WeatherHazard`, and `CargoDemand`.
  - **6 Link Types**: Full traversable relationships across aircraft, home bases, missions, pickup/delivery airfields, flight plans, and C2 message traffic.
  - **7 Ontology Action Types (`applyAction`)**: `createTransportMission`, `assignAircraftToMission`, `rerouteFlightPlan`, `divertAircraft`, `sendC2Message`, `acknowledgeC2Message`, and `autoDispatchFleet` (AIP-style demand matcher).
- **Notional aircraft classes (`shared/fleetClasses.json`)**:
  - The simulated fleet is 50 **NCU-M** (Notional Cargo UAS - Medium). Two more classes, **NCU-S** (Small) and **NCU-L** (Large, an unmanned C-130-class freighter), are defined but not yet flown.
  - NCU-M carries 2,000 lb up to 250 nm, 1,000 lb up to 750 nm, or flies empty up to 1,300 nm, at 175 kt.
  - Every value carries its source: a URL, or `representative` for an assumed value. None of the classes describes a real product.
  - Blocks runway landings at obstructed or VTOL-only sites such as Baler `RPUR`, `LZ-CASIGURAN` and `LZ-BONTOC`.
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

After editing `shared/fleetClasses.json`, run `npm run generate` to refresh the copies that deploy to Foundry, then `npm run seed`.

## Deploying to a Live Palantir Foundry Enrollment (`build.palantir.com`)

1. **Backing Datasets (7 CSVs):** Upload all 7 CSVs in `foundry/datasets/` (`airfields.csv`, `cargo_uas.csv`, `transport_missions.csv`, `flight_plans.csv`, `c2_messages.csv`, `weather_hazards.csv`, `cargo_demands.csv`) or deploy `foundry/transforms/seed_theater_datasets.py` with `fleet_classes.py` beside it in a Foundry Python Transforms Code Repository.
2. **Ontology (UI or Palantir MCP):** Create the 7 Object Types, 6 Link Types, and 7 Action Types defined in `foundry/ontology/ontology.json` in Foundry Ontology Manager — or attach **Palantir MCP (PMCP)** from Foundry's **MCP Hub** so an AI agent can create them programmatically via `create_or_update_foundry_object_type`, `create_or_update_foundry_link_type`, and `create_or_update_foundry_action_type`.
   - Create `CargoUas` as the aircraft type. No earlier aircraft type was ever created in the enrollment, so there is nothing to migrate.
3. **Functions on Objects:** Deploy `foundry/functions/src/index.ts` and `fleetClasses.ts` in a Foundry TypeScript Functions repository to back the Ontology Actions (or start with no-code Ontology Manager edit Actions).
4. **Developer Console, OAuth & CORS Proxy:**
   - Create an OSDK application matching `foundry/ontology/osdk-package.manifest.json`, whitelist redirect URL `http://localhost:5173/auth/callback`, and grant `api:ontologies-read` + `api:ontologies-write`.
   - Copy `.env.example` to `.env`, set `VITE_FOUNDRY_MODE=foundry`, `VITE_FOUNDRY_URL`, `VITE_FOUNDRY_ONTOLOGY_RID`, `VITE_FOUNDRY_CLIENT_ID` (or `VITE_FOUNDRY_BEARER_TOKEN`), and `VITE_FOUNDRY_USE_PROXY=true` to route `/api` & `/multipass/api` through Vite's dev proxy without CORS issues.
   - Or click **Foundry Local** in the top bar to switch modes and sign in with Palantir Foundry OAuth directly in the UI.

## Verification

```bash
npm test   # Runs performance model, naming, generated-copy, Foundry Action validation, and 50-UAV simulation tests
npm run build
```
