import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, Radio } from 'lucide-react';
import { useFoundryTheater } from './hooks/useFoundryTheater';
import { TopBar } from './components/TopBar';
import { NavRail, type NavTab } from './components/NavRail';
import { TheaterMap, type SelectedEntity } from './components/TheaterMap';
import { ObjectInspector } from './components/ObjectInspector';
import { FleetView } from './components/FleetView';
import { MissionsView } from './components/MissionsView';
import { AirfieldsView } from './components/AirfieldsView';
import { FlightPlansView } from './components/FlightPlansView';
import { C2CommsView } from './components/C2CommsView';
import { OntologyExplorerView } from './components/OntologyExplorerView';
import { MissionPlannerDialog } from './components/MissionPlannerDialog';
import { DivertAircraftDialog } from './components/DivertAircraftDialog';
import { FoundryConfigDialog } from './components/FoundryConfigDialog';

export function App() {
  const {
    config,
    osdk,
    snapshot,
    connected,
    error,
    authCallbackPending,
    toasts,
    signInWithFoundry,
    updateConnectionConfig,
    controlSimulation,
    actions,
  } = useFoundryTheater();

  const [activeTab, setActiveTab] = useState<NavTab>('map');
  const [selected, setSelected] = useState<SelectedEntity>({
    kind: 'aircraft',
    id: 'MV250-15',
  });
  const [focusCoords, setFocusCoords] = useState<{
    lat: number;
    lon: number;
    zoom?: number;
    seq: number;
  } | null>(null);

  const [missionDialogOpen, setMissionDialogOpen] = useState(false);
  const [missionPreset, setMissionPreset] = useState<{
    pickupId?: string;
    deliveryId?: string;
  } | null>(null);
  const [divertAircraftId, setDivertAircraftId] = useState<string | null>(null);
  const [foundryConfigOpen, setFoundryConfigOpen] = useState(false);

  // Light-dismiss fallback for browsers without native <dialog closedby="any"> (e.g. Safari)
  useEffect(() => {
    if ('closedBy' in HTMLDialogElement.prototype) return;
    const isOutside = (e: PointerEvent, dlg: HTMLDialogElement) => {
      const r = dlg.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };
    let pressedOutside = false;
    const onDown = (e: PointerEvent) => {
      const dlg = (e.target as HTMLElement)?.closest?.('dialog[closedby="any"]') as HTMLDialogElement | null;
      pressedOutside = Boolean(dlg && isOutside(e, dlg));
    };
    const onUp = (e: PointerEvent) => {
      const dlg = (e.target as HTMLElement)?.closest?.('dialog[closedby="any"]') as HTMLDialogElement | null;
      if (pressedOutside && dlg && dlg.open && isOutside(e, dlg)) {
        dlg.close();
      }
      pressedOutside = false;
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('pointerup', onUp);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('pointerup', onUp);
    };
  }, []);

  const handleFocusOnMap = useCallback((lat: number, lon: number, zoom = 9) => {
    setActiveTab('map');
    setFocusCoords((prev) => ({ lat, lon, zoom, seq: (prev?.seq ?? 0) + 1 }));
  }, []);

  const handleOpenNewMission = useCallback(
    (preset?: { pickupId?: string; deliveryId?: string }) => {
      setMissionPreset(preset ?? null);
      setMissionDialogOpen(true);
    },
    []
  );

  const latestC2 = snapshot?.c2Messages[0];

  return (
    <div className="app-shell">
      <TopBar
        snapshot={snapshot}
        config={config}
        connected={connected}
        onControlSim={controlSimulation}
        onOpenNewMission={() => handleOpenNewMission()}
        onAutoDispatch={() => actions.autoDispatchFleet({ maxDispatches: 6 })}
        onOpenFoundryConfig={() => setFoundryConfigOpen(true)}
      />

      <div className={`workspace-body ${selected && activeTab !== 'ontology' ? 'with-inspector' : ''}`}>
        <NavRail activeTab={activeTab} onSelectTab={setActiveTab} snapshot={snapshot} />

        <main className="main-pane">
          {!snapshot ? (
            <div style={{ display: 'grid', placeItems: 'center', height: '100%', padding: 24 }}>
              <div className="panel-card" style={{ maxWidth: 480, textAlign: 'center', padding: 24 }}>
                <h1 style={{ fontSize: 16, margin: '0 0 8px' }}>
                  {authCallbackPending
                    ? 'Completing Palantir Foundry OAuth Sign-In...'
                    : error
                    ? 'Foundry OSDK Connection Error'
                    : 'Connecting to Palantir Foundry Ontology...'}
                </h1>
                <p style={{ fontSize: 12.5, color: '#9ab0c9', margin: '0 0 14px' }}>
                  {authCallbackPending
                    ? 'Exchanging authorization code with Palantir Multipass...'
                    : error || `Loading 50 BETA MV250 UAVs and Luzon theater Ontology (${config.ontologyRid})`}
                </p>
                {error && !authCallbackPending && (
                  <div style={{ display: 'flex', justifyContent: 'center', gap: 8, flexWrap: 'wrap' }}>
                    {config.mode === 'foundry' && osdk.usesOAuth && (
                      <button
                        type="button"
                        className="btn btn-purple"
                        onClick={signInWithFoundry}
                      >
                        Sign in with Palantir Foundry
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => setFoundryConfigOpen(true)}
                    >
                      Configure Foundry Connection
                    </button>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <>
              {activeTab === 'map' && (
                <>
                  <TheaterMap
                    snapshot={snapshot}
                    selected={selected}
                    onSelect={setSelected}
                    focusCoords={focusCoords}
                  />
                  {latestC2 && (
                    <div className="c2-ticker-bar" aria-live="polite">
                      <Radio size={14} color="#38bdf8" aria-hidden="true" style={{ flexShrink: 0 }} />
                      <span
                        className={`badge ${
                          latestC2.priority === 'FLASH'
                            ? 'badge-red'
                            : latestC2.priority === 'IMMEDIATE'
                            ? 'badge-amber'
                            : 'badge-cyan'
                        }`}
                      >
                        {latestC2.priority} · {latestC2.messageType}
                      </span>
                      <span className="mono" style={{ color: '#9ab0c9', flexShrink: 0 }}>
                        {latestC2.sender}:
                      </span>
                      <span
                        style={{
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                          flex: 1,
                        }}
                      >
                        {latestC2.body}
                      </span>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => setActiveTab('c2')}
                      >
                        Open C2 Feed
                      </button>
                    </div>
                  )}
                </>
              )}

              {activeTab === 'fleet' && (
                <FleetView
                  snapshot={snapshot}
                  selected={selected}
                  onSelect={setSelected}
                  onFocusOnMap={(lat, lon) => handleFocusOnMap(lat, lon, 9)}
                  onOpenDivert={(id) => setDivertAircraftId(id)}
                />
              )}

              {activeTab === 'missions' && (
                <MissionsView
                  snapshot={snapshot}
                  selected={selected}
                  onSelect={setSelected}
                  onOpenNewMission={() => handleOpenNewMission()}
                  onAssignAircraft={(missionId, aircraftId) =>
                    actions.assignAircraft({ missionId, aircraftId })
                  }
                />
              )}

              {activeTab === 'airfields' && (
                <AirfieldsView
                  snapshot={snapshot}
                  selected={selected}
                  onSelect={setSelected}
                  onFocusOnMap={(lat, lon) => handleFocusOnMap(lat, lon, 9)}
                  onOpenNewMission={handleOpenNewMission}
                />
              )}

              {activeTab === 'flightplans' && (
                <FlightPlansView
                  snapshot={snapshot}
                  selected={selected}
                  onSelect={setSelected}
                  onReroute={(flightPlanId, routeType, cruiseAltitudeFt) =>
                    actions.rerouteFlightPlan({
                      flightPlanId,
                      routeType,
                      cruiseAltitudeFt,
                    })
                  }
                />
              )}

              {activeTab === 'c2' && (
                <C2CommsView
                  snapshot={snapshot}
                  onSendC2={actions.sendC2}
                  onAckC2={(messageId) =>
                    actions.acknowledgeC2({
                      messageId,
                      acknowledgedBy: 'WATCH-OFFICER-1',
                    })
                  }
                />
              )}

              {activeTab === 'ontology' && (
                <OntologyExplorerView
                  snapshot={snapshot}
                  config={config}
                  onOpenFoundryConfig={() => setFoundryConfigOpen(true)}
                />
              )}
            </>
          )}
        </main>

        {snapshot && selected && activeTab !== 'ontology' && (
          <ObjectInspector
            snapshot={snapshot}
            selected={selected}
            onSelect={setSelected}
            onClose={() => setSelected(null)}
            onFocusMap={handleFocusOnMap}
            onOpenDivert={(id) => setDivertAircraftId(id)}
            onOpenNewMission={handleOpenNewMission}
            onReroute={(flightPlanId, routeType, cruiseAltitudeFt) =>
              actions.rerouteFlightPlan({
                flightPlanId,
                routeType,
                cruiseAltitudeFt,
              })
            }
            onAssignAircraft={(missionId, aircraftId) =>
              actions.assignAircraft({ missionId, aircraftId })
            }
            onAckC2={(messageId) =>
              actions.acknowledgeC2({
                messageId,
                acknowledgedBy: 'WATCH-OFFICER-1',
              })
            }
          />
        )}
      </div>

      {snapshot && (
        <>
          <MissionPlannerDialog
            open={missionDialogOpen}
            snapshot={snapshot}
            preset={missionPreset}
            onClose={() => setMissionDialogOpen(false)}
            onSubmit={actions.createMission}
          />
          <DivertAircraftDialog
            aircraftId={divertAircraftId}
            snapshot={snapshot}
            onClose={() => setDivertAircraftId(null)}
            onSubmit={actions.divertAircraft}
          />
        </>
      )}

      <FoundryConfigDialog
        open={foundryConfigOpen}
        config={config}
        onClose={() => setFoundryConfigOpen(false)}
        onSave={updateConnectionConfig}
        onSignInOAuth={signInWithFoundry}
      />

      {toasts.length > 0 && (
        <div className="toast-stack" role="status" aria-live="polite">
          {toasts.map((t) => (
            <div key={t.id} className={`toast ${t.kind}`}>
              {t.kind === 'success' ? (
                <CheckCircle2 size={15} color="#22c55e" style={{ flexShrink: 0, marginTop: 1 }} />
              ) : t.kind === 'error' ? (
                <AlertTriangle size={15} color="#ef4444" style={{ flexShrink: 0, marginTop: 1 }} />
              ) : (
                <Info size={15} color="#38bdf8" style={{ flexShrink: 0, marginTop: 1 }} />
              )}
              <span>{t.text}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
