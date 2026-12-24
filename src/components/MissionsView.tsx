import { useMemo, useState } from 'react';
import { Plus, Snowflake, Zap } from 'lucide-react';
import type { MissionStatus, TheaterSnapshot } from '@shared/types';
import type { SelectedEntity } from './TheaterMap';

interface MissionsViewProps {
  snapshot: TheaterSnapshot;
  selected: SelectedEntity;
  onSelect: (entity: SelectedEntity) => void;
  onOpenNewMission: () => void;
  onAssignAircraft: (missionId: string, aircraftId: string) => void;
}

export function MissionsView({
  snapshot,
  selected,
  onSelect,
  onOpenNewMission,
  onAssignAircraft,
}: MissionsViewProps) {
  const [statusFilter, setStatusFilter] = useState<'ALL' | MissionStatus>('ALL');
  const [query, setQuery] = useState('');

  const readyAircraft = useMemo(
    () => snapshot.aircraft.filter((a) => a.status === 'READY'),
    [snapshot.aircraft]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return snapshot.missions.filter((m) => {
      if (statusFilter !== 'ALL' && m.status !== statusFilter) return false;
      if (!q) return true;
      return (
        m.missionCode.toLowerCase().includes(q) ||
        m.pickupAirfieldId.toLowerCase().includes(q) ||
        m.deliveryAirfieldId.toLowerCase().includes(q) ||
        m.cargoCategory.toLowerCase().includes(q) ||
        m.cargoDescription.toLowerCase().includes(q) ||
        (m.assignedAircraftId ?? '').toLowerCase().includes(q)
      );
    });
  }, [snapshot.missions, statusFilter, query]);

  return (
    <section className="view-container" aria-label="Transport Missions">
      <div className="view-header">
        <div>
          <h1 className="view-title">Transport Missions ({snapshot.missions.length})</h1>
          <p className="view-subtitle">
            Foundry Object Set `TransportMission` · Defines pickup hub, Luzon delivery LZ, cargo manifest & delivery method
          </p>
        </div>

        <div className="filter-bar">
          <input
            type="search"
            className="input"
            style={{ width: 210 }}
            placeholder="Search mission, ICAO, cargo..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search transport missions"
          />
          <select
            className="select"
            style={{ width: 155 }}
            aria-label="Filter by mission status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | MissionStatus)}
          >
            <option value="ALL">All Statuses</option>
            <option value="PLANNED">PLANNED</option>
            <option value="EN_ROUTE_PICKUP">EN_ROUTE_PICKUP</option>
            <option value="LOADING">LOADING</option>
            <option value="IN_TRANSIT">IN_TRANSIT</option>
            <option value="DELIVERING">DELIVERING</option>
            <option value="COMPLETED">COMPLETED</option>
            <option value="DIVERTED">DIVERTED</option>
          </select>
          <button type="button" className="btn btn-primary" onClick={onOpenNewMission}>
            <Plus size={14} aria-hidden="true" />
            Plan Mission
          </button>
        </div>
      </div>

      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th>Mission</th>
              <th>Priority</th>
              <th>Status</th>
              <th>Route (Pickup → Delivery)</th>
              <th>Cargo Manifest</th>
              <th>Delivery Method</th>
              <th>Assigned MV250</th>
              <th>Progress</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((m) => {
              const isSel = selected?.kind === 'mission' && selected.id === m.missionId;
              return (
                <tr
                  key={m.missionId}
                  className={isSel ? 'selected' : undefined}
                  onClick={() => onSelect({ kind: 'mission', id: m.missionId })}
                >
                  <td>
                    <div className="mono" style={{ fontWeight: 600 }}>{m.missionCode}</div>
                    <div style={{ fontSize: 10.5, color: '#768ba3' }}>{m.requestedByUnit}</div>
                  </td>
                  <td>
                    <span
                      className={`badge ${
                        m.priority === 'FLASH'
                          ? 'badge-red'
                          : m.priority === 'IMMEDIATE'
                          ? 'badge-amber'
                          : m.priority === 'PRIORITY'
                          ? 'badge-cyan'
                          : 'badge-slate'
                      }`}
                    >
                      {m.priority}
                    </span>
                  </td>
                  <td>
                    <span
                      className={`badge ${
                        m.status === 'COMPLETED'
                          ? 'badge-green'
                          : m.status === 'DIVERTED'
                          ? 'badge-red'
                          : m.status === 'IN_TRANSIT'
                          ? 'badge-cyan'
                          : m.status === 'PLANNED'
                          ? 'badge-slate'
                          : 'badge-purple'
                      }`}
                    >
                      {m.status}
                    </span>
                  </td>
                  <td className="mono" style={{ fontWeight: 600 }}>
                    {m.pickupAirfieldId} → {m.deliveryAirfieldId}
                  </td>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                      <strong>{m.cargoCategory.replaceAll('_', ' ')}</strong>
                      {m.requiresColdChain && <Snowflake size={12} color="#38bdf8" aria-label="Cold chain" />}
                      {m.requiresOffboardPower && <Zap size={12} color="#f59e0b" aria-label="Offboard power" />}
                    </div>
                    <div className="mono" style={{ fontSize: 10.5, color: '#9ab0c9' }}>
                      {m.cargoWeightLbs.toLocaleString()} lb · {m.jmicCount} JMIC
                    </div>
                  </td>
                  <td>
                    <span className="badge badge-cyan">{m.deliveryMethod.replaceAll('_', ' ')}</span>
                  </td>
                  <td onClick={(e) => e.stopPropagation()}>
                    {m.assignedAircraftId ? (
                      <span className="mono" style={{ color: '#86efac' }}>
                        {m.assignedAircraftId}
                      </span>
                    ) : readyAircraft.length > 0 ? (
                      <select
                        className="select"
                        style={{ padding: '3px 6px', fontSize: 11, width: 126 }}
                        aria-label={`Assign aircraft to ${m.missionCode}`}
                        defaultValue=""
                        onChange={(e) => {
                          if (e.target.value) onAssignAircraft(m.missionId, e.target.value);
                        }}
                      >
                        <option value="">Assign UAV...</option>
                        {readyAircraft.map((u) => (
                          <option key={u.aircraftId} value={u.aircraftId}>
                            {u.aircraftId} ({u.currentAirfieldId})
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span style={{ color: '#768ba3', fontSize: 11 }}>No READY UAV</span>
                    )}
                  </td>
                  <td style={{ minWidth: 110 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <div className="progress-track" style={{ flex: 1 }}>
                        <div
                          className="progress-fill"
                          style={{
                            width: `${m.progressPct}%`,
                            background: m.status === 'COMPLETED' ? '#22c55e' : '#38bdf8',
                          }}
                        />
                      </div>
                      <span className="mono" style={{ fontSize: 11, width: 32, textAlign: 'right' }}>
                        {m.progressPct}%
                      </span>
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
