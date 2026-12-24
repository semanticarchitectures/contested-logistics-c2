import {
  Building2,
  ClipboardList,
  Database,
  Globe2,
  Plane,
  Radio,
  Route,
} from 'lucide-react';
import type { TheaterSnapshot } from '@shared/types';

export type NavTab =
  | 'map'
  | 'fleet'
  | 'missions'
  | 'airfields'
  | 'flightplans'
  | 'c2'
  | 'ontology';

interface NavRailProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  snapshot: TheaterSnapshot | null;
}

export function NavRail({ activeTab, onSelectTab, snapshot }: NavRailProps) {
  const unackedCount =
    snapshot?.c2Messages.filter((m) => !m.acknowledged).length ?? 0;
  const emergencyCount =
    snapshot?.aircraft.filter((a) => a.status === 'EMERGENCY').length ?? 0;

  const navItems: Array<{
    id: NavTab;
    label: string;
    icon: typeof Globe2;
    count?: number;
    alert?: boolean;
  }> = [
    { id: 'map', label: 'Theater Map', icon: Globe2 },
    {
      id: 'fleet',
      label: 'MV250 Fleet',
      icon: Plane,
      count: snapshot?.aircraft.length ?? 50,
      alert: emergencyCount > 0,
    },
    {
      id: 'missions',
      label: 'Missions',
      icon: ClipboardList,
      count: snapshot?.missions.length ?? 0,
    },
    {
      id: 'airfields',
      label: 'Airfields & LZs',
      icon: Building2,
      count: snapshot?.airfields.length ?? 18,
    },
    {
      id: 'flightplans',
      label: 'Flight Plans',
      icon: Route,
      count: snapshot?.flightPlans.length ?? 0,
    },
    {
      id: 'c2',
      label: 'C2 Comms',
      icon: Radio,
      count: unackedCount > 0 ? unackedCount : snapshot?.c2Messages.length ?? 0,
      alert: unackedCount > 0,
    },
    {
      id: 'ontology',
      label: 'Foundry Ontology',
      icon: Database,
      count: 7,
    },
  ];

  return (
    <nav className="nav-rail" aria-label="C2 Workspace Navigation">
      <div>
        <div className="nav-section-title">Tactical C2 Views</div>
        <div className="nav-list">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                className={`nav-btn ${activeTab === item.id ? 'active' : ''}`}
                aria-current={activeTab === item.id ? 'page' : undefined}
                onClick={() => onSelectTab(item.id)}
              >
                <span className="nav-btn-left">
                  <Icon size={15} aria-hidden="true" />
                  <span>{item.label}</span>
                </span>
                {item.count !== undefined && (
                  <span className={`nav-badge mono ${item.alert ? 'alert' : ''}`}>
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="nav-footer">
        <div
          style={{
            fontSize: 10,
            fontWeight: 700,
            textTransform: 'uppercase',
            letterSpacing: '0.06em',
            color: '#a78bfa',
            marginBottom: 4,
          }}
        >
          BETA MV250 Envelope
        </div>
        <div style={{ color: '#9ab0c9', lineHeight: 1.55 }}>
          <div>• Payload: <span className="mono">2,000 lb</span> / 3 JMIC</div>
          <div>• Tactical: <span className="mono">250+ nm</span> @ max</div>
          <div>• Intra-Theater: <span className="mono">750+ nm</span> @ 1k lb</div>
          <div>• Ferry: <span className="mono">1,300+ nm</span> · 175 kt</div>
          <div>• Power: <span className="mono">1.3 MW</span> Hybrid VTOL</div>
        </div>
      </div>
    </nav>
  );
}
