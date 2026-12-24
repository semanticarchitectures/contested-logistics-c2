import {
  AlertTriangle,
  ArrowRight,
  Building2,
  ClipboardList,
  Compass,
  Plane,
  Radio,
  Route,
  X,
  Zap,
} from 'lucide-react';
import { maxRangeForPayloadNm } from '@shared/mv250Specs';
import type {
  RouteType,
  TheaterSnapshot,
} from '@shared/types';
import type { SelectedEntity } from './TheaterMap';

interface ObjectInspectorProps {
  snapshot: TheaterSnapshot;
  selected: SelectedEntity;
  onSelect: (entity: SelectedEntity) => void;
  onClose: () => void;
  onFocusMap: (lat: number, lon: number, zoom?: number) => void;
  onOpenDivert: (aircraftId: string) => void;
  onOpenNewMission: (preset?: { pickupId?: string; deliveryId?: string }) => void;
  onReroute: (flightPlanId: string, routeType: RouteType, cruiseAltitudeFt: number) => void;
  onAssignAircraft: (missionId: string, aircraftId: string) => void;
  onAckC2: (messageId: string) => void;
}

function statusBadgeClass(status: string): string {
  if (status === 'EMERGENCY' || status === 'FLASH' || status === 'CATASTROPHIC' || status === 'DIVERTED') return 'badge-red';
  if (status === 'IN_FLIGHT' || status === 'IN_TRANSIT' || status === 'ACTIVE' || status === 'STAGING_HUB') return 'badge-cyan';
  if (status === 'READY' || status === 'COMPLETED' || status === 'OPEN' || status === 'SOUTHERN_SUPPLY_HUB') return 'badge-green';
  if (status === 'LOADING' || status === 'UNLOADING' || status === 'DELIVERING') return 'badge-purple';
  if (status === 'SEVERE' || status === 'IMMEDIATE' || status === 'DEGRADED_VTOL_ONLY' || status === 'EN_ROUTE_PICKUP') return 'badge-amber';
  return 'badge-slate';
}

export function ObjectInspector({
  snapshot,
  selected,
  onSelect,
  onClose,
  onFocusMap,
  onOpenDivert,
  onOpenNewMission,
  onReroute,
  onAssignAircraft,
  onAckC2,
}: ObjectInspectorProps) {
  if (!selected) return null;

  if (selected.kind === 'aircraft') {
    const ac = snapshot.aircraft.find((a) => a.aircraftId === selected.id);
    if (!ac) return null;
    const mission = ac.assignedMissionId
      ? snapshot.missions.find((m) => m.missionId === ac.assignedMissionId)
      : null;
    const fp = ac.activeFlightPlanId
      ? snapshot.flightPlans.find((f) => f.flightPlanId === ac.activeFlightPlanId)
      : null;
    const home = snapshot.airfields.find((a) => a.airfieldId === ac.homeAirfieldId);
    const msgs = snapshot.c2Messages.filter((m) => m.aircraftId === ac.aircraftId).slice(0, 4);
    const maxRangeNm = Math.round(maxRangeForPayloadNm(ac.payloadLbs));
    const fuelPct = Math.round((ac.fuelLbs / ac.maxFuelLbs) * 100);

    return (
      <aside className="inspector-pane" aria-label="Foundry Object View: MV250 Aircraft">
        <div className="inspector-header">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 3 }}>
              <span className="badge badge-purple">Mv250Aircraft</span>
              <span className={`badge ${statusBadgeClass(ac.status)}`}>{ac.status}</span>
            </div>
            <div style={{ fontSize: 15, fontWeight: 700 }}>
              {ac.callsign} <span className="mono" style={{ color: '#9ab0c9', fontSize: 12 }}>({ac.aircraftId})</span>
            </div>
            <div style={{ fontSize: 11, color: '#9ab0c9' }}>
              BETA MV250 · {ac.squadron} · {ac.autonomyFirmware}
            </div>
          </div>
          <button type="button" className="btn btn-sm btn-icon" aria-label="Close inspector" onClick={onClose}>
            <X size={14} />
          </button>
        </div>

        <div className="inspector-body">
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => onFocusMap(ac.latitude, ac.longitude, 9)}
            >
              <Compass size={13} aria-hidden="true" />
              Track on Map
            </button>
            {(ac.status === 'IN_FLIGHT' || ac.status === 'EMERGENCY') && (
              <>
                <button
                  type="button"
                  className="btn btn-sm btn-danger"
                  onClick={() => onOpenDivert(ac.aircraftId)}
                >
                  <AlertTriangle size={13} aria-hidden="true" />
                  Divert UAV
                </button>
                {fp && (
                  <button
                    type="button"
                    className="btn btn-sm btn-purple"
                    onClick={() => onReroute(fp.flightPlanId, 'WEATHER_AVOIDANCE_CORRIDOR', 11500)}
                  >
                    <Route size={13} aria-hidden="true" />
                    WX Avoid FL115
                  </button>
                )}
              </>
            )}
          </div>

          <div className="panel-card">
            <h2 className="panel-card-title">Live Matrix Autonomy Telemetry</h2>
            <div className="prop-grid">
              <div className="prop-item">
                <span className="prop-label">Position</span>
                <span className="prop-val mono">
                  {ac.latitude.toFixed(3)}°N, {ac.longitude.toFixed(3)}°E
                </span>
              </div>
              <div className="prop-item">
                <span className="prop-label">Alt / Speed / Hdg</span>
                <span className="prop-val mono">
                  {ac.altitudeFt.toLocaleString()} ft · {ac.groundSpeedKts} kt · {ac.headingDeg}°
                </span>
              </div>
              <div className="prop-item">
                <span className="prop-label">Autonomy Mode</span>
                <span className="prop-val">{ac.autonomyMode.replaceAll('_', ' ')}</span>
              </div>
              <div className="prop-item">
                <span className="prop-label">Health / Sorties</span>
                <span className="prop-val mono">
                  {ac.healthScorePct}% · {ac.sortiesCompleted} sorties
                </span>
              </div>
            </div>
          </div>

          <div className="panel-card">
            <h2 className="panel-card-title">Hybrid-Electric Propulsion & Payload Envelope</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 3 }}>
                  <span>JP-8 Fuel (GE 1.3 MW Turbogenerator)</span>
                  <span className="mono">{Math.round(ac.fuelLbs)} / {ac.maxFuelLbs} lb ({fuelPct}%)</span>
                </div>
                <div className="progress-track">
                  <div
                    className="progress-fill"
                    style={{
                      width: `${fuelPct}%`,
                      background: fuelPct < 25 ? '#ef4444' : fuelPct < 45 ? '#f59e0b' : '#22c55e',
                    }}
                  />
                </div>
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 3 }}>
                  <span>VTOL Buffer Battery SOC</span>
                  <span className="mono">{ac.batterySocPct.toFixed(1)}%</span>
                </div>
                <div className="progress-track">
                  <div className="progress-fill" style={{ width: `${ac.batterySocPct}%`, background: '#38bdf8' }} />
                </div>
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 3 }}>
                  <span>Cargo Payload ({ac.jmicLoaded}/3 JMIC · {ac.cabinVolumeUsedCuFt}/250 cu ft)</span>
                  <span className="mono">{ac.payloadLbs.toLocaleString()} / 2,000 lb</span>
                </div>
                <div className="progress-track">
                  <div className="progress-fill" style={{ width: `${(ac.payloadLbs / 2000) * 100}%`, background: '#a78bfa' }} />
                </div>
              </div>

              <div style={{ fontSize: 11, color: '#9ab0c9', display: 'flex', justifyContent: 'space-between' }}>
                <span>Current Envelope Max Range:</span>
                <span className="mono" style={{ color: '#e8eef6', fontWeight: 600 }}>{maxRangeNm} nm</span>
              </div>

              {ac.offboardPowerActive && (
                <div className="badge badge-amber" style={{ justifyContent: 'center', padding: '5px 8px' }}>
                  <Zap size={13} aria-hidden="true" />
                  EXPORTING 1.0 MW OFFBOARD GROUND POWER
                </div>
              )}
            </div>
          </div>

          <div className="panel-card">
            <h2 className="panel-card-title">Linked Foundry Ontology Objects</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {mission && (
                <button
                  type="button"
                  className="link-chip"
                  onClick={() => onSelect({ kind: 'mission', id: mission.missionId })}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <ClipboardList size={14} color="#38bdf8" aria-hidden="true" />
                    <span>
                      <strong>{mission.missionCode}</strong> · {mission.pickupAirfieldId} → {mission.deliveryAirfieldId}
                    </span>
                  </span>
                  <ArrowRight size={13} />
                </button>
              )}
              {fp && (
                <button
                  type="button"
                  className="link-chip"
                  onClick={() => onSelect({ kind: 'flightplan', id: fp.flightPlanId })}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Route size={14} color="#f59e0b" aria-hidden="true" />
                    <span>
                      <strong>{fp.flightPlanId}</strong> · {fp.totalDistanceNm} nm · {fp.weatherHazardRisk} WX
                    </span>
                  </span>
                  <ArrowRight size={13} />
                </button>
              )}
              {home && (
                <button
                  type="button"
                  className="link-chip"
                  onClick={() => onSelect({ kind: 'airfield', id: home.airfieldId })}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Building2 size={14} color="#22c55e" aria-hidden="true" />
                    <span>
                      Home Base: <strong>{home.airfieldId}</strong> ({home.name.split('/')[0].trim()})
                    </span>
                  </span>
                  <ArrowRight size={13} />
                </button>
              )}
            </div>
          </div>

          {msgs.length > 0 && (
            <div className="panel-card">
              <h2 className="panel-card-title">Recent C2 Messages ({msgs.length})</h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {msgs.map((m) => (
                  <div
                    key={m.messageId}
                    style={{
                      padding: 8,
                      borderRadius: 5,
                      background: '#0d141e',
                      border: '1px solid #243347',
                      fontSize: 11.5,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                      <span className={`badge ${statusBadgeClass(m.priority)}`}>{m.priority} · {m.messageType}</span>
                      {!m.acknowledged && (
                        <button
                          type="button"
                          className="btn btn-sm"
                          style={{ padding: '1px 6px', fontSize: 10 }}
                          onClick={() => onAckC2(m.messageId)}
                        >
                          ACK
                        </button>
                      )}
                    </div>
                    <div style={{ color: '#cbd5e1', lineHeight: 1.4 }}>{m.body}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </aside>
    );
  }

  if (selected.kind === 'airfield') {
    const af = snapshot.airfields.find((a) => a.airfieldId === selected.id);
    if (!af) return null;
    const inbound = snapshot.missions.filter(
      (m) => m.deliveryAirfieldId === af.airfieldId && m.status !== 'COMPLETED' && m.status !== 'ABORTED'
    );
    const stationed = snapshot.aircraft.filter((a) => a.currentAirfieldId === af.airfieldId);
    const demands = snapshot.cargoDemands.filter((d) => d.airfieldId === af.airfieldId);

    return (
      <aside className="inspector-pane" aria-label="Foundry Object View: Airfield">
        <div className="inspector-header">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 3 }}>
              <span className="badge badge-purple">Airfield</span>
              <span className={`badge ${statusBadgeClass(af.role)}`}>{af.role.replaceAll('_', ' ')}</span>
            </div>
            <div style={{ fontSize: 15, fontWeight: 700 }}>{af.airfieldId} — {af.name}</div>
            <div style={{ fontSize: 11, color: '#9ab0c9' }}>{af.region}</div>
          </div>
          <button type="button" className="btn btn-sm btn-icon" aria-label="Close inspector" onClick={onClose}>
            <X size={14} />
          </button>
        </div>

        <div className="inspector-body">
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => onFocusMap(af.latitude, af.longitude, 9)}
            >
              <Compass size={13} aria-hidden="true" />
              Center Map
            </button>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() =>
                onOpenNewMission(
                  af.role === 'SOUTHERN_SUPPLY_HUB' || af.role === 'STAGING_HUB'
                    ? { pickupId: af.airfieldId }
                    : { deliveryId: af.airfieldId }
                )
              }
            >
              {af.role === 'SOUTHERN_SUPPLY_HUB' || af.role === 'STAGING_HUB'
                ? '+ Dispatch Cargo From Here'
                : '+ Plan Relief Delivery Here'}
            </button>
          </div>

          <div className="panel-card">
            <h2 className="panel-card-title">Infrastructure & Typhoon Impact</h2>
            <div className="prop-grid">
              <div className="prop-item">
                <span className="prop-label">Runway</span>
                <span className="prop-val mono">
                  {af.runwayLengthFt > 0 ? `${af.runwayLengthFt.toLocaleString()} ft` : 'NONE (LZ)'} · {af.runwayStatus}
                </span>
              </div>
              <div className="prop-item">
                <span className="prop-label">VTOL Pads</span>
                <span className="prop-val mono">{af.vtolPadsOccupied} / {af.vtolPadsTotal} occupied</span>
              </div>
              <div className="prop-item">
                <span className="prop-label">Typhoon Damage</span>
                <span className={`badge ${statusBadgeClass(af.typhoonDamageLevel)}`}>{af.typhoonDamageLevel}</span>
              </div>
              <div className="prop-item">
                <span className="prop-label">Road / Grid Power</span>
                <span className="prop-val">{af.roadAccessStatus} / {af.gridPowerStatus}</span>
              </div>
              <div className="prop-item">
                <span className="prop-label">JP-8 Fuel Reserve</span>
                <span className="prop-val mono">{af.jp8ReserveGal.toLocaleString()} gal</span>
              </div>
              <div className="prop-item">
                <span className="prop-label">METAR Weather</span>
                <span className="prop-val mono">
                  {af.windDirDeg}° @ {af.windKts}kt · {af.visibilityNm}nm · {af.ceilingFt}ft
                </span>
              </div>
              <div className="prop-item">
                <span className="prop-label">Cargo Stock</span>
                <span className="prop-val mono" style={{ color: '#86efac' }}>
                  {af.cargoStockLbs.toLocaleString()} lb
                </span>
              </div>
              <div className="prop-item">
                <span className="prop-label">Unmet Demand</span>
                <span className="prop-val mono" style={{ color: af.cargoDemandLbs > 0 ? '#fca5a5' : '#9ab0c9' }}>
                  {af.cargoDemandLbs.toLocaleString()} lb
                </span>
              </div>
            </div>
            <p style={{ margin: '10px 0 0', fontSize: 11.5, color: '#9ab0c9', lineHeight: 1.45 }}>
              {af.notes}
            </p>
          </div>

          <div className="panel-card">
            <h2 className="panel-card-title">Authorized Delivery Methods</h2>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
              {af.supportedDeliveryMethods.map((m) => (
                <span key={m} className="badge badge-cyan">{m.replaceAll('_', ' ')}</span>
              ))}
            </div>
          </div>

          {demands.length > 0 && (
            <div className="panel-card">
              <h2 className="panel-card-title">Relief Cargo Demands ({demands.length})</h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {demands.map((d) => {
                  const pct = Math.round((d.deliveredLbs / d.requestedLbs) * 100);
                  return (
                    <div key={d.demandId} style={{ fontSize: 11.5 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}>
                        <strong>{d.cargoCategory}</strong>
                        <span className="mono">{d.deliveredLbs.toLocaleString()} / {d.requestedLbs.toLocaleString()} lb</span>
                      </div>
                      <div className="progress-track">
                        <div className="progress-fill" style={{ width: `${pct}%`, background: pct >= 100 ? '#22c55e' : '#f59e0b' }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {inbound.length > 0 && (
            <div className="panel-card">
              <h2 className="panel-card-title">Inbound Relief Missions ({inbound.length})</h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {inbound.slice(0, 6).map((m) => (
                  <button
                    key={m.missionId}
                    type="button"
                    className="link-chip"
                    onClick={() => onSelect({ kind: 'mission', id: m.missionId })}
                  >
                    <span>
                      <strong>{m.missionCode}</strong> · {m.pickupAirfieldId} ({m.cargoWeightLbs} lb)
                    </span>
                    <span className="mono" style={{ color: '#38bdf8' }}>{m.progressPct}%</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {stationed.length > 0 && (
            <div className="panel-card">
              <h2 className="panel-card-title">MV250s Currently On Pad ({stationed.length})</h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                {stationed.map((a) => (
                  <button
                    key={a.aircraftId}
                    type="button"
                    className="link-chip"
                    onClick={() => onSelect({ kind: 'aircraft', id: a.aircraftId })}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Plane size={13} color="#22c55e" aria-hidden="true" />
                      <strong>{a.callsign}</strong>
                    </span>
                    <span className={`badge ${statusBadgeClass(a.status)}`}>{a.status}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </aside>
    );
  }

  if (selected.kind === 'mission') {
    const msn = snapshot.missions.find((m) => m.missionId === selected.id);
    if (!msn) return null;
    const fp = msn.flightPlanId
      ? snapshot.flightPlans.find((f) => f.flightPlanId === msn.flightPlanId)
      : null;
    const ac = msn.assignedAircraftId
      ? snapshot.aircraft.find((a) => a.aircraftId === msn.assignedAircraftId)
      : null;
    const readyUavs = snapshot.aircraft.filter((a) => a.status === 'READY');

    return (
      <aside className="inspector-pane" aria-label="Foundry Object View: Transport Mission">
        <div className="inspector-header">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 3 }}>
              <span className="badge badge-purple">TransportMission</span>
              <span className={`badge ${statusBadgeClass(msn.priority)}`}>{msn.priority}</span>
              <span className={`badge ${statusBadgeClass(msn.status)}`}>{msn.status}</span>
            </div>
            <div style={{ fontSize: 15, fontWeight: 700 }}>{msn.missionCode}</div>
            <div style={{ fontSize: 11.5, color: '#9ab0c9' }}>
              {msn.pickupAirfieldId} → {msn.deliveryAirfieldId} · {msn.requestedByUnit}
            </div>
          </div>
          <button type="button" className="btn btn-sm btn-icon" aria-label="Close inspector" onClick={onClose}>
            <X size={14} />
          </button>
        </div>

        <div className="inspector-body">
          <div className="panel-card">
            <h2 className="panel-card-title">Cargo Manifest & Delivery Method</h2>
            <div className="prop-grid">
              <div className="prop-item">
                <span className="prop-label">Category</span>
                <span className="prop-val">{msn.cargoCategory.replaceAll('_', ' ')}</span>
              </div>
              <div className="prop-item">
                <span className="prop-label">Weight / Volume</span>
                <span className="prop-val mono">
                  {msn.cargoWeightLbs.toLocaleString()} lb · {msn.jmicCount} JMIC
                </span>
              </div>
              <div className="prop-item" style={{ gridColumn: '1 / -1' }}>
                <span className="prop-label">Delivery Mode</span>
                <span className="badge badge-cyan" style={{ width: 'fit-content', marginTop: 2 }}>
                  {msn.deliveryMethod.replaceAll('_', ' ')}
                </span>
              </div>
              <div className="prop-item" style={{ gridColumn: '1 / -1' }}>
                <span className="prop-label">Manifest Description</span>
                <span style={{ fontSize: 12, color: '#cbd5e1' }}>{msn.cargoDescription}</span>
              </div>
            </div>

            <div style={{ marginTop: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 3 }}>
                <span>Execution Progress</span>
                <span className="mono">{msn.progressPct}%</span>
              </div>
              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${msn.progressPct}%` }} />
              </div>
            </div>
          </div>

          {msn.status === 'PLANNED' && readyUavs.length > 0 && (
            <div className="panel-card">
              <h2 className="panel-card-title">Foundry Action: Assign Ready MV250</h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {readyUavs.slice(0, 4).map((uav) => (
                  <button
                    key={uav.aircraftId}
                    type="button"
                    className="link-chip"
                    onClick={() => onAssignAircraft(msn.missionId, uav.aircraftId)}
                  >
                    <span>
                      Assign <strong>{uav.callsign}</strong> (at {uav.currentAirfieldId} · {Math.round(uav.fuelLbs)} lb JP-8)
                    </span>
                    <span className="badge badge-green">DISPATCH</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="panel-card">
            <h2 className="panel-card-title">Linked Ontology Objects</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {ac && (
                <button
                  type="button"
                  className="link-chip"
                  onClick={() => onSelect({ kind: 'aircraft', id: ac.aircraftId })}
                >
                  <span><Plane size={13} style={{ verticalAlign: -2, marginRight: 6 }} /><strong>{ac.callsign}</strong> ({ac.status})</span>
                  <ArrowRight size={13} />
                </button>
              )}
              {fp && (
                <button
                  type="button"
                  className="link-chip"
                  onClick={() => onSelect({ kind: 'flightplan', id: fp.flightPlanId })}
                >
                  <span><Route size={13} style={{ verticalAlign: -2, marginRight: 6 }} /><strong>{fp.flightPlanId}</strong> ({fp.totalDistanceNm} nm)</span>
                  <ArrowRight size={13} />
                </button>
              )}
              <button
                type="button"
                className="link-chip"
                onClick={() => onSelect({ kind: 'airfield', id: msn.pickupAirfieldId })}
              >
                <span>Pickup Hub: <strong>{msn.pickupAirfieldId}</strong></span>
                <ArrowRight size={13} />
              </button>
              <button
                type="button"
                className="link-chip"
                onClick={() => onSelect({ kind: 'airfield', id: msn.deliveryAirfieldId })}
              >
                <span>Delivery Site: <strong>{msn.deliveryAirfieldId}</strong></span>
                <ArrowRight size={13} />
              </button>
            </div>
          </div>
        </div>
      </aside>
    );
  }

  // FlightPlan Inspector
  const fp = snapshot.flightPlans.find((f) => f.flightPlanId === selected.id);
  if (!fp) return null;

  return (
    <aside className="inspector-pane" aria-label="Foundry Object View: Flight Plan">
      <div className="inspector-header">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 3 }}>
            <span className="badge badge-purple">FlightPlan</span>
            <span className={`badge ${statusBadgeClass(fp.approvalStatus)}`}>{fp.approvalStatus}</span>
          </div>
          <div style={{ fontSize: 15, fontWeight: 700 }}>{fp.flightPlanId}</div>
          <div style={{ fontSize: 11.5, color: '#9ab0c9' }}>
            {fp.originAirfieldId} → {fp.destinationAirfieldId} · {fp.routeType.replaceAll('_', ' ')}
          </div>
        </div>
        <button type="button" className="btn btn-sm btn-icon" aria-label="Close inspector" onClick={onClose}>
          <X size={14} />
        </button>
      </div>

      <div className="inspector-body">
        <div className="panel-card">
          <h2 className="panel-card-title">Route & MV250 Envelope Validation</h2>
          <div className="prop-grid">
            <div className="prop-item">
              <span className="prop-label">Distance / ETE</span>
              <span className="prop-val mono">{fp.totalDistanceNm} nm · {fp.estimatedFlightTimeMin} min</span>
            </div>
            <div className="prop-item">
              <span className="prop-label">Cruise Alt / Speed</span>
              <span className="prop-val mono">{fp.cruiseAltitudeFt.toLocaleString()} ft · {fp.cruiseSpeedKts} kt</span>
            </div>
            <div className="prop-item">
              <span className="prop-label">Est. Fuel Burn / Res</span>
              <span className="prop-val mono">{fp.estimatedFuelBurnLbs} / {fp.fuelReserveLbs} lb</span>
            </div>
            <div className="prop-item">
              <span className="prop-label">Weather Risk</span>
              <span className={`badge ${fp.weatherHazardRisk === 'HIGH' ? 'badge-red' : fp.weatherHazardRisk === 'MODERATE' ? 'badge-amber' : 'badge-green'}`}>
                {fp.weatherHazardRisk}
              </span>
            </div>
          </div>
          <div style={{ marginTop: 8 }}>
            <span className="badge badge-cyan">{fp.rangeEnvelopeStatus.replaceAll('_', ' ')}</span>
          </div>
        </div>

        <div className="panel-card">
          <h2 className="panel-card-title">Re-Route Flight Plan Action</h2>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-sm btn-purple"
              onClick={() => onReroute(fp.flightPlanId, 'WEATHER_AVOIDANCE_CORRIDOR', 11000)}
            >
              WX Avoidance (FL110)
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => onReroute(fp.flightPlanId, 'COASTAL_LOW_LEVEL', 4500)}
            >
              Coastal Low (FL045)
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => onReroute(fp.flightPlanId, 'HIGH_ALTITUDE_FERRY', 16000)}
            >
              High Alt (FL160)
            </button>
          </div>
        </div>

        <div className="panel-card">
          <h2 className="panel-card-title">Ordered Waypoints ({fp.waypoints.length})</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {fp.waypoints.map((wp) => (
              <div
                key={wp.seq}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '6px 8px',
                  borderRadius: 4,
                  background: '#0d141e',
                  border: '1px solid #243347',
                  fontSize: 11,
                }}
              >
                <div>
                  <strong className="mono">WP{wp.seq} {wp.name}</strong>
                  <div className="mono" style={{ color: '#768ba3', fontSize: 10 }}>
                    {wp.lat.toFixed(3)}°N, {wp.lon.toFixed(3)}°E · {wp.action}
                  </div>
                </div>
                <div className="mono" style={{ textAlign: 'right' }}>
                  <div>{wp.altitudeFt.toLocaleString()} ft</div>
                  <div style={{ color: '#768ba3', fontSize: 10 }}>{wp.speedKts} kts</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="panel-card">
          <h2 className="panel-card-title">Linked Mission & Aircraft</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <button
              type="button"
              className="link-chip"
              onClick={() => onSelect({ kind: 'mission', id: fp.missionId })}
            >
              <span><Radio size={13} style={{ verticalAlign: -2, marginRight: 6 }} />Mission <strong>{fp.missionId}</strong></span>
              <ArrowRight size={13} />
            </button>
            {fp.aircraftId && (
              <button
                type="button"
                className="link-chip"
                onClick={() => onSelect({ kind: 'aircraft', id: fp.aircraftId! })}
              >
                <span><Plane size={13} style={{ verticalAlign: -2, marginRight: 6 }} />Aircraft <strong>{fp.aircraftId}</strong></span>
                <ArrowRight size={13} />
              </button>
            )}
          </div>
        </div>
      </div>
    </aside>
  );
}
