import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { haversineDistanceNm } from '@shared/mv250Specs';
import type { DivertAircraftParams, TheaterSnapshot } from '@shared/types';

interface DivertAircraftDialogProps {
  aircraftId: string | null;
  snapshot: TheaterSnapshot;
  onClose: () => void;
  onSubmit: (params: DivertAircraftParams) => Promise<unknown>;
}

export function DivertAircraftDialog({
  aircraftId,
  snapshot,
  onClose,
  onSubmit,
}: DivertAircraftDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [alternateId, setAlternateId] = useState('RPLC');
  const [reason, setReason] = useState('Severe typhoon wind shear on Cordillera approach — diverting to alternate pad');
  const [submitting, setSubmitting] = useState(false);

  const ac = aircraftId ? snapshot.aircraft.find((a) => a.aircraftId === aircraftId) : null;

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (aircraftId && !dlg.open) {
      dlg.showModal();
    } else if (!aircraftId && dlg.open) {
      dlg.close();
    }
  }, [aircraftId]);

  const sortedAlternates = ac
    ? [...snapshot.airfields]
        .map((af) => ({
          af,
          distNm: Math.round(haversineDistanceNm(ac.latitude, ac.longitude, af.latitude, af.longitude)),
        }))
        .sort((a, b) => a.distNm - b.distNm)
    : [];

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!aircraftId) return;
    setSubmitting(true);
    try {
      await onSubmit({
        aircraftId,
        alternateAirfieldId: alternateId,
        reason: reason.trim() || 'C2 watch officer diversion directive',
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
      style={{ width: 'min(490px, 92vw)' }}
      aria-labelledby="divert-dialog-title"
      {...({ closedby: 'any' } as Record<string, string>)}
      onClose={onClose}
    >
      <div className="dialog-head">
        <h1 id="divert-dialog-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <AlertTriangle size={16} color="#ef4444" aria-hidden="true" />
          FLASH Divert Order — {ac?.callsign ?? aircraftId}
        </h1>
        <button type="button" className="btn btn-sm btn-icon" aria-label="Close dialog" onClick={onClose}>
          <X size={14} />
        </button>
      </div>

      <form onSubmit={handleSubmit}>
        <div className="dialog-content">
          {ac && (
            <div className="panel-card mono" style={{ fontSize: 11.5 }}>
              Position: {ac.latitude.toFixed(3)}°N, {ac.longitude.toFixed(3)}°E · Alt {ac.altitudeFt} ft · JP-8 {Math.round(ac.fuelLbs)} lb · Payload {ac.payloadLbs} lb
            </div>
          )}

          <div className="field">
            <label htmlFor="div-alt">Alternate Airfield / VTOL Pad (sorted by distance)</label>
            <select
              id="div-alt"
              className="select"
              value={alternateId}
              onChange={(e) => setAlternateId(e.target.value)}
              autoFocus
            >
              {sortedAlternates.map(({ af, distNm }) => (
                <option key={af.airfieldId} value={af.airfieldId}>
                  {af.airfieldId} — {af.name} ({distNm} nm · {af.runwayStatus})
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="div-reason">Diversion Reason (Logged in Foundry C2Message)</label>
            <textarea
              id="div-reason"
              className="textarea"
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              required
            />
          </div>
        </div>

        <div className="dialog-footer">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-danger" disabled={submitting}>
            {submitting ? 'Transmitting...' : 'Transmit FLASH Divert Order'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
