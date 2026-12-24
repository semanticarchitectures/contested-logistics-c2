import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { AlertTriangle, CheckCircle2, X } from 'lucide-react';
import {
  buildFlightPlanRoute,
  evaluateRangeEnvelope,
} from '@shared/mv250Specs';
import type {
  CargoCategory,
  CreateTransportMissionParams,
  DeliveryMethod,
  MissionPriority,
  RouteType,
  TheaterSnapshot,
} from '@shared/types';

interface MissionPlannerDialogProps {
  open: boolean;
  snapshot: TheaterSnapshot;
  preset?: { pickupId?: string; deliveryId?: string } | null;
  onClose: () => void;
  onSubmit: (params: CreateTransportMissionParams) => Promise<unknown>;
}

export function MissionPlannerDialog({
  open,
  snapshot,
  preset,
  onClose,
  onSubmit,
}: MissionPlannerDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  const [pickupId, setPickupId] = useState('RPLK');
  const [deliveryId, setDeliveryId] = useState('RPUR');
  const [cargoCategory, setCargoCategory] = useState<CargoCategory>('MEDICAL_TRAUMA');
  const [cargoDescription, setCargoDescription] = useState('Trauma surgical kits, IV fluids & blood cold-chain');
  const [cargoWeightLbs, setCargoWeightLbs] = useState(1450);
  const [jmicCount, setJmicCount] = useState(2);
  const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethod>('VTOL_LAND_UNLOAD');
  const [priority, setPriority] = useState<MissionPriority>('FLASH');
  const [routeType, setRouteType] = useState<RouteType>('WEATHER_AVOIDANCE_CORRIDOR');
  const [assignedAircraftId, setAssignedAircraftId] = useState('');
  const [requiresColdChain, setRequiresColdChain] = useState(true);
  const [requiresOffboardPower, setRequiresOffboardPower] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (preset?.pickupId) setPickupId(preset.pickupId);
    if (preset?.deliveryId) setDeliveryId(preset.deliveryId);
  }, [preset]);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open && !dlg.open) {
      dlg.showModal();
    } else if (!open && dlg.open) {
      dlg.close();
    }
  }, [open]);

  const pickupAf = snapshot.airfields.find((a) => a.airfieldId === pickupId);
  const deliveryAf = snapshot.airfields.find((a) => a.airfieldId === deliveryId);
  const readyAircraft = snapshot.aircraft.filter((a) => a.status === 'READY');

  // Auto-guard CTOL into VTOL-only austere LZs
  useEffect(() => {
    if (
      deliveryAf &&
      deliveryAf.runwayStatus !== 'OPEN' &&
      deliveryMethod === 'CTOL_RUNWAY_UNLOAD'
    ) {
      setDeliveryMethod('VTOL_LAND_UNLOAD');
    }
  }, [deliveryAf, deliveryMethod]);

  const preview = useMemo(() => {
    if (!pickupAf || !deliveryAf || pickupAf.airfieldId === deliveryAf.airfieldId) {
      return null;
    }
    const route = buildFlightPlanRoute({
      origin: pickupAf,
      destination: deliveryAf,
      routeType,
      payloadLbs: cargoWeightLbs,
      deliveryMethod,
      hazards: snapshot.weatherHazards,
    });
    const env = evaluateRangeEnvelope(route.totalDistanceNm, cargoWeightLbs);
    const runwayBlocked =
      deliveryMethod === 'CTOL_RUNWAY_UNLOAD' && deliveryAf.runwayStatus !== 'OPEN';
    return { route, env, runwayBlocked };
  }, [pickupAf, deliveryAf, routeType, cargoWeightLbs, deliveryMethod, snapshot.weatherHazards]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!preview || !preview.env.feasible || preview.runwayBlocked) return;
    setSubmitting(true);
    try {
      await onSubmit({
        pickupAirfieldId: pickupId,
        deliveryAirfieldId: deliveryId,
        cargoCategory,
        cargoDescription,
        cargoWeightLbs,
        jmicCount,
        deliveryMethod,
        priority,
        routeType,
        assignedAircraftId: assignedAircraftId || null,
        requiresColdChain,
        requiresOffboardPower,
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="c2-dialog"
      aria-labelledby="mission-dialog-title"
      {...({ closedby: 'any' } as Record<string, string>)}
      onClose={onClose}
    >
      <div className="dialog-head">
        <h1 id="mission-dialog-title">Plan Transport Mission & MV250 Flight Plan</h1>
        <button type="button" className="btn btn-sm btn-icon" aria-label="Close dialog" onClick={onClose}>
          <X size={14} />
        </button>
      </div>

      <form onSubmit={handleSubmit}>
        <div className="dialog-content">
          <div className="form-grid">
            <div className="field">
              <label htmlFor="mp-pickup">Pickup Supply Hub</label>
              <select
                id="mp-pickup"
                className="select"
                value={pickupId}
                onChange={(e) => setPickupId(e.target.value)}
                autoFocus
              >
                {snapshot.airfields
                  .filter((a) => a.role === 'SOUTHERN_SUPPLY_HUB' || a.role === 'STAGING_HUB')
                  .map((a) => (
                    <option key={a.airfieldId} value={a.airfieldId}>
                      {a.airfieldId} — {a.name} ({Math.round(a.cargoStockLbs / 1000)}k lb stock)
                    </option>
                  ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="mp-delivery">Delivery Site / Austere LZ</label>
              <select
                id="mp-delivery"
                className="select"
                value={deliveryId}
                onChange={(e) => setDeliveryId(e.target.value)}
              >
                {snapshot.airfields.map((a) => (
                  <option key={a.airfieldId} value={a.airfieldId}>
                    {a.airfieldId} — {a.name} ({a.runwayStatus})
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="mp-cat">Cargo Category</label>
              <select
                id="mp-cat"
                className="select"
                value={cargoCategory}
                onChange={(e) => setCargoCategory(e.target.value as CargoCategory)}
              >
                <option value="MEDICAL_TRAUMA">MEDICAL_TRAUMA</option>
                <option value="CLEAN_WATER">CLEAN_WATER</option>
                <option value="FOOD_MRE">FOOD_MRE</option>
                <option value="GENERATOR_POWER">GENERATOR_POWER</option>
                <option value="COMMS_STARLINK">COMMS_STARLINK</option>
                <option value="SHELTER_TARPS">SHELTER_TARPS</option>
                <option value="FUEL_BLADDER">FUEL_BLADDER</option>
              </select>
            </div>

            <div className="field">
              <label htmlFor="mp-method">Delivery Method</label>
              <select
                id="mp-method"
                className="select"
                value={deliveryMethod}
                onChange={(e) => setDeliveryMethod(e.target.value as DeliveryMethod)}
              >
                <option value="VTOL_LAND_UNLOAD">VTOL_LAND_UNLOAD (Pad / Road / Plaza)</option>
                <option
                  value="CTOL_RUNWAY_UNLOAD"
                  disabled={deliveryAf?.runwayStatus !== 'OPEN'}
                >
                  CTOL_RUNWAY_UNLOAD (Open Runway Only)
                </option>
                <option value="SLING_LOAD_RELEASE">SLING_LOAD_RELEASE (Austere / Mountain)</option>
                <option value="LOW_ALTITUDE_AIRDROP">LOW_ALTITUDE_AIRDROP (Flooded / Cut-Off)</option>
                <option value="HOVER_POWER_SUPPORT">HOVER_POWER_SUPPORT (1 MW Ground Power)</option>
              </select>
            </div>

            <div className="field">
              <label htmlFor="mp-weight">Payload Weight (1 – 2,000 lbs)</label>
              <input
                id="mp-weight"
                type="number"
                className="input mono"
                min={50}
                max={2000}
                step={50}
                value={cargoWeightLbs}
                onChange={(e) => setCargoWeightLbs(Number(e.target.value))}
                required
              />
            </div>

            <div className="field">
              <label htmlFor="mp-jmic">JMIC Containers (0 – 3 / 250 cu ft)</label>
              <select
                id="mp-jmic"
                className="select mono"
                value={jmicCount}
                onChange={(e) => setJmicCount(Number(e.target.value))}
              >
                <option value={1}>1 JMIC (~85 cu ft)</option>
                <option value={2}>2 JMIC (~170 cu ft)</option>
                <option value={3}>3 JMIC (Full 250 cu ft cabin)</option>
              </select>
            </div>

            <div className="field">
              <label htmlFor="mp-route">Flight Plan Corridor</label>
              <select
                id="mp-route"
                className="select"
                value={routeType}
                onChange={(e) => setRouteType(e.target.value as RouteType)}
              >
                <option value="WEATHER_AVOIDANCE_CORRIDOR">WEATHER_AVOIDANCE_CORRIDOR (FL110)</option>
                <option value="DIRECT_VTOL">DIRECT_VTOL (FL085)</option>
                <option value="COASTAL_LOW_LEVEL">COASTAL_LOW_LEVEL (FL045)</option>
                <option value="HIGH_ALTITUDE_FERRY">HIGH_ALTITUDE_FERRY (FL160)</option>
              </select>
            </div>

            <div className="field">
              <label htmlFor="mp-prio">Priority & Aircraft Assignment</label>
              <div style={{ display: 'flex', gap: 6 }}>
                <select
                  id="mp-prio"
                  className="select"
                  style={{ width: '42%' }}
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as MissionPriority)}
                >
                  <option value="FLASH">FLASH</option>
                  <option value="IMMEDIATE">IMMEDIATE</option>
                  <option value="PRIORITY">PRIORITY</option>
                  <option value="ROUTINE">ROUTINE</option>
                </select>
                <select
                  aria-label="Assign ready aircraft"
                  className="select"
                  style={{ width: '58%' }}
                  value={assignedAircraftId}
                  onChange={(e) => setAssignedAircraftId(e.target.value)}
                >
                  <option value="">Leave PLANNED</option>
                  {readyAircraft.map((a) => (
                    <option key={a.aircraftId} value={a.aircraftId}>
                      {a.callsign} ({a.currentAirfieldId})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="field">
            <label htmlFor="mp-desc">Cargo Manifest Details</label>
            <input
              id="mp-desc"
              type="text"
              className="input"
              value={cargoDescription}
              onChange={(e) => setCargoDescription(e.target.value)}
              required
            />
          </div>

          <div style={{ display: 'flex', gap: 16, fontSize: 12 }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={requiresColdChain}
                onChange={(e) => setRequiresColdChain(e.target.checked)}
              />
              Requires Medical Cold-Chain
            </label>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={requiresOffboardPower}
                onChange={(e) => setRequiresOffboardPower(e.target.checked)}
              />
              Export 1.0 MW Ground Power at LZ
            </label>
          </div>

          {preview && (
            <div
              className="panel-card"
              style={{
                borderColor:
                  preview.env.feasible && !preview.runwayBlocked
                    ? 'rgba(34, 197, 94, 0.45)'
                    : 'rgba(239, 68, 68, 0.6)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6, fontWeight: 600, fontSize: 12 }}>
                {preview.env.feasible && !preview.runwayBlocked ? (
                  <>
                    <CheckCircle2 size={15} color="#22c55e" aria-hidden="true" />
                    <span style={{ color: '#86efac' }}>
                      Foundry Envelope Validation PASSED — {preview.route.rangeEnvelopeStatus.replaceAll('_', ' ')}
                    </span>
                  </>
                ) : (
                  <>
                    <AlertTriangle size={15} color="#ef4444" aria-hidden="true" />
                    <span style={{ color: '#fca5a5' }}>
                      {preview.runwayBlocked
                        ? `Runway at ${deliveryId} is ${deliveryAf?.runwayStatus} — select VTOL, Sling, or Airdrop.`
                        : `Exceeds MV250 Payload-Range Envelope (${preview.route.totalDistanceNm} nm > ${Math.round(preview.env.maxAllowedNm)} nm max @ ${cargoWeightLbs} lb). Reduce payload <= 1,000 lb or stage via Clark/Bicol.`}
                    </span>
                  </>
                )}
              </div>
              <div className="prop-grid mono" style={{ fontSize: 11.5 }}>
                <div>Route Distance: <strong>{preview.route.totalDistanceNm} nm</strong> (Max {Math.round(preview.env.maxAllowedNm)} nm)</div>
                <div>Est. Flight Time: <strong>{preview.route.estimatedFlightTimeMin} min</strong> @ {preview.route.cruiseSpeedKts} kts</div>
                <div>JP-8 Burn / Reserve: <strong>{preview.route.estimatedFuelBurnLbs} / {preview.route.fuelReserveLbs} lb</strong></div>
                <div>Weather Risk: <strong>{preview.route.weatherHazardRisk}</strong> ({preview.route.waypoints.length} waypoints)</div>
              </div>
            </div>
          )}
        </div>

        <div className="dialog-footer">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={submitting || !preview || !preview.env.feasible || preview.runwayBlocked}
          >
            {submitting ? 'Applying Foundry Action...' : 'Create Mission & Flight Plan'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
