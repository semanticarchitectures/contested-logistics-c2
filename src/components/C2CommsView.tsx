import { useMemo, useState, type FormEvent } from 'react';
import { Check, Send } from 'lucide-react';
import type {
  C2Channel,
  C2MessageType,
  MissionPriority,
  SendC2MessageParams,
  TheaterSnapshot,
} from '@shared/types';

interface C2CommsViewProps {
  snapshot: TheaterSnapshot;
  onSendC2: (params: SendC2MessageParams) => Promise<unknown>;
  onAckC2: (messageId: string) => void;
}

export function C2CommsView({ snapshot, onSendC2, onAckC2 }: C2CommsViewProps) {
  const [priorityFilter, setPriorityFilter] = useState<'ALL' | MissionPriority>('ALL');
  const [onlyUnacked, setOnlyUnacked] = useState(false);

  const [msgType, setMsgType] = useState<C2MessageType>('TASKING_ORDER');
  const [priority, setPriority] = useState<MissionPriority>('IMMEDIATE');
  const [channel, setChannel] = useState<C2Channel>('SATCOM_BLOS');
  const [recipient, setRecipient] = useState('ALL LIFELINE UNITS');
  const [aircraftId, setAircraftId] = useState('');
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);

  const filtered = useMemo(
    () =>
      snapshot.c2Messages.filter((m) => {
        if (priorityFilter !== 'ALL' && m.priority !== priorityFilter) return false;
        if (onlyUnacked && m.acknowledged) return false;
        return true;
      }),
    [snapshot.c2Messages, priorityFilter, onlyUnacked]
  );

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!body.trim()) return;
    setSending(true);
    try {
      await onSendC2({
        messageType: msgType,
        priority,
        sender: 'JTF-LUZON-C2 (CLARK)',
        recipient: aircraftId || recipient,
        channel,
        aircraftId: aircraftId || null,
        body: body.trim(),
      });
      setBody('');
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="view-container" aria-label="C2 Tactical Communications">
      <div className="view-header">
        <div>
          <h1 className="view-title">Tactical C2 Message Traffic ({snapshot.c2Messages.length})</h1>
          <p className="view-subtitle">
            Foundry Object Set `C2Message` · SATCOM BLOS, Link-16, Sikorsky MATRIX™ Autonomy & VHF ATC
          </p>
        </div>
        <div className="filter-bar">
          <select
            className="select"
            style={{ width: 145 }}
            aria-label="Filter by C2 priority"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as 'ALL' | MissionPriority)}
          >
            <option value="ALL">All Priorities</option>
            <option value="FLASH">FLASH</option>
            <option value="IMMEDIATE">IMMEDIATE</option>
            <option value="PRIORITY">PRIORITY</option>
            <option value="ROUTINE">ROUTINE</option>
          </select>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={onlyUnacked}
              onChange={(e) => setOnlyUnacked(e.target.checked)}
            />
            Unacknowledged only
          </label>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="panel-card"
        style={{ display: 'grid', gridTemplateColumns: '150px 125px 145px 150px 1fr auto', gap: 8, alignItems: 'end' }}
      >
        <div className="field">
          <label htmlFor="c2-type">Message Type</label>
          <select
            id="c2-type"
            className="select"
            value={msgType}
            onChange={(e) => setMsgType(e.target.value as C2MessageType)}
          >
            <option value="TASKING_ORDER">TASKING_ORDER</option>
            <option value="WEATHER_ADVISORY">WEATHER_ADVISORY</option>
            <option value="FLIGHT_PLAN_AUTH">FLIGHT_PLAN_AUTH</option>
            <option value="DIVERT_ORDER">DIVERT_ORDER</option>
            <option value="SITREP">SITREP</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="c2-prio">Priority</label>
          <select
            id="c2-prio"
            className="select"
            value={priority}
            onChange={(e) => setPriority(e.target.value as MissionPriority)}
          >
            <option value="FLASH">FLASH</option>
            <option value="IMMEDIATE">IMMEDIATE</option>
            <option value="PRIORITY">PRIORITY</option>
            <option value="ROUTINE">ROUTINE</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="c2-chan">Channel</label>
          <select
            id="c2-chan"
            className="select"
            value={channel}
            onChange={(e) => setChannel(e.target.value as C2Channel)}
          >
            <option value="SATCOM_BLOS">SATCOM_BLOS</option>
            <option value="LINK_16">LINK_16</option>
            <option value="MATRIX_AUTONOMY">MATRIX_AUTONOMY</option>
            <option value="VHF_ATC">VHF_ATC</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="c2-uav">Target MV250</label>
          <select
            id="c2-uav"
            className="select"
            value={aircraftId}
            onChange={(e) => {
              setAircraftId(e.target.value);
              if (e.target.value) setRecipient(e.target.value);
            }}
          >
            <option value="">ALL LIFELINE UNITS</option>
            {snapshot.aircraft.map((a) => (
              <option key={a.aircraftId} value={a.aircraftId}>
                {a.callsign} ({a.aircraftId})
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="c2-body">Directive / Advisory Text</label>
          <input
            id="c2-body"
            type="text"
            className="input"
            placeholder="Transmit C2 directive via Foundry Action sendC2Message..."
            value={body}
            onChange={(e) => setBody(e.target.value)}
            required
          />
        </div>
        <button type="submit" className="btn btn-primary" disabled={sending || !body.trim()}>
          <Send size={13} aria-hidden="true" />
          Transmit
        </button>
      </form>

      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th>Time (Z)</th>
              <th>Priority</th>
              <th>Type / Channel</th>
              <th>From → To</th>
              <th>Context</th>
              <th>Message Body</th>
              <th>ACK</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((m) => (
              <tr key={m.messageId}>
                <td className="mono" style={{ whiteSpace: 'nowrap', color: '#9ab0c9' }}>
                  {new Date(m.timestamp).toISOString().slice(11, 19)}Z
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
                  <div style={{ fontWeight: 600 }}>{m.messageType}</div>
                  <div className="mono" style={{ fontSize: 10, color: '#768ba3' }}>{m.channel}</div>
                </td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  <div>{m.sender}</div>
                  <div style={{ fontSize: 10.5, color: '#768ba3' }}>→ {m.recipient}</div>
                </td>
                <td className="mono" style={{ fontSize: 11, color: '#38bdf8' }}>
                  {[m.aircraftId, m.missionId, m.airfieldId].filter(Boolean).join(' · ') || 'THEATER'}
                </td>
                <td style={{ maxWidth: 440, lineHeight: 1.4 }}>{m.body}</td>
                <td>
                  {m.acknowledged ? (
                    <span className="badge badge-green">
                      <Check size={11} aria-hidden="true" />
                      ACK
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      onClick={() => onAckC2(m.messageId)}
                    >
                      ACK
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
