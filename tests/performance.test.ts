import { describe, expect, it } from 'vitest';
import {
  FLEET,
  JP8_LBS_PER_GAL,
  VEHICLE_CLASSES,
  burnLbs,
  evaluateAllClasses,
  evaluateMission,
  fuelCapacityLbs,
  rangeNm,
  reserveLbs,
  takeoffFuelLbs,
  type MissionAirfield,
  type MissionLimit,
  type MissionRequest,
  type VehicleClass,
} from '../shared/performance';
import { FoundryOntologyStore } from '../server/ontologyStore';

const NM_PER_DEG_LAT = (Math.PI / 180) * 3440.065;

function field(id: string, nmNorth: number, extra: Partial<MissionAirfield> = {}): MissionAirfield {
  return {
    airfieldId: id,
    latitude: nmNorth / NM_PER_DEG_LAT,
    longitude: 0,
    runwayLengthFt: 8000,
    runwayStatus: 'OPEN',
    vtolPadsTotal: 4,
    vtolPadsOccupied: 0,
    runwaySpotsTotal: 2,
    runwaySpotsOccupied: 0,
    jp8ReserveGal: 100_000,
    cargoStockLbs: 200_000,
    ...extra,
  };
}

function request(cls: VehicleClass, extra: Partial<MissionRequest> = {}): MissionRequest {
  const pickup = extra.pickup ?? field('HUB', 0);
  const delivery = extra.delivery ?? field('SITE', 50);
  return {
    vehicleClass: cls,
    cargoWeightLbs: 200,
    cargoVolumeCuFt: 10,
    jmicCount: 0,
    deliveryMethod: cls === 'NCU-L' ? 'CTOL_RUNWAY_UNLOAD' : 'VTOL_LAND_UNLOAD',
    loadedRouteNm: 50,
    airfields: [pickup, delivery],
    ...extra,
    pickup,
    delivery,
  };
}

const failed = (req: MissionRequest): MissionLimit[] =>
  evaluateMission(req).checks.filter((c) => !c.pass).map((c) => c.limit);

describe('fleet class data', () => {
  it('R1.3 gives every value a source, and flags cited values nobody has checked', () => {
    let count = 0;
    const visit = (node: unknown): void => {
      if (Array.isArray(node)) return node.forEach(visit);
      if (!node || typeof node !== 'object') return;
      const o = node as Record<string, unknown>;
      if ('value' in o || 'rangeNm' in o) {
        count++;
        expect(o.source).toMatch(/^(representative$|https:\/\/)/);
        if (o.source !== 'representative') expect(typeof o.verified).toBe('boolean');
        return;
      }
      Object.values(o).forEach(visit);
    };
    visit(FLEET);
    expect(count).toBe(1 + 3 * 8 + 2 + 3 + 3);
  });

  it('has curves that start empty, end at maximum payload, and fall as payload rises', () => {
    for (const cls of VEHICLE_CLASSES) {
      const { rangeCurve, maxPayloadLbs } = FLEET.classes[cls];
      expect(rangeCurve[0].payloadLbs).toBe(0);
      expect(rangeCurve.at(-1)!.payloadLbs).toBe(maxPayloadLbs.value);
      for (let i = 1; i < rangeCurve.length; i++) {
        expect(rangeCurve[i].payloadLbs).toBeGreaterThan(rangeCurve[i - 1].payloadLbs);
        expect(rangeCurve[i].rangeNm).toBeLessThan(rangeCurve[i - 1].rangeNm);
      }
    }
  });

  it('matches the fuel capacities in the design', () => {
    expect(Math.round(fuelCapacityLbs('NCU-S'))).toBe(132);
    expect(Math.round(fuelCapacityLbs('NCU-M'))).toBe(1100);
    expect(Math.round(fuelCapacityLbs('NCU-L'))).toBe(37338);
  });
});

describe('range and fuel', () => {
  it('interpolates, and gives no range outside the payload limits', () => {
    expect(rangeNm('NCU-S', 150)).toBe(150);
    expect(rangeNm('NCU-M', 1500)).toBe(500);
    expect(rangeNm('NCU-L', 38500)).toBe(1300);
    for (const bad of [-1, NaN, 2001]) expect(rangeNm('NCU-M', bad)).toBe(0);
  });

  it.each(VEHICLE_CLASSES)('R3.1 %s lands with its reserve after flying its full range', (cls) => {
    for (const { payloadLbs, rangeNm: nm } of FLEET.classes[cls].rangeCurve) {
      const left = takeoffFuelLbs(cls, payloadLbs) - burnLbs(cls, nm);
      expect(Math.abs(left - reserveLbs(cls))).toBeLessThan(fuelCapacityLbs(cls) * 0.01);
    }
  });
});

describe('evaluateMission', () => {
  it.each(VEHICLE_CLASSES)('passes an easy %s mission and reports all ten limits', (cls) => {
    const result = evaluateMission(request(cls));
    expect(result.checks.filter((c) => !c.pass)).toEqual([]);
    expect(result.feasible).toBe(true);
    expect(new Set(result.checks.map((c) => c.limit)).size).toBe(10);
  });

  it.each(VEHICLE_CLASSES)('holds %s to payload, volume and JMIC limits', (cls) => {
    const c = FLEET.classes[cls];
    const at = {
      cargoWeightLbs: c.maxPayloadLbs.value,
      cargoVolumeCuFt: c.maxVolumeCuFt.value,
      jmicCount: c.maxJmic.value,
    };
    expect(failed(request(cls, at))).toEqual([]);
    expect(failed(request(cls, { ...at, cargoWeightLbs: at.cargoWeightLbs + 1 }))).toContain('PAYLOAD');
    expect(failed(request(cls, { ...at, cargoVolumeCuFt: at.cargoVolumeCuFt + 1 }))).toEqual(['VOLUME']);
    expect(failed(request(cls, { ...at, jmicCount: at.jmicCount + 1 }))).toEqual(['JMIC']);
  });

  it.each(VEHICLE_CLASSES)('holds %s to its range at the payload', (cls) => {
    const max = FLEET.classes[cls].maxPayloadLbs.value;
    const nm = rangeNm(cls, max);
    const at = (loadedRouteNm: number) =>
      failed(request(cls, { cargoWeightLbs: max, loadedRouteNm, delivery: field('SITE', nm) }));
    expect(at(nm)).toEqual([]);
    expect(at(nm + 1)).toContain('LOADED_FLIGHT');
  });

  it('rejects zero, negative and non-numeric cargo', () => {
    for (const cargoWeightLbs of [0, -5, NaN, Infinity]) {
      expect(failed(request('NCU-M', { cargoWeightLbs }))).toContain('PAYLOAD');
    }
    expect(failed(request('NCU-M', { cargoVolumeCuFt: NaN }))).toEqual(['VOLUME']);
    expect(failed(request('NCU-M', { jmicCount: 1.5 }))).toEqual(['JMIC']);
  });

  it('rejects delivery methods the class does not have', () => {
    expect(failed(request('NCU-S', { deliveryMethod: 'SLING_LOAD_RELEASE' }))).toEqual(['DELIVERY_METHOD']);
    expect(failed(request('NCU-L', { deliveryMethod: 'VTOL_LAND_UNLOAD' }))).toEqual(['DELIVERY_METHOD']);
  });

  it('R4.1 needs an open runway of 3,000 ft for NCU-L at pickup and delivery', () => {
    const site = (e: Partial<MissionAirfield>) => field('SITE', 50, e);
    expect(failed(request('NCU-L', { delivery: site({ runwayLengthFt: 3000 }) }))).toEqual([]);
    expect(failed(request('NCU-L', { delivery: site({ runwayLengthFt: 2999 }) }))).toEqual(['RUNWAY']);
    expect(failed(request('NCU-L', { delivery: site({ runwayStatus: 'OBSTRUCTED' }) }))).toEqual(['RUNWAY']);
    expect(failed(request('NCU-L', { pickup: field('HUB', 0, { runwayLengthFt: 2999 }) }))).toEqual(['RUNWAY']);
  });

  it('R4.2 lets NCU-L airdrop where it cannot land', () => {
    const delivery = field('LZ', 50, {
      runwayLengthFt: 0,
      runwayStatus: 'NONE_VTOL_PAD',
      runwaySpotsTotal: 0,
      jp8ReserveGal: 0,
    });
    expect(failed(request('NCU-L', { delivery, deliveryMethod: 'LOW_ALTITUDE_AIRDROP' }))).toEqual([]);
  });

  it('R2.4 counts the flight to pickup and the reserve', () => {
    const need = burnLbs('NCU-M', 100) + reserveLbs('NCU-M');
    const from = (fuelLbs: number) =>
      failed(
        request('NCU-M', {
          aircraft: { ...field('X', -100), fuelLbs, currentAirfieldId: 'X' },
        })
      );
    expect(from(need + 0.01)).toEqual([]);
    expect(from(need - 0.01)).toEqual(['FLIGHT_TO_PICKUP']);
  });

  it('R2.4 does not assume fuel that the pickup site does not have', () => {
    const pickup = field('HUB', 0, { jp8ReserveGal: 0 });
    const aircraft = { ...pickup, fuelLbs: reserveLbs('NCU-M') + 1, currentAirfieldId: 'HUB' };
    expect(failed(request('NCU-M', { pickup, aircraft }))).toEqual(['LOADED_FLIGHT']);
  });

  it('R2.4 refuses a delivery the aircraft could not recover from', () => {
    // 2,000 lb allows 250 nm of fuel. The site is 200 nm out with no fuel, so it cannot get back.
    const far = (gal: number) => field('LZ', 200, { jp8ReserveGal: gal });
    const at = (gal: number) =>
      failed(request('NCU-M', { cargoWeightLbs: 2000, loadedRouteNm: 200, delivery: far(gal) }));
    expect(at(0)).toEqual(['RECOVERY']);
    const shortfallGal = burnLbs('NCU-M', 150) / JP8_LBS_PER_GAL;
    expect(at(shortfallGal + 0.01)).toEqual([]);
    expect(at(shortfallGal - 0.01)).toEqual(['RECOVERY']);
  });

  it('needs a free spot of the right kind, except where already parked', () => {
    const noPads = { vtolPadsOccupied: 4 };
    expect(failed(request('NCU-M', { delivery: field('SITE', 50, noPads) }))).toEqual(['PARKING']);
    expect(failed(request('NCU-L', { delivery: field('SITE', 50, noPads) }))).toEqual([]);
    expect(
      failed(request('NCU-L', { delivery: field('SITE', 50, { runwaySpotsOccupied: 2 }) }))
    ).toEqual(['PARKING']);
    const pickup = field('HUB', 0, noPads);
    const aircraft = { ...pickup, fuelLbs: 500, currentAirfieldId: 'HUB' };
    expect(failed(request('NCU-M', { pickup, aircraft }))).toEqual([]);
  });

  it('counts only uncommitted stock at pickup', () => {
    const pickup = field('HUB', 0, { cargoStockLbs: 1000 });
    const at = (committedStockLbs: number) =>
      failed(request('NCU-M', { pickup, cargoWeightLbs: 400, committedStockLbs }));
    expect(at(600)).toEqual([]);
    expect(at(601)).toEqual(['PICKUP_STOCK']);
  });

  it('R2.6 reports which classes can fly a mission', () => {
    const { vehicleClass: _, ...req } = request('NCU-M', {
      cargoWeightLbs: 1500,
      deliveryMethod: 'LOW_ALTITUDE_AIRDROP',
    });
    const ok = evaluateAllClasses(req).filter((r) => r.feasible).map((r) => r.vehicleClass);
    expect(ok).toEqual(['NCU-M', 'NCU-L']);
  });
});

describe('seed scenario', () => {
  it('keeps every seeded mission within NCU-M flight limits', () => {
    const store = new FoundryOntologyStore();
    const byId = new Map(store.airfields.map((a) => [a.airfieldId, a]));
    for (const m of store.missions) {
      const plan = store.flightPlans.find((f) => f.flightPlanId === m.flightPlanId)!;
      const { checks } = evaluateMission({
        ...m,
        vehicleClass: 'NCU-M',
        pickup: byId.get(m.pickupAirfieldId)!,
        delivery: byId.get(m.deliveryAirfieldId)!,
        loadedRouteNm: plan.totalDistanceNm,
        airfields: store.airfields,
      });
      const flight = checks.filter((c) => !c.pass && c.limit !== 'PARKING').map((c) => c.limit);
      expect(flight, m.missionId).toEqual([]);
    }
  });
});
