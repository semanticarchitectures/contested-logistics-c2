import {
  AlertTriangle,
  Database,
  Pause,
  Play,
  Plus,
  Radar,
  RotateCcw,
  Sparkles,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type { TheaterSnapshot } from '@shared/types';
import type { FoundryConnectionConfig } from '../osdk/client';

interface TopBarProps {
  snapshot: TheaterSnapshot | null;
  config: FoundryConnectionConfig;
  connected: boolean;
  onControlSim: (payload: {
    running?: boolean;
    speedMultiplier?: number;
    reset?: boolean;
  }) => void;
  onOpenNewMission: () => void;
  onAutoDispatch: () => void;
  onOpenFoundryConfig: () => void;
}

const SPEEDS = [1, 5, 15, 60];

export function TopBar({
  snapshot,
  config,
  connected,
  onControlSim,
  onOpenNewMission,
  onAutoDispatch,
  onOpenFoundryConfig,
}: TopBarProps) {
  const airborne =
    snapshot?.aircraft.filter(
      (a) => a.status === 'IN_FLIGHT' || a.status === 'EMERGENCY'
    ).length ?? 0;
  const ready =
    snapshot?.aircraft.filter((a) => a.status === 'READY').length ?? 0;
  const activeMissions =
    snapshot?.missions.filter(
      (m) =>
        m.status !== 'COMPLETED' &&
        m.status !== 'ABORTED' &&
        m.status !== 'PLANNED'
    ).length ?? 0;
  const unackedAlerts =
    snapshot?.c2Messages.filter(
      (m) => !m.acknowledged && (m.priority === 'FLASH' || m.priority === 'IMMEDIATE')
    ).length ?? 0;
  const deliveredLbs = snapshot?.simulation.totalCargoDeliveredLbs ?? 0;
  const simClock = snapshot?.simulation.simTimeIso
    ? new Date(snapshot.simulation.simTimeIso).toISOString().slice(11, 19) + 'Z'
    : '--:--:--Z';

  return (
    <header className="topbar">
      <div className="topbar-brand">
        <div className="brand-mark" aria-hidden="true">
          <Radar size={18} />
        </div>
        <div>
          <div className="brand-title">Operation Luzon Lifeline</div>
          <div className="brand-sub">
            Palantir Foundry OSDK v2 · 50× BETA MV250 Cargo UAV C2
          </div>
        </div>
      </div>

      <div className="topbar-kpis" aria-label="Live Theater Metrics">
        <div className="kpi-pill">
          <span className="kpi-label">Airborne</span>
          <span className="kpi-value mono" style={{ color: '#38bdf8' }}>
            {airborne}/50
          </span>
        </div>
        <div className="kpi-pill">
          <span className="kpi-label">Ready</span>
          <span className="kpi-value mono" style={{ color: '#22c55e' }}>
            {ready}
          </span>
        </div>
        <div className="kpi-pill">
          <span className="kpi-label">Active Msns</span>
          <span className="kpi-value mono">{activeMissions}</span>
        </div>
        <div className="kpi-pill">
          <span className="kpi-label">Delivered</span>
          <span className="kpi-value mono" style={{ color: '#86efac' }}>
            {(deliveredLbs / 1000).toFixed(1)}k lb
          </span>
        </div>
        {unackedAlerts > 0 && (
          <div
            className="kpi-pill"
            style={{
              borderColor: 'rgba(239, 68, 68, 0.55)',
              background: 'rgba(239, 68, 68, 0.14)',
            }}
          >
            <AlertTriangle size={13} color="#f87171" aria-hidden="true" />
            <span className="kpi-value mono" style={{ color: '#fca5a5' }}>
              {unackedAlerts} FLASH/IMM
            </span>
          </div>
        )}
        <div className="kpi-pill">
          <span className="kpi-label">ZULU</span>
          <span className="kpi-value mono">{simClock}</span>
        </div>
      </div>

      <div className="topbar-controls">
        {config.mode === 'emulator' && snapshot && (
          <>
            <button
              type="button"
              className="btn btn-sm btn-icon"
              title={snapshot.simulation.running ? 'Pause simulation' : 'Resume simulation'}
              aria-label={snapshot.simulation.running ? 'Pause simulation' : 'Resume simulation'}
              onClick={() =>
                onControlSim({ running: !snapshot.simulation.running })
              }
            >
              {snapshot.simulation.running ? <Pause size={14} /> : <Play size={14} />}
            </button>
            <select
              aria-label="Simulation speed"
              className="select"
              style={{ width: 66, padding: '4px 6px', fontSize: 11 }}
              value={snapshot.simulation.speedMultiplier}
              onChange={(e) =>
                onControlSim({ speedMultiplier: Number(e.target.value) })
              }
            >
              {SPEEDS.map((s) => (
                <option key={s} value={s}>
                  {s}x
                </option>
              ))}
            </select>
            <button
              type="button"
              className="btn btn-sm btn-icon"
              title="Reset scenario"
              aria-label="Reset scenario"
              onClick={() => onControlSim({ reset: true })}
            >
              <RotateCcw size={13} />
            </button>
          </>
        )}

        <button
          type="button"
          className="btn btn-sm btn-purple"
          onClick={onAutoDispatch}
          title="Run Palantir Foundry AIP Auto-Dispatch Action"
        >
          <Sparkles size={13} aria-hidden="true" />
          AIP Auto-Dispatch
        </button>

        <button
          type="button"
          className="btn btn-sm btn-primary"
          onClick={onOpenNewMission}
        >
          <Plus size={14} aria-hidden="true" />
          New Mission
        </button>

        <button
          type="button"
          className="btn btn-sm"
          onClick={onOpenFoundryConfig}
          title="Configure Palantir Foundry OSDK Connection"
        >
          {connected ? (
            <Wifi size={13} color="#22c55e" aria-hidden="true" />
          ) : (
            <WifiOff size={13} color="#ef4444" aria-hidden="true" />
          )}
          <Database size={13} color="#a78bfa" aria-hidden="true" />
          <span>{config.mode === 'foundry' ? 'Foundry Live' : 'Foundry Local'}</span>
        </button>
      </div>
    </header>
  );
}
