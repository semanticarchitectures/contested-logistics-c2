import { describe, expect, it } from 'vitest';
import {
  NCU_M_SPECS,
  assessWeatherRisk,
  buildFlightPlanRoute,
  evaluateRangeEnvelope,
  maxRangeForPayloadNm,
} from '../shared/routing';
import { FoundryOntologyStore } from '../server/ontologyStore';
import { TheaterSimulationEngine } from '../server/simulationEngine';
import {
  computeMaxRangeNm,
  validateTransportMissionInput,
} from '../foundry/functions/src/index';
import { normalizeFoundryObject } from '../src/osdk/client';
import type { Airfield, FlightPlan } from '../shared/types';

describe('NCU-M Performance Envelope & Foundry Functions', () => {
  it('enforces the payload-range curve (250nm @ 2000lb, 750nm @ 1000lb, 1300nm @ 0lb)', () => {
    expect(maxRangeForPayloadNm(2000)).toBe(250);
    expect(maxRangeForPayloadNm(1000)).toBe(750);
    expect(maxRangeForPayloadNm(0)).toBe(1300);
    expect(computeMaxRangeNm(1500)).toBe(500);

    expect(evaluateRangeEnvelope(220, 2000).feasible).toBe(true);
    expect(evaluateRangeEnvelope(220, 2000).status).toBe('WITHIN_RANGE');
    expect(evaluateRangeEnvelope(450, 1000).feasible).toBe(true);
    expect(evaluateRangeEnvelope(450, 1000).status).toBe('WITHIN_RANGE');
    expect(evaluateRangeEnvelope(225, 2000).status).toBe('WITHIN_RANGE'); // exactly 90%
    expect(evaluateRangeEnvelope(226, 2000).status).toBe('NEAR_LIMIT');
    expect(evaluateRangeEnvelope(1100, 200).status).toBe('NEAR_LIMIT');
    expect(evaluateRangeEnvelope(450, 2000).feasible).toBe(false);
    expect(evaluateRangeEnvelope(450, 2000).status).toBe('EXCEEDS_ENVELOPE');
  });

  it('validates Foundry Functions rules for payload, JMIC slots, range, and runway status', () => {
    expect(
      validateTransportMissionInput({
        distanceNm: 180,
        cargoWeightLbs: 2200,
        jmicCount: 2,
        destinationRunwayStatus: 'OPEN',
        deliveryMethod: 'VTOL_LAND_UNLOAD',
      }).success
    ).toBe(false);

    expect(
      validateTransportMissionInput({
        distanceNm: 180,
        cargoWeightLbs: 1200,
        jmicCount: 4,
        destinationRunwayStatus: 'OPEN',
        deliveryMethod: 'VTOL_LAND_UNLOAD',
      }).success
    ).toBe(false);

    expect(
      validateTransportMissionInput({
        distanceNm: 120,
        cargoWeightLbs: 1500,
        jmicCount: 2,
        destinationRunwayStatus: 'NONE_VTOL_PAD',
        deliveryMethod: 'CTOL_RUNWAY_UNLOAD',
      }).success
    ).toBe(false);

    expect(
      validateTransportMissionInput({
        distanceNm: 120,
        cargoWeightLbs: 1500,
        jmicCount: 2,
        destinationRunwayStatus: 'NONE_VTOL_PAD',
        deliveryMethod: 'VTOL_LAND_UNLOAD',
      }).success
    ).toBe(true);
  });

  it('detects active weather hazard intersections and computes weather-avoidance deviations', () => {
    const store = new FoundryOntologyStore();
    const clark = store.airfields.find((a) => a.airfieldId === 'RPLC')!;
    const bontoc = store.airfields.find((a) => a.airfieldId === 'LZ-BONTOC')!;

    const route = buildFlightPlanRoute({
      origin: clark,
      destination: bontoc,
      routeType: 'WEATHER_AVOIDANCE_CORRIDOR',
      payloadLbs: 1400,
      deliveryMethod: 'SLING_LOAD_RELEASE',
      hazards: store.weatherHazards,
      cruiseAltitudeFt: 11500,
    });

    expect(route.waypoints.some((w) => w.action === 'WEATHER_DEVIATION')).toBe(true);
    expect(route.cruiseAltitudeFt).toBe(11500);
    const wx = assessWeatherRisk(route.waypoints, store.weatherHazards);
    expect(['LOW', 'MODERATE', 'HIGH']).toContain(wx.risk);
  });
});

describe('Palantir Foundry Ontology Store, OSDK v2 Queries & All 7 Actions', () => {
  it('initializes exactly 50 NCU-M aircraft, 18 Philippine airfields/LZs, and active Luzon missions', () => {
    const store = new FoundryOntologyStore();
    expect(store.aircraft).toHaveLength(50);
    expect(store.airfields).toHaveLength(18);
    expect(store.missions.length).toBeGreaterThanOrEqual(30);
    expect(store.flightPlans.length).toBe(store.missions.length);
    expect(store.c2Messages.length).toBeGreaterThan(0);

    const southernHubs = store.airfields.filter((a) => a.role === 'SOUTHERN_SUPPLY_HUB');
    expect(southernHubs.length).toBeGreaterThanOrEqual(4);
    expect(store.aircraft.every((a) => a.maxPayloadLbs === NCU_M_SPECS.maxPayloadLbs)).toBe(true);
  });

  it('supports OSDK v2 fetchObjects ($where, $orderBy, $pageSize) and getObject', () => {
    const store = new FoundryOntologyStore();

    const readyPage = store.fetchObjects('CargoUas', {
      where: { status: 'READY' },
      orderBy: { fuelLbs: 'desc' },
      pageSize: 5,
    });
    expect(readyPage.data).toHaveLength(5);
    expect(readyPage.totalCount).toBeGreaterThan(5);
    expect(readyPage.nextPageToken).toBe('5');
    expect(readyPage.data.every((a) => a.status === 'READY')).toBe(true);
    expect(Number(readyPage.data[0].fuelLbs)).toBeGreaterThanOrEqual(
      Number(readyPage.data[4].fuelLbs)
    );

    const baler = store.getObject('Airfield', 'RPUR');
    expect(baler).toBeDefined();
    expect(baler?.typhoonDamageLevel).toBe('CATASTROPHIC');
    expect(store.getObject('WeatherHazard', 'WX-AMIHAN-CORE')).toBeDefined();
    expect(store.getObject('CargoDemand', 'DEM-001')).toBeDefined();
    expect(store.getObject('CargoUas', 'NCU-M-01')).toBeDefined();
    expect(store.getObject('TransportMission', 'MSN-LL-001')).toBeDefined();
    expect(store.getObject('FlightPlan', 'FP-LL-001')).toBeDefined();
    expect(store.getObject('C2Message', 'C2-0001')).toBeDefined();
  });

  it('rejects invalid createTransportMission inputs (CTOL to austere LZ, overweight range, same origin/dest, >3 JMIC)', () => {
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
    ).toThrow(/exceeds NCU-M payload-range envelope/);

    expect(() =>
      store.applyAction('createTransportMission', {
        pickupAirfieldId: 'RPLC',
        deliveryAirfieldId: 'RPLC',
        cargoCategory: 'FOOD_MRE',
        cargoDescription: 'Same site',
        cargoWeightLbs: 500,
        jmicCount: 1,
        deliveryMethod: 'VTOL_LAND_UNLOAD',
        priority: 'ROUTINE',
      })
    ).toThrow(/must be distinct/);

    expect(() =>
      store.applyAction('createTransportMission', {
        pickupAirfieldId: 'RPLC',
        deliveryAirfieldId: 'RPUR',
        cargoCategory: 'FOOD_MRE',
        cargoDescription: 'Too many JMICs',
        cargoWeightLbs: 1000,
        jmicCount: 4,
        deliveryMethod: 'VTOL_LAND_UNLOAD',
        priority: 'ROUTINE',
      })
    ).toThrow(/exceeds NCU-M cabin limit/);
  });

  it('executes assignAircraftToMission on a PLANNED mission and rejects non-READY aircraft', () => {
    const store = new FoundryOntologyStore();
    const planned = store.missions.find((m) => m.status === 'PLANNED')!;
    const readyAc = store.aircraft.find((a) => a.status === 'READY')!;
    const busyAc = store.aircraft.find((a) => a.status === 'IN_FLIGHT')!;

    expect(() =>
      store.applyAction('assignAircraftToMission', {
        missionId: planned.missionId,
        aircraftId: busyAc.aircraftId,
      })
    ).toThrow(/select a READY NCU-M/);

    const res = store.applyAction('assignAircraftToMission', {
      missionId: planned.missionId,
      aircraftId: readyAc.aircraftId,
    });
    expect(res.validation.result).toBe('VALID');
    expect(planned.assignedAircraftId).toBe(readyAc.aircraftId);
    expect(['EN_ROUTE_PICKUP', 'LOADING']).toContain(planned.status);
    expect(store.c2Messages[0].messageType).toBe('TASKING_ORDER');
    expect(store.c2Messages[0].aircraftId).toBe(readyAc.aircraftId);
  });

  it('executes rerouteFlightPlan, clears EMERGENCY on re-routed aircraft, and emits FLIGHT_PLAN_AUTH', () => {
    const store = new FoundryOntologyStore();
    const emergencyAc = store.aircraft.find((a) => a.aircraftId === 'NCU-M-15')!;
    expect(emergencyAc.status).toBe('EMERGENCY');
    const fpId = emergencyAc.activeFlightPlanId!;

    const res = store.applyAction('rerouteFlightPlan', {
      flightPlanId: fpId,
      routeType: 'COASTAL_LOW_LEVEL',
      cruiseAltitudeFt: 4500,
    });
    expect(res.validation.result).toBe('VALID');

    const fp = store.flightPlans.find((f) => f.flightPlanId === fpId)!;
    expect(fp.routeType).toBe('COASTAL_LOW_LEVEL');
    expect(fp.cruiseAltitudeFt).toBe(4500);
    expect(emergencyAc.status).toBe('IN_FLIGHT');
    expect(emergencyAc.autonomyMode).toBe('AUTONOMOUS');
    expect(store.c2Messages[0].messageType).toBe('FLIGHT_PLAN_AUTH');
  });

  it('executes sendC2Message and acknowledgeC2Message actions', () => {
    const store = new FoundryOntologyStore();
    const beforeCount = store.c2Messages.length;

    const sent = store.applyAction('sendC2Message', {
      messageType: 'SITREP',
      priority: 'IMMEDIATE',
      sender: 'JTF-LUZON-C2 (CLARK)',
      recipient: 'LIFELINE-01',
      channel: 'SATCOM_BLOS',
      aircraftId: 'NCU-M-01',
      body: 'Confirm Baler Pad 2 clearance prior to VTOL descent.',
    });
    expect(sent.validation.result).toBe('VALID');
    expect(store.c2Messages.length).toBe(beforeCount + 1);

    const newMsg = store.c2Messages[0];
    expect(newMsg.acknowledged).toBe(false);

    const acked = store.applyAction('acknowledgeC2Message', {
      messageId: newMsg.messageId,
      acknowledgedBy: 'WATCH-OFFICER-ALPHA',
    });
    expect(acked.validation.result).toBe('VALID');
    expect(newMsg.acknowledged).toBe(true);
    expect(newMsg.acknowledgedBy).toBe('WATCH-OFFICER-ALPHA');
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
    expect(airborne.activeLeg).toBe('DIVERT');
  });

  it('advances 50-aircraft simulation ticks, respects pause state, completes deliveries, and resets cleanly', () => {
    const store = new FoundryOntologyStore();
    const sim = new TheaterSimulationEngine(store);

    // Pause check: tickCount must not advance while running === false
    store.simulation.running = false;
    sim.step(1);
    expect(store.simulation.tickCount).toBe(0);

    store.simulation.running = true;
    store.simulation.speedMultiplier = 60;
    const beforeDelivered = store.simulation.totalCargoDeliveredLbs;

    for (let i = 0; i < 120; i++) {
      sim.step(1);
    }

    expect(store.simulation.tickCount).toBe(120);
    expect(store.simulation.totalCargoDeliveredLbs).toBeGreaterThan(beforeDelivered);

    store.reset();
    expect(store.simulation.tickCount).toBe(0);
    expect(store.aircraft).toHaveLength(50);
    expect(store.missions.filter((m) => m.status === 'IN_TRANSIT').length).toBe(28);
  });

  it('normalizes live Palantir Foundry REST object payloads (waypointsJson, stringified arrays, empty FKs)', () => {
    const rawFp = {
      flightPlanId: 'FP-LL-001',
      missionId: 'MSN-LL-001',
      aircraftId: '',
      waypointsJson: JSON.stringify([
        { seq: 1, name: 'RPVM PAD', lat: 10.3072, lon: 123.9789, altitudeFt: 31, speedKts: 0, action: 'TAKEOFF_VTOL' },
        { seq: 2, name: 'RPUR LZ', lat: 15.7297, lon: 121.5, altitudeFt: 25, speedKts: 0, action: 'LAND_VTOL' },
      ]),
    };
    const fp = normalizeFoundryObject<FlightPlan>('FlightPlan', rawFp);
    expect(fp.aircraftId).toBeNull();
    expect(fp.waypoints).toHaveLength(2);
    expect(fp.waypoints[1].name).toBe('RPUR LZ');

    const rawAf = {
      airfieldId: 'RPUR',
      supportedDeliveryMethods: '["VTOL_LAND_UNLOAD","SLING_LOAD_RELEASE"]',
    };
    const af = normalizeFoundryObject<Airfield>('Airfield', rawAf);
    expect(af.supportedDeliveryMethods).toEqual(['VTOL_LAND_UNLOAD', 'SLING_LOAD_RELEASE']);
  });
});
