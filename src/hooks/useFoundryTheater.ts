import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  AcknowledgeC2MessageParams,
  AssignAircraftParams,
  AutoDispatchFleetParams,
  CreateTransportMissionParams,
  DivertAircraftParams,
  RerouteFlightPlanParams,
  SendC2MessageParams,
  TheaterSnapshot,
} from '@shared/types';
import {
  createLuzonOsdkClient,
  loadFoundryConfig,
  saveFoundryConfig,
  type FoundryConnectionConfig,
} from '../osdk/client';
import {
  AirfieldType,
  C2MessageType,
  CargoDemandType,
  FlightPlanType,
  Mv250AircraftType,
  TransportMissionType,
  WeatherHazardType,
  acknowledgeC2MessageAction,
  assignAircraftToMissionAction,
  autoDispatchFleetAction,
  createTransportMissionAction,
  divertAircraftAction,
  rerouteFlightPlanAction,
  sendC2MessageAction,
} from '../osdk/ontologyDefs';

export interface ToastNotice {
  id: number;
  kind: 'success' | 'error' | 'info';
  text: string;
}

export function useFoundryTheater() {
  const [config, setConfig] = useState<FoundryConnectionConfig>(() => loadFoundryConfig());
  const [snapshot, setSnapshot] = useState<TheaterSnapshot | null>(null);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [authCallbackPending, setAuthCallbackPending] = useState<boolean>(
    () => typeof window !== 'undefined' && window.location.pathname === '/auth/callback'
  );
  const [toasts, setToasts] = useState<ToastNotice[]>([]);

  const osdk = useMemo(() => createLuzonOsdkClient(config), [config]);

  const notify = useCallback((kind: ToastNotice['kind'], text: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [{ id, kind, text }, ...prev].slice(0, 4));
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5200);
  }, []);

  const refreshViaOsdk = useCallback(async () => {
    try {
      const [ac, af, msn, fp, c2, wx, dem] = await Promise.all([
        osdk(Mv250AircraftType).fetchPage({ $pageSize: 100 }),
        osdk(AirfieldType).fetchPage({ $pageSize: 100 }),
        osdk(TransportMissionType).fetchPage({ $pageSize: 200 }),
        osdk(FlightPlanType).fetchPage({ $pageSize: 200 }),
        osdk(C2MessageType).fetchPage({ $pageSize: 200 }),
        osdk(WeatherHazardType).fetchPage({ $pageSize: 50 }),
        osdk(CargoDemandType).fetchPage({ $pageSize: 100 }),
      ]);
      setSnapshot((prev) => ({
        ontologyRid: config.ontologyRid,
        mode: config.mode,
        simulation: prev?.simulation ?? {
          running: true,
          speedMultiplier: 15,
          simTimeIso: new Date().toISOString(),
          tickCount: 0,
          totalCargoDeliveredLbs: 146800,
          completedSorties: 94,
        },
        aircraft: ac.data,
        airfields: af.data,
        missions: msn.data,
        flightPlans: fp.data,
        c2Messages: c2.data,
        weatherHazards: wx.data,
        cargoDemands: dem.data,
      }));
      setConnected(true);
      setError(null);
    } catch (err) {
      setConnected(false);
      setError(err instanceof Error ? err.message : String(err));
    }
  }, [osdk, config.mode, config.ontologyRid]);

  // Complete Palantir Foundry OAuth redirect when landing on /auth/callback
  useEffect(() => {
    if (!authCallbackPending) return;
    if (!osdk.usesOAuth) {
      window.history.replaceState({}, '', '/');
      setAuthCallbackPending(false);
      return;
    }
    osdk
      .signIn()
      .then(() => {
        window.history.replaceState({}, '', '/');
        setAuthCallbackPending(false);
        notify('success', 'Signed in to Palantir Foundry via OAuth.');
      })
      .catch((err) => {
        window.history.replaceState({}, '', '/');
        setAuthCallbackPending(false);
        setError(err instanceof Error ? err.message : String(err));
      });
  }, [authCallbackPending, osdk, notify]);

  const signInWithFoundry = useCallback(async () => {
    try {
      await osdk.signIn();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      notify('error', msg);
      setError(msg);
    }
  }, [osdk, notify]);

  useEffect(() => {
    if (authCallbackPending) return;
    if (config.mode === 'foundry') {
      refreshViaOsdk();
      const timer = window.setInterval(refreshViaOsdk, 5000);
      return () => window.clearInterval(timer);
    }

    // Emulator mode: initial fetch + live SSE stream
    let cancelled = false;
    fetch('/api/theater/snapshot')
      .then((r) => {
        if (!r.ok) throw new Error(`Emulator API returned ${r.status}`);
        return r.json();
      })
      .then((data: TheaterSnapshot) => {
        if (!cancelled) {
          setSnapshot(data);
          setConnected(true);
          setError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : String(err));
          setConnected(false);
        }
      });

    const es = new EventSource('/api/theater/stream');
    es.onopen = () => {
      if (!cancelled) {
        setConnected(true);
        setError(null);
      }
    };
    es.onmessage = (evt) => {
      if (cancelled) return;
      try {
        const data = JSON.parse(evt.data) as TheaterSnapshot;
        setSnapshot(data);
      } catch {
        // Ignore malformed tick
      }
    };
    es.onerror = () => {
      if (!cancelled) setConnected(false);
    };

    return () => {
      cancelled = true;
      es.close();
    };
  }, [config.mode, refreshViaOsdk, authCallbackPending]);

  const updateConnectionConfig = useCallback(
    (next: FoundryConnectionConfig) => {
      saveFoundryConfig(next);
      setConfig(next);
      notify(
        'info',
        next.mode === 'foundry'
          ? `Switched to Live Palantir Foundry OSDK (${next.foundryUrl})`
          : 'Switched to Local Foundry Ontology v2 Emulator'
      );
    },
    [notify]
  );

  const controlSimulation = useCallback(
    async (payload: { running?: boolean; speedMultiplier?: number; reset?: boolean }) => {
      if (config.mode !== 'emulator') return;
      const res = await fetch('/api/theater/simulation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok && payload.reset) {
        notify('info', 'Operation Luzon Lifeline scenario reset to T+0.');
      }
    },
    [config.mode, notify]
  );

  const createMission = useCallback(
    async (params: CreateTransportMissionParams) => {
      try {
        const res = await osdk(createTransportMissionAction).applyAction(params, {
          $returnEdits: true,
        });
        notify(
          'success',
          `Foundry Action applied: created mission ${params.pickupAirfieldId} → ${params.deliveryAirfieldId} (${params.cargoWeightLbs} lbs).`
        );
        if (config.mode === 'foundry') await refreshViaOsdk();
        return res;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        notify('error', msg);
        throw err;
      }
    },
    [osdk, config.mode, refreshViaOsdk, notify]
  );

  const assignAircraft = useCallback(
    async (params: AssignAircraftParams) => {
      try {
        const res = await osdk(assignAircraftToMissionAction).applyAction(params, {
          $returnEdits: true,
        });
        notify('success', `Assigned ${params.aircraftId} to ${params.missionId} — Matrix FlightPlan active.`);
        if (config.mode === 'foundry') await refreshViaOsdk();
        return res;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        notify('error', msg);
        throw err;
      }
    },
    [osdk, config.mode, refreshViaOsdk, notify]
  );

  const rerouteFlightPlan = useCallback(
    async (params: RerouteFlightPlanParams) => {
      try {
        const res = await osdk(rerouteFlightPlanAction).applyAction(params, {
          $returnEdits: true,
        });
        notify('success', `FlightPlan ${params.flightPlanId} re-routed (${params.routeType} @ FL${Math.round(params.cruiseAltitudeFt / 100)}).`);
        if (config.mode === 'foundry') await refreshViaOsdk();
        return res;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        notify('error', msg);
        throw err;
      }
    },
    [osdk, config.mode, refreshViaOsdk, notify]
  );

  const divertAircraft = useCallback(
    async (params: DivertAircraftParams) => {
      try {
        const res = await osdk(divertAircraftAction).applyAction(params, {
          $returnEdits: true,
        });
        notify('success', `FLASH DIVERT transmitted: ${params.aircraftId} proceeding to ${params.alternateAirfieldId}.`);
        if (config.mode === 'foundry') await refreshViaOsdk();
        return res;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        notify('error', msg);
        throw err;
      }
    },
    [osdk, config.mode, refreshViaOsdk, notify]
  );

  const sendC2 = useCallback(
    async (params: SendC2MessageParams) => {
      try {
        const res = await osdk(sendC2MessageAction).applyAction(params, {
          $returnEdits: true,
        });
        notify('success', `C2 ${params.messageType} transmitted on ${params.channel}.`);
        if (config.mode === 'foundry') await refreshViaOsdk();
        return res;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        notify('error', msg);
        throw err;
      }
    },
    [osdk, config.mode, refreshViaOsdk, notify]
  );

  const acknowledgeC2 = useCallback(
    async (params: AcknowledgeC2MessageParams) => {
      try {
        await osdk(acknowledgeC2MessageAction).applyAction(params, { $returnEdits: true });
        if (config.mode === 'foundry') await refreshViaOsdk();
      } catch (err) {
        notify('error', err instanceof Error ? err.message : String(err));
      }
    },
    [osdk, config.mode, refreshViaOsdk, notify]
  );

  const autoDispatchFleet = useCallback(
    async (params: AutoDispatchFleetParams = { maxDispatches: 6 }) => {
      try {
        const res = await osdk(autoDispatchFleetAction).applyAction(params, {
          $returnEdits: true,
        });
        const out = res.result as { dispatchedCount?: number } | undefined;
        notify(
          'success',
          out?.dispatchedCount
            ? `AIP Auto-Dispatch tasked ${out.dispatchedCount} READY MV250 UAVs to high-priority Luzon demands.`
            : 'No eligible READY MV250 aircraft available for auto-dispatch.'
        );
        if (config.mode === 'foundry') await refreshViaOsdk();
        return res;
      } catch (err) {
        notify('error', err instanceof Error ? err.message : String(err));
        throw err;
      }
    },
    [osdk, config.mode, refreshViaOsdk, notify]
  );

  return {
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
    actions: {
      createMission,
      assignAircraft,
      rerouteFlightPlan,
      divertAircraft,
      sendC2,
      acknowledgeC2,
      autoDispatchFleet,
    },
  };
}
