import { Database, GitBranch, PlayCircle, Settings } from 'lucide-react';
import type { TheaterSnapshot } from '@shared/types';
import type { FoundryConnectionConfig } from '../osdk/client';

interface OntologyExplorerViewProps {
  snapshot: TheaterSnapshot;
  config: FoundryConnectionConfig;
  onOpenFoundryConfig: () => void;
}

export function OntologyExplorerView({
  snapshot,
  config,
  onOpenFoundryConfig,
}: OntologyExplorerViewProps) {
  const objectTypes = [
    {
      apiName: 'Mv250Aircraft',
      rid: 'ri.ontology.main.object-type.mv250-aircraft',
      dataset: '/LuzonLifeline/datasets/mv250_aircraft',
      count: snapshot.aircraft.length,
      pk: 'aircraftId',
      desc: '50 BETA Technologies MV250 hybrid-electric VTOL cargo UAVs with live Matrix telemetry, fuel/battery SOC, and JMIC payload state.',
    },
    {
      apiName: 'Airfield',
      rid: 'ri.ontology.main.object-type.airfield',
      dataset: '/LuzonLifeline/datasets/airfields',
      count: snapshot.airfields.length,
      pk: 'airfieldId',
      desc: '18 Philippine theater sites: Southern Supply Hubs (Cebu/Iloilo/Palawan/Bicol/Tacloban), Central Luzon Staging, and Northern Luzon Relief LZs.',
    },
    {
      apiName: 'TransportMission',
      rid: 'ri.ontology.main.object-type.transport-mission',
      dataset: '/LuzonLifeline/datasets/transport_missions',
      count: snapshot.missions.length,
      pk: 'missionId',
      desc: 'End-to-end cargo tasking defining pickup hub, disaster delivery site, JMIC manifest, cold-chain/power requirements, and delivery mode.',
    },
    {
      apiName: 'FlightPlan',
      rid: 'ri.ontology.main.object-type.flight-plan',
      dataset: '/LuzonLifeline/datasets/flight_plans',
      count: snapshot.flightPlans.length,
      pk: 'flightPlanId',
      desc: 'Ordered 4D waypoint routes validated against the MV250 payload-range curve (250nm/750nm/1300nm) and typhoon weather hazards.',
    },
    {
      apiName: 'C2Message',
      rid: 'ri.ontology.main.object-type.c2-message',
      dataset: '/LuzonLifeline/datasets/c2_messages',
      count: snapshot.c2Messages.length,
      pk: 'messageId',
      desc: 'Auditable SATCOM BLOS, Link-16, Matrix Autonomy, and VHF ATC command traffic linked to aircraft, missions, and airfields.',
    },
    {
      apiName: 'WeatherHazard',
      rid: 'ri.ontology.main.object-type.weather-hazard',
      dataset: '/LuzonLifeline/datasets/weather_hazards',
      count: snapshot.weatherHazards.length,
      pk: 'hazardId',
      desc: 'Super Typhoon Amihan remnant eye-wall cells, Sierra Madre turbulence, Cordillera cloud obscuration, and Cagayan flood zones.',
    },
    {
      apiName: 'CargoDemand',
      rid: 'ri.ontology.main.object-type.cargo-demand',
      dataset: '/LuzonLifeline/datasets/cargo_demands',
      count: snapshot.cargoDemands.length,
      pk: 'demandId',
      desc: 'Real-time relief deficits by Luzon disaster municipality feeding the AIP Auto-Dispatch Foundry Function.',
    },
  ];

  const actionTypes = [
    { apiName: 'createTransportMission', desc: 'Validates MV250 payload-range & runway rules; writes TransportMission + FlightPlan + C2Message.' },
    { apiName: 'assignAircraftToMission', desc: 'Assigns a READY MV250 to a PLANNED mission, activates FlightPlan & sends TASKING_ORDER.' },
    { apiName: 'rerouteFlightPlan', desc: 'Recomputes waypoints for Weather Avoidance / Coastal / High-Alt corridors & logs FLIGHT_PLAN_AUTH.' },
    { apiName: 'divertAircraft', desc: 'Redirects an airborne MV250 to an alternate airfield/LZ & emits FLASH DIVERT_ORDER.' },
    { apiName: 'sendC2Message', desc: 'Appends an auditable C2Message object across SATCOM BLOS / Link-16 / Matrix channels.' },
    { apiName: 'acknowledgeC2Message', desc: 'Marks an alert or sitrep acknowledged by the watch officer.' },
    { apiName: 'autoDispatchFleet', desc: 'Foundry AIP optimization Function matching READY MV250s to unmet Luzon CargoDemand.' },
  ];

  return (
    <section className="view-container" style={{ overflowY: 'auto' }} aria-label="Palantir Foundry Ontology Explorer">
      <div className="view-header">
        <div>
          <h1 className="view-title">Palantir Foundry Ontology v2 & OSDK Explorer</h1>
          <p className="view-subtitle">
            Ontology RID: <span className="mono">{config.ontologyRid}</span> · Active Mode:{' '}
            <strong style={{ color: config.mode === 'foundry' ? '#22c55e' : '#a78bfa' }}>
              {config.mode === 'foundry' ? 'LIVE PALANTIR FOUNDRY ENROLLMENT' : 'LOCAL FOUNDRY ONTOLOGY V2 EMULATOR'}
            </strong>
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={onOpenFoundryConfig}>
          <Settings size={14} aria-hidden="true" />
          Configure Live Foundry OSDK
        </button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(310px, 1fr))', gap: 10 }}>
        {objectTypes.map((o) => (
          <div key={o.apiName} className="panel-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 13.5 }}>
                <Database size={14} color="#a78bfa" aria-hidden="true" />
                {o.apiName}
              </span>
              <span className="badge badge-cyan mono">{o.count} objects</span>
            </div>
            <div className="mono" style={{ fontSize: 10, color: '#768ba3', marginBottom: 6 }}>
              PK: {o.pk} · {o.dataset}
            </div>
            <div style={{ fontSize: 12, color: '#9ab0c9', lineHeight: 1.45 }}>{o.desc}</div>
          </div>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <div className="panel-card">
          <h2 className="panel-card-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <PlayCircle size={13} color="#38bdf8" aria-hidden="true" />
            Ontology Action Types (Write-Back via OSDK v2 `applyAction`)
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            {actionTypes.map((a) => (
              <div
                key={a.apiName}
                style={{
                  padding: '7px 9px',
                  borderRadius: 5,
                  background: '#0d141e',
                  border: '1px solid #243347',
                }}
              >
                <div className="mono" style={{ fontSize: 12, fontWeight: 600, color: '#7dd3fc' }}>
                  {a.apiName}()
                </div>
                <div style={{ fontSize: 11.5, color: '#9ab0c9', marginTop: 2 }}>{a.desc}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="panel-card">
          <h2 className="panel-card-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <GitBranch size={13} color="#a78bfa" aria-hidden="true" />
            OSDK v2 TypeScript Usage (`src/osdk/client.ts`)
          </h2>
          <pre
            className="mono"
            style={{
              margin: 0,
              padding: 12,
              borderRadius: 6,
              background: '#090e15',
              border: '1px solid #243347',
              fontSize: 11,
              color: '#cbd5e1',
              overflowX: 'auto',
              lineHeight: 1.55,
            }}
          >{`import { createClient } from "@osdk/client";
import { createPublicOauthClient } from "@osdk/oauth";
import { Mv250Aircraft, createTransportMission } from "@luzon-lifeline/sdk";

// Query live 50-aircraft MV250 Object Set
const page = await client(Mv250Aircraft).fetchPage({
  $pageSize: 50,
  $where: { status: "IN_FLIGHT" },
  $orderBy: { fuelLbs: "asc" },
});

// Execute Ontology Edit Action (writes Mission + FlightPlan + C2)
await client(createTransportMission).applyAction({
  pickupAirfieldId: "RPVM",      // Mactan-Cebu Southern Hub
  deliveryAirfieldId: "RPUR",    // Baler Typhoon Ground Zero
  cargoCategory: "MEDICAL_TRAUMA",
  cargoWeightLbs: 960,
  jmicCount: 2,
  deliveryMethod: "VTOL_LAND_UNLOAD",
  priority: "FLASH",
}, { $returnEdits: true });`}</pre>
          <div style={{ marginTop: 10, fontSize: 11.5, color: '#9ab0c9', lineHeight: 1.5 }}>
            Foundry deployment artifacts included in this repo:
            <div className="mono" style={{ fontSize: 11, color: '#86efac', marginTop: 4 }}>
              • foundry/ontology/ontology.json (Ontology Manager schema)<br />
              • foundry/transforms/seed_theater_datasets.py (PySpark @transform_df)<br />
              • foundry/functions/src/index.ts (TypeScript @OntologyEditFunction)<br />
              • foundry/datasets/*.csv (Pre-generated Foundry backing datasets)
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
