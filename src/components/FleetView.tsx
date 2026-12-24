import { useMemo, useState } from 'react';
import { AlertTriangle, Compass, Zap } from 'lucide-react';
import type { AircraftStatus, TheaterSnapshot } from '@shared/types';
import type { SelectedEntity } from './TheaterMap';

interface FleetViewProps {
  snapshot: TheaterSnapshot;
  selected: SelectedEntity;
  onSelect: (entity: SelectedEntity) => void;
  onFocusOnMap: (lat: number, lon: number) => void;
  onOpenDivert: (aircraftId: string) => void;
}

const STATUSES: Array<'ALL' | AircraftStatus> = [
  'ALL',
  'IN_FLIGHT',
  'EMERGENCY',
  'READY',
  'LOADING',
  'UNLOADING',
  'REFUELING',
  'MAINTENANCE',
];

function statusClass(s: AircraftStatus): string {
  switch (s) {
    case 'EMERGENCY':
      return 'badge-red';
    case 'IN_FLIGHT':
      return 'badge-cyan';
    case 'READY':
      return 'badge-green';
    case 'LOADING':
    case 'UNLOADING':
      return 'badge-purple';
    case 'REFUELING':
      return 'badge-amber';
    default:
      return 'badge-slate';
  }
}

export function FleetView({
  snapshot,
  selected,
  onSelect,
  onFocusOnMap,
  onOpenDivert,
}: FleetViewProps) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | AircraftStatus>('ALL');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return snapshot.aircraft.filter((ac) => {
      if (statusFilter !== 'ALL' && ac.status !== statusFilter) return false;
      if (!q) return true;
      return (
        ac.callsign.toLowerCase().includes(q) ||
        ac.aircraftId.toLowerCase().includes(q) ||
        ac.squadron.toLowerCase().includes(q) ||
        (ac.assignedMissionId ?? '').toLowerCase().includes(q) ||
        (ac.currentAirfieldId ?? '').toLowerCase().includes(q)
      );
    });
  }, [snapshot.aircraft, query, statusFilter]);

  return (
    <section className="view-container" aria-label="BETA MV250 Fleet Table">
      <div className="view-header">
        <div>
          <h1 className="view-title">BETA Technologies MV250 Fleet (50 Aircraft)</h1>
          <p className="view-subtitle">
            Live Foundry Object Set `Mv250Aircraft` · Series Hybrid-Electric VTOL · Sikorsky MATRIX™ Autonomy
          </p>
        </div>

        <div className="filter-bar">
          <input
            type="search"
            className="input"
            style={{ width: 220 }}
            placeholder="Search callsign, tail, mission..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search MV250 fleet"
          />
          <select
            className="select"
            style={{ width: 155 }}
            aria-label="Filter by aircraft status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | AircraftStatus)}
          >
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s === 'ALL' ? 'All Statuses (50)' : s}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th>Callsign / Tail</th>
              <th>Status</th>
              <th>Detachment / Base</th>
              <th>Mission</th>
              <th>Alt / GS / Hdg</th>
              <th>Payload / JMIC</th>
              <th>JP-8 Fuel</th>
              <th>Batt SOC</th>
              <th>Delivered</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((ac) => {
              const isSel = selected?.kind === 'aircraft' && selected.id === ac.aircraftId;
              const fuelPct = Math.round((ac.fuelLbs / ac.maxFuelLbs) * 100);
              return (
                <tr
                  key={ac.aircraftId}
                  className={isSel ? 'selected' : undefined}
                  onClick={() => onSelect({ kind: 'aircraft', id: ac.aircraftId })}
                >
                  <td>
                    <div style={{ fontWeight: 600 }}>{ac.callsign}</div>
                    <div className="mono" style={{ fontSize: 10.5, color: '#768ba3' }}>
                      {ac.aircraftId}
                      {ac.offboardPowerActive && (
                        <span style={{ color: '#fcd34d', marginLeft: 6 }}>
                          <Zap size={10} style={{ verticalAlign: -1 }} /> 1MW PWR
                        </span>
                      )}
                    </div>
                  </td>
                  <td>
                    <span className={`badge ${statusClass(ac.status)}`}>
                      {ac.status === 'EMERGENCY' && <AlertTriangle size={11} aria-hidden="true" />}
                      {ac.status}
                    </span>
                  </td>
                  <td>
                    <div>{ac.squadron}</div>
                    <div className="mono" style={{ fontSize: 10.5, color: '#768ba3' }}>
                      {ac.currentAirfieldId ? `At ${ac.currentAirfieldId}` : `Home ${ac.homeAirfieldId}`}
                    </div>
                  </td>
                  <td className="mono">
                    {ac.assignedMissionId ? (
                      <span style={{ color: '#38bdf8' }}>{ac.assignedMissionId}</span>
                    ) : (
                      <span style={{ color: '#768ba3' }}>—</span>
                    )}
                  </td>
                  <td className="mono">
                    {ac.altitudeFt.toLocaleString()} ft · {ac.groundSpeedKts} kt · {ac.headingDeg}°
                  </td>
                  <td className="mono">
                    {ac.payloadLbs.toLocaleString()} lb ({ac.jmicLoaded} JMIC)
                  </td>
                  <td className="mono" style={{ color: fuelPct < 25 ? '#f87171' : fuelPct < 45 ? '#fcd34d' : '#86efac' }}>
                    {Math.round(ac.fuelLbs)} lb ({fuelPct}%)
                  </td>
                  <td className="mono">{ac.batterySocPct.toFixed(0)}%</td>
                  <td className="mono">{ac.totalCargoDeliveredLbs.toLocaleString()} lb</td>
                  <td onClick={(e) => e.stopPropagation()}>
                    <div style={{ display: 'flex', gap: 5 }}>
                      <button
                        type="button"
                        className="btn btn-sm btn-icon"
                        title="Locate on Theater Map"
                        aria-label={`Locate ${ac.callsign} on map`}
                        onClick={() => onFocusOnMap(ac.latitude, ac.longitude)}
                      >
                        <Compass size={13} />
                      </button>
                      {(ac.status === 'IN_FLIGHT' || ac.status === 'EMERGENCY') && (
                        <button
                          type="button"
                          className="btn btn-sm btn-danger"
                          onClick={() => onOpenDivert(ac.aircraftId)}
                        >
                          Divert
                        </button>
                      )}
                    </div>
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
