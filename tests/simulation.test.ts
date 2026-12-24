import { describe, expect, it } from 'vitest';
import {
  MV250_SPECS,
  evaluateRangeEnvelope,
  maxRangeForPayloadNm,
} from '../shared/mv250Specs';
import { FoundryOntologyStore } from '../server/ontologyStore';
import { TheaterSimulationEngine } from '../server/simulationEngine';

describe('BETA Technologies MV250 Performance Envelope', () => {
  it('enforces the official payload-range curve (250nm @ 2000lb, 750nm @ 1000lb, 1300nm @ 0lb)', () => {
    expect(maxRangeForPayloadNm(2000)).toBe(250);
    expect(maxRangeForPayloadNm(1000)).toBe(750);
    expect(maxRangeForPayloadNm(0)).toBe(1300);

    expect(evaluateRangeEnvelope(220, 2000).feasible).toBe(true);
    expect(evaluateRangeEnvelope(220, 2000).status).toBe('WITHIN_TACTICAL_250NM');
    expect(evaluateRangeEnvelope(450, 1000).feasible).toBe(true);
    expect(evaluateRangeEnvelope(450, 1000).status).toBe('WITHIN_INTRA_THEATER_750NM');
    expect(evaluateRangeEnvelope(450, 2000).feasible).toBe(false);
    expect(evaluateRangeEnvelope(450, 2000).status).toBe('EXCEEDS_ENVELOPE');
  });
});

describe('Palantir Foundry Ontology Store & Actions', () => {
  it('initializes exactly 50 MV250 aircraft, 18 Philippine airfields/LZs, and active Luzon missions', () => {
    const store = new FoundryOntologyStore();
    expect(store.aircraft).toHaveLength(50);
    expect(store.airfields).toHaveLength(18);
    expect(store.missions.length).toBeGreaterThanOrEqual(30);
    expect(store.flightPlans.length).toBe(store.missions.length);
    expect(store.c2Messages.length).toBeGreaterThan(0);

    const southernHubs = store.airfields.filter((a) => a.role === 'SOUTHERN_SUPPLY_HUB');
    expect(southernHubs.length).toBeGreaterThanOrEqual(4);
    expect(store.aircraft.every((a) => a.maxPayloadLbs === MV250_SPECS.maxPayloadLbs)).toBe(true);
  });

  it('rejects CTOL_RUNWAY_UNLOAD into austere VTOL-only landing zones', () => {
    const store = new FoundryOntologyStore();
    expect(() =>
      store.applyAction('createTransportMission', {
        pickupAirfieldId: 'RPLC',
        deliveryAirfieldId: 'LZ-CASIGURAN',
        cargoCategory: 'CLEAN_WATER',
        cargoDescription: 'Test water pod',
        cargoWeightLbs: 1200,
        jmicCount: 2,
        deliveryMethod: 'CTOL_RUNWAY_UNLOAD',
        priority: 'FLASH',
      })
    ).toThrow(/CTOL_RUNWAY_UNLOAD not permitted/);
  });

  it('rejects missions exceeding MV250 payload-range curve (e.g. 2000 lbs Cebu->Laoag > 500nm)', () => {
    const store = new FoundryOntologyStore();
    expect(() =>
      store.applyAction('createTransportMission', {
        pickupAirfieldId: 'RPVM',
        deliveryAirfieldId: 'RPLI',
        cargoCategory: 'FOOD_MRE',
        cargoDescription: 'Overweight long leg',
        cargoWeightLbs: 2000,
        jmicCount: 3,
        deliveryMethod: 'VTOL_LAND_UNLOAD',
        priority: 'PRIORITY',
      })
    ).toThrow(/exceeds BETA MV250 payload-range envelope/);
  });

  it('creates a valid TransportMission + FlightPlan + C2Message and supports autoDispatch & divert', () => {
    const store = new FoundryOntologyStore();
    const initialMissions = store.missions.length;

    const created = store.applyAction('createTransportMission', {
      pickupAirfieldId: 'RPLK',
      deliveryAirfieldId: 'RPUR',
      cargoCategory: 'MEDICAL_TRAUMA',
      cargoDescription: 'Trauma cold-chain pack',
      cargoWeightLbs: 1600,
      jmicCount: 2,
      deliveryMethod: 'VTOL_LAND_UNLOAD',
      priority: 'FLASH',
    });
    expect(created.validation.result).toBe('VALID');
    expect(store.missions.length).toBe(initialMissions + 1);

    const dispatch = store.applyAction('autoDispatchFleet', { maxDispatches: 5 });
    expect((dispatch.result as { dispatchedCount: number }).dispatchedCount).toBeGreaterThan(0);

    const airborne = store.aircraft.find((a) => a.status === 'IN_FLIGHT')!;
    const divert = store.applyAction('divertAircraft', {
      aircraftId: airborne.aircraftId,
      alternateAirfieldId: 'RPLC',
      reason: 'Typhoon wind shear',
    });
    expect(divert.validation.result).toBe('VALID');
    expect(store.c2Messages[0].messageType).toBe('DIVERT_ORDER');
  });

  it('advances 50-aircraft simulation ticks and completes cargo deliveries', () => {
    const store = new FoundryOntologyStore();
    const sim = new TheaterSimulationEngine(store);
    store.simulation.speedMultiplier = 60;
    const beforeDelivered = store.simulation.totalCargoDeliveredLbs;

    for (let i = 0; i < 120; i++) {
      sim.step(1);
    }

    expect(store.simulation.tickCount).toBe(120);
    expect(store.simulation.totalCargoDeliveredLbs).toBeGreaterThan(beforeDelivered);
  });
});
