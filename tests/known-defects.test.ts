/**
 * Known defects, written as the correct behavior (spec: notional-cargo-fleet, task 1.2).
 *
 * `it.fails` passes while the defect exists and breaks the build once it is fixed. The change that
 * fixes a defect must turn its `it.fails` into `it` (task 4.4).
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { FoundryOntologyStore } from '../server/ontologyStore';
import { TheaterSimulationEngine } from '../server/simulationEngine';

let store: FoundryOntologyStore;
let sim: TheaterSimulationEngine;

beforeEach(() => {
  store = new FoundryOntologyStore();
  sim = new TheaterSimulationEngine(store);
  store.simulation.running = true;
});

const airfield = (id: string) => store.airfields.find((a) => a.airfieldId === id)!;
const aircraft = (id: string) => store.aircraft.find((a) => a.aircraftId === id)!;
const mission = (id: string | null) => store.missions.find((m) => m.missionId === id)!;
const readyAircraft = () => store.aircraft.find((a) => a.status === 'READY')!;

/** Keeps only one aircraft so that totals reflect its mission alone. */
function isolate(aircraftId: string) {
  store.aircraft = store.aircraft.filter((a) => a.aircraftId === aircraftId);
  return store.aircraft[0];
}

function stepUntil(done: () => boolean, maxSteps = 20_000) {
  for (let i = 0; i < maxSteps; i++) {
    if (done()) return;
    sim.step(10);
  }
  throw new Error('stepUntil: condition not reached');
}

describe('known defects: delivery accounting', () => {
  it.fails('R6.1 does not count diverted cargo as delivered', () => {
    const ac = isolate('MV250-01');
    const msn = mission(ac.assignedMissionId);
    const before = store.simulation.totalCargoDeliveredLbs;
    store.applyAction('divertAircraft', {
      aircraftId: ac.aircraftId,
      alternateAirfieldId: 'RPLC',
      reason: 'test',
    });
    stepUntil(() => ac.assignedMissionId === null);
    expect(ac.currentAirfieldId).toBe('RPLC');
    expect(msn.cargoWeightLbs).toBeGreaterThan(0);
    expect(store.simulation.totalCargoDeliveredLbs).toBe(before);
  });

  it.fails('R6.2 credits no cargo when the aircraft was diverted before pickup', () => {
    const planned = store.missions.find((m) => m.status === 'PLANNED')!;
    const ac = store.aircraft.find(
      (a) => a.status === 'READY' && a.currentAirfieldId !== planned.pickupAirfieldId
    )!;
    isolate(ac.aircraftId);
    store.applyAction('assignAircraftToMission', {
      missionId: planned.missionId,
      aircraftId: ac.aircraftId,
    });
    expect(ac.activeLeg).toBe('TO_PICKUP');
    expect(ac.payloadLbs).toBe(0);
    const stockBefore = airfield('RPLI').cargoStockLbs;
    store.applyAction('divertAircraft', {
      aircraftId: ac.aircraftId,
      alternateAirfieldId: 'RPLI',
      reason: 'test',
    });
    stepUntil(() => ac.assignedMissionId === null);
    expect(airfield('RPLI').cargoStockLbs).toBe(stockBefore);
  });
});

describe('known defects: fuel', () => {
  it.fails('R3.2 lets fuel reach zero', () => {
    const ac = isolate('MV250-01');
    ac.fuelLbs = 1;
    sim.step(600);
    expect(ac.fuelLbs).toBe(0);
  });
});

describe('known defects: action checks', () => {
  it.fails('R2.3 refuses to divert an aircraft that is on the ground', () => {
    const ac = readyAircraft();
    expect(() =>
      store.applyAction('divertAircraft', {
        aircraftId: ac.aircraftId,
        alternateAirfieldId: 'RPLI',
        reason: 'test',
      })
    ).toThrow();
  });

  it.fails('R2.5 leaves nothing behind when a create is rejected', () => {
    const missions = store.missions.length;
    const plans = store.flightPlans.length;
    expect(() =>
      store.applyAction('createTransportMission', {
        pickupAirfieldId: 'RPLC',
        deliveryAirfieldId: 'RPUR',
        cargoCategory: 'FOOD_MRE',
        cargoDescription: 'test',
        cargoWeightLbs: 500,
        jmicCount: 1,
        deliveryMethod: 'VTOL_LAND_UNLOAD',
        priority: 'ROUTINE',
        assignedAircraftId: 'NO-SUCH-AIRCRAFT',
      })
    ).toThrow(/not found/);
    expect(store.missions.length).toBe(missions);
    expect(store.flightPlans.length).toBe(plans);
  });

  it.fails('R2.3 refuses to assign an aircraft that lacks the fuel to reach pickup', () => {
    const planned = store.missions.find((m) => m.status === 'PLANNED')!;
    const ac = store.aircraft.find(
      (a) => a.status === 'READY' && a.currentAirfieldId !== planned.pickupAirfieldId
    )!;
    ac.fuelLbs = 1;
    expect(() =>
      store.applyAction('assignAircraftToMission', {
        missionId: planned.missionId,
        aircraftId: ac.aircraftId,
      })
    ).toThrow();
  });

  it.fails('R2.3 refuses a reroute that is longer than the range at this payload', () => {
    const ac = aircraft('MV250-01');
    const msn = mission(ac.assignedMissionId);
    const fp = store.flightPlans.find((f) => f.flightPlanId === ac.activeFlightPlanId)!;
    msn.cargoWeightLbs = 2000; // 250 nm limit
    expect(fp.totalDistanceNm).toBeGreaterThan(250);
    expect(() =>
      store.applyAction('rerouteFlightPlan', {
        flightPlanId: fp.flightPlanId,
        routeType: 'COASTAL_LOW_LEVEL',
        cruiseAltitudeFt: 4500,
      })
    ).toThrow();
  });

  it.fails('R2.3 refuses a divert the aircraft does not have the fuel to fly', () => {
    const ac = aircraft('MV250-01');
    ac.fuelLbs = 1;
    expect(() =>
      store.applyAction('divertAircraft', {
        aircraftId: ac.aircraftId,
        alternateAirfieldId: 'RPVP',
        reason: 'test',
      })
    ).toThrow();
  });
});
