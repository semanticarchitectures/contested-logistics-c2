import {
  Building2,
  ClipboardList,
  Database,
  Globe2,
  Plane,
  Radio,
  Route,
} from 'lucide-react';
import { FLEET } from '@shared/performance';
import type { TheaterSnapshot } from '@shared/types';

const ncuM = FLEET.classes['NCU-M'];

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
      label: 'NCU-M Fleet',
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
          NCU-M Envelope
        </div>
        <div style={{ color: '#9ab0c9', lineHeight: 1.55 }}>
          <div>• Payload: <span className="mono">{ncuM.maxPayloadLbs.value.toLocaleString()} lb</span> / {ncuM.maxJmic.value} JMIC</div>
          {ncuM.rangeCurve.map((p) => (
            <div key={p.payloadLbs}>
              • Range at {p.payloadLbs.toLocaleString()} lb: <span className="mono">{p.rangeNm.toLocaleString()} nm</span>
            </div>
          ))}
          <div>• Cruise: <span className="mono">{ncuM.cruiseKts.value} kt</span></div>
        </div>
      </div>
    </nav>
  );
}
