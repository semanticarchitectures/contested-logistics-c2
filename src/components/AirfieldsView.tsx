import { useMemo, useState } from 'react';
import { Compass, Plus } from 'lucide-react';
import type { AirfieldRole, TheaterSnapshot } from '@shared/types';
import type { SelectedEntity } from './TheaterMap';

interface AirfieldsViewProps {
  snapshot: TheaterSnapshot;
  selected: SelectedEntity;
  onSelect: (entity: SelectedEntity) => void;
  onFocusOnMap: (lat: number, lon: number) => void;
  onOpenNewMission: (preset: { pickupId?: string; deliveryId?: string }) => void;
}

export function AirfieldsView({
  snapshot,
  selected,
  onSelect,
  onFocusOnMap,
  onOpenNewMission,
}: AirfieldsViewProps) {
  const [roleFilter, setRoleFilter] = useState<'ALL' | AirfieldRole>('ALL');

  const filtered = useMemo(
    () =>
      snapshot.airfields.filter((a) => roleFilter === 'ALL' || a.role === roleFilter),
    [snapshot.airfields, roleFilter]
  );

  return (
    <section className="view-container" aria-label="Theater Airfields and Landing Zones">
      <div className="view-header">
        <div>
          <h1 className="view-title">Philippine Theater Airfields & Austere VTOL LZs (18 Sites)</h1>
          <p className="view-subtitle">
            Southern Supply Hubs (Visayas/Palawan/Bicol) feeding Central Luzon Staging & Typhoon-Impacted Northern Luzon Relief Zones
          </p>
        </div>
        <div className="filter-bar">
          <select
            className="select"
            style={{ width: 220 }}
            aria-label="Filter by airfield role"
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value as 'ALL' | AirfieldRole)}
          >
            <option value="ALL">All Theater Sites (18)</option>
            <option value="SOUTHERN_SUPPLY_HUB">Southern Supply Hubs (5)</option>
            <option value="STAGING_HUB">Central Luzon Staging Hubs (4)</option>
            <option value="DISASTER_RELIEF_AIRFIELD">Luzon Relief Airfields (7)</option>
            <option value="AUSTERE_VTOL_LZ">Austere VTOL LZs (2)</option>
          </select>
        </div>
      </div>

      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th>ICAO / LZ</th>
              <th>Role</th>
              <th>Runway / VTOL Pads</th>
              <th>Damage / Access / Power</th>
              <th>Weather</th>
              <th>JP-8 Reserve</th>
              <th>Cargo Stock</th>
              <th>Unmet Demand</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((af) => {
              const isSel = selected?.kind === 'airfield' && selected.id === af.airfieldId;
              const isSupply =
                af.role === 'SOUTHERN_SUPPLY_HUB' || af.role === 'STAGING_HUB';
              return (
                <tr
                  key={af.airfieldId}
                  className={isSel ? 'selected' : undefined}
                  onClick={() => onSelect({ kind: 'airfield', id: af.airfieldId })}
                >
                  <td>
                    <div className="mono" style={{ fontWeight: 700 }}>{af.airfieldId}</div>
                    <div style={{ fontSize: 11, color: '#9ab0c9' }}>{af.name}</div>
                  </td>
                  <td>
                    <span
                      className={`badge ${
                        af.role === 'SOUTHERN_SUPPLY_HUB'
                          ? 'badge-green'
                          : af.role === 'STAGING_HUB'
                          ? 'badge-cyan'
                          : af.role === 'AUSTERE_VTOL_LZ'
                          ? 'badge-red'
                          : 'badge-amber'
                      }`}
                    >
                      {af.role.replaceAll('_', ' ')}
                    </span>
                  </td>
                  <td className="mono">
                    <div>
                      {af.runwayLengthFt > 0 ? `${af.runwayLengthFt.toLocaleString()} ft` : 'NO RWY'} ·{' '}
                      <span style={{ color: af.runwayStatus === 'OPEN' ? '#86efac' : '#fcd34d' }}>
                        {af.runwayStatus}
                      </span>
                    </div>
                    <div style={{ fontSize: 10.5, color: '#768ba3' }}>
                      VTOL Pads: {af.vtolPadsOccupied}/{af.vtolPadsTotal}
                    </div>
                  </td>
                  <td>
                    <span
                      className={`badge ${
                        af.typhoonDamageLevel === 'CATASTROPHIC'
                          ? 'badge-red'
                          : af.typhoonDamageLevel === 'SEVERE'
                          ? 'badge-amber'
                          : af.typhoonDamageLevel === 'NONE'
                          ? 'badge-green'
                          : 'badge-slate'
                      }`}
                    >
                      {af.typhoonDamageLevel}
                    </span>
                    <div style={{ fontSize: 10.5, color: '#9ab0c9', marginTop: 2 }}>
                      Roads: {af.roadAccessStatus} · Grid: {af.gridPowerStatus}
                    </div>
                  </td>
                  <td className="mono">
                    {af.windDirDeg}°/{af.windKts}kt · {af.visibilityNm}nm
                    <div style={{ fontSize: 10.5, color: '#768ba3' }}>Ceil {af.ceilingFt} ft</div>
                  </td>
                  <td className="mono">{af.jp8ReserveGal.toLocaleString()} gal</td>
                  <td className="mono" style={{ color: '#86efac' }}>
                    {af.cargoStockLbs.toLocaleString()} lb
                  </td>
                  <td
                    className="mono"
                    style={{
                      color: af.cargoDemandLbs > 0 ? '#fca5a5' : '#768ba3',
                      fontWeight: af.cargoDemandLbs > 0 ? 700 : 400,
                    }}
                  >
                    {af.cargoDemandLbs.toLocaleString()} lb
                  </td>
                  <td onClick={(e) => e.stopPropagation()}>
                    <div style={{ display: 'flex', gap: 5 }}>
                      <button
                        type="button"
                        className="btn btn-sm btn-icon"
                        title="Focus on Map"
                        aria-label={`Focus ${af.airfieldId} on map`}
                        onClick={() => onFocusOnMap(af.latitude, af.longitude)}
                      >
                        <Compass size={13} />
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        onClick={() =>
                          onOpenNewMission(
                            isSupply ? { pickupId: af.airfieldId } : { deliveryId: af.airfieldId }
                          )
                        }
                      >
                        <Plus size={12} aria-hidden="true" />
                        {isSupply ? 'Pickup' : 'Deliver'}
                      </button>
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
