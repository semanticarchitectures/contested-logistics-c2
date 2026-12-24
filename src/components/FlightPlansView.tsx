import { Route } from 'lucide-react';
import type { RouteType, TheaterSnapshot } from '@shared/types';
import type { SelectedEntity } from './TheaterMap';

interface FlightPlansViewProps {
  snapshot: TheaterSnapshot;
  selected: SelectedEntity;
  onSelect: (entity: SelectedEntity) => void;
  onReroute: (flightPlanId: string, routeType: RouteType, cruiseAltitudeFt: number) => void;
}

export function FlightPlansView({
  snapshot,
  selected,
  onSelect,
  onReroute,
}: FlightPlansViewProps) {
  return (
    <section className="view-container" aria-label="Flight Plans">
      <div className="view-header">
        <div>
          <h1 className="view-title">Autonomous Flight Plans ({snapshot.flightPlans.length})</h1>
          <p className="view-subtitle">
            Foundry Object Set `FlightPlan` · Waypoints, MV250 Payload-Range Validation & Typhoon Weather Risk
          </p>
        </div>
      </div>

      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th>Flight Plan</th>
              <th>Mission / UAV</th>
              <th>Origin → Dest</th>
              <th>Corridor Type</th>
              <th>Dist / ETE</th>
              <th>Cruise</th>
              <th>JP-8 Burn / Res</th>
              <th>Envelope</th>
              <th>WX Risk</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {snapshot.flightPlans.map((fp) => {
              const isSel = selected?.kind === 'flightplan' && selected.id === fp.flightPlanId;
              return (
                <tr
                  key={fp.flightPlanId}
                  className={isSel ? 'selected' : undefined}
                  onClick={() => onSelect({ kind: 'flightplan', id: fp.flightPlanId })}
                >
                  <td>
                    <div className="mono" style={{ fontWeight: 700 }}>{fp.flightPlanId}</div>
                    <span
                      className={`badge ${
                        fp.approvalStatus === 'ACTIVE'
                          ? 'badge-cyan'
                          : fp.approvalStatus === 'DIVERTED'
                          ? 'badge-red'
                          : fp.approvalStatus === 'COMPLETED'
                          ? 'badge-green'
                          : 'badge-slate'
                      }`}
                    >
                      {fp.approvalStatus}
                    </span>
                  </td>
                  <td className="mono">
                    <div>{fp.missionId}</div>
                    <div style={{ fontSize: 10.5, color: '#9ab0c9' }}>
                      {fp.aircraftId ?? 'Unassigned'}
                    </div>
                  </td>
                  <td className="mono" style={{ fontWeight: 600 }}>
                    {fp.originAirfieldId} → {fp.destinationAirfieldId}
                  </td>
                  <td>
                    <span className="badge badge-purple">{fp.routeType.replaceAll('_', ' ')}</span>
                  </td>
                  <td className="mono">
                    {fp.totalDistanceNm} nm · {fp.estimatedFlightTimeMin}m
                  </td>
                  <td className="mono">
                    FL{Math.round(fp.cruiseAltitudeFt / 100)} · {fp.cruiseSpeedKts} kt
                  </td>
                  <td className="mono">
                    {fp.estimatedFuelBurnLbs} / {fp.fuelReserveLbs} lb
                  </td>
                  <td>
                    <span
                      className={`badge ${
                        fp.rangeEnvelopeStatus === 'EXCEEDS_ENVELOPE'
                          ? 'badge-red'
                          : fp.rangeEnvelopeStatus === 'WITHIN_TACTICAL_250NM'
                          ? 'badge-green'
                          : 'badge-cyan'
                      }`}
                    >
                      {fp.rangeEnvelopeStatus.replaceAll('_', ' ')}
                    </span>
                  </td>
                  <td>
                    <span
                      className={`badge ${
                        fp.weatherHazardRisk === 'HIGH'
                          ? 'badge-red'
                          : fp.weatherHazardRisk === 'MODERATE'
                          ? 'badge-amber'
                          : 'badge-green'
                      }`}
                    >
                      {fp.weatherHazardRisk}
                    </span>
                  </td>
                  <td onClick={(e) => e.stopPropagation()}>
                    {fp.approvalStatus !== 'COMPLETED' && (
                      <button
                        type="button"
                        className="btn btn-sm btn-purple"
                        onClick={() =>
                          onReroute(fp.flightPlanId, 'WEATHER_AVOIDANCE_CORRIDOR', 11500)
                        }
                      >
                        <Route size={12} aria-hidden="true" />
                        WX Avoid
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
