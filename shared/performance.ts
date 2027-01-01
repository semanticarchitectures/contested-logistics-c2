import fleetData from './fleetClasses.json';
import type { Airfield, DeliveryMethod } from './types';

/**
 * Performance model for the notional cargo fleet (spec: notional-cargo-fleet, design "Fuel and range
 * model" and "Mission check"). Values come only from fleetClasses.json.
 *
 * Simplifications: no wind effect; takeoff and landing burn is inside the range curve; burn does not
 * vary with speed or altitude.
 */

export type VehicleClass = 'NCU-S' | 'NCU-M' | 'NCU-L';

/** Smallest first: callers rely on this order to pick the smallest feasible class. */
export const VEHICLE_CLASSES: readonly VehicleClass[] = ['NCU-S', 'NCU-M', 'NCU-L'];

/** A value and where it came from: a URL, or "representative". */
export interface Sourced<T> {
  value: T;
  source: string;
  /** False when the cited document has not been opened and checked by a person. */
  verified?: boolean;
  note?: string;
}

export interface RangePoint extends Omit<Sourced<number>, 'value'> {
  payloadLbs: number;
  rangeNm: number;
}

export interface FleetClass {
  name: string;
  description: string;
  maxPayloadLbs: Sourced<number>;
  rangeCurve: RangePoint[];
  cruiseKts: Sourced<number>;
  burnLbsPerNm: Sourced<number>;
  maxVolumeCuFt: Sourced<number>;
  maxJmic: Sourced<number>;
  verticalLanding: Sourced<boolean>;
  /** Null when the class never uses a runway. */
  minRunwayFt: Sourced<number | null>;
  deliveryMethods: Sourced<DeliveryMethod[]>;
}

export const FLEET = fleetData as {
  reserveHours: Sourced<number>;
  classes: Record<VehicleClass, FleetClass>;
};

/** Standard planning density for JP-8. Representative. */
export const JP8_LBS_PER_GAL = 6.7;

const EARTH_RADIUS_NM = 3440.065;
const EPSILON = 1e-6;

interface Position {
  latitude: number;
  longitude: number;
}

export function distanceNm(a: Position, b: Position): number {
  const rad = Math.PI / 180;
  const dLat = (b.latitude - a.latitude) * rad;
  const dLon = (b.longitude - a.longitude) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(dLon / 2) ** 2;
  return EARTH_RADIUS_NM * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

/** Maximum range at a payload, interpolated on the class curve. Zero outside the payload limits. */
export function rangeNm(cls: VehicleClass, payloadLbs: number): number {
  const curve = FLEET.classes[cls].rangeCurve;
  if (!(payloadLbs >= 0)) return 0;
  for (let i = 1; i < curve.length; i++) {
    const a = curve[i - 1];
    const b = curve[i];
    if (payloadLbs <= b.payloadLbs) {
      const t = (payloadLbs - a.payloadLbs) / (b.payloadLbs - a.payloadLbs);
      return a.rangeNm + (b.rangeNm - a.rangeNm) * t;
    }
  }
  return 0;
}

export function burnLbs(cls: VehicleClass, nm: number): number {
  return FLEET.classes[cls].burnLbsPerNm.value * nm;
}

export function reserveLbs(cls: VehicleClass): number {
  return burnLbs(cls, FLEET.classes[cls].cruiseKts.value * FLEET.reserveHours.value);
}

/** Most fuel that can be loaded with a payload: enough to fly its range and land with the reserve. */
export function takeoffFuelLbs(cls: VehicleClass, payloadLbs: number): number {
  return reserveLbs(cls) + burnLbs(cls, rangeNm(cls, payloadLbs));
}

export function fuelCapacityLbs(cls: VehicleClass): number {
  return takeoffFuelLbs(cls, 0);
}

export type MissionLimit =
  | 'PAYLOAD'
  | 'VOLUME'
  | 'JMIC'
  | 'DELIVERY_METHOD'
  | 'RUNWAY'
  | 'FLIGHT_TO_PICKUP'
  | 'LOADED_FLIGHT'
  | 'RECOVERY'
  | 'PARKING'
  | 'PICKUP_STOCK';

/** A check passes when `actual` is at most `allowed`. */
export interface MissionCheck {
  limit: MissionLimit;
  actual: number;
  allowed: number;
  pass: boolean;
  detail: string;
}

/** Runway parking is optional until airfields carry it (task 5.1); missing means none. */
export type MissionAirfield = Pick<
  Airfield,
  | 'airfieldId'
  | 'latitude'
  | 'longitude'
  | 'runwayLengthFt'
  | 'runwayStatus'
  | 'vtolPadsTotal'
  | 'vtolPadsOccupied'
  | 'jp8ReserveGal'
  | 'cargoStockLbs'
> & { runwaySpotsTotal?: number; runwaySpotsOccupied?: number };

export interface MissionRequest {
  vehicleClass: VehicleClass;
  /** Omit to ask whether the class could fly it from the pickup site. */
  aircraft?: Position & { fuelLbs: number; currentAirfieldId: string | null };
  cargoWeightLbs: number;
  cargoVolumeCuFt: number;
  jmicCount: number;
  deliveryMethod: DeliveryMethod;
  pickup: MissionAirfield;
  delivery: MissionAirfield;
  /** Planned route from pickup to delivery, including any weather deviation. */
  loadedRouteNm: number;
  airfields: readonly MissionAirfield[];
  /** Pickup stock already promised to other missions. */
  committedStockLbs?: number;
}

export interface MissionEvaluation {
  feasible: boolean;
  checks: MissionCheck[];
}

function usableRunwayFt(field: MissionAirfield): number {
  return field.runwayStatus === 'OPEN' ? field.runwayLengthFt : 0;
}

export function canLand(cls: VehicleClass, field: MissionAirfield): boolean {
  const c = FLEET.classes[cls];
  if (c.verticalLanding.value) return field.vtolPadsTotal > 0;
  return c.minRunwayFt.value !== null && usableRunwayFt(field) >= c.minRunwayFt.value;
}

function fuelStockLbs(field: MissionAirfield): number {
  return field.jp8ReserveGal * JP8_LBS_PER_GAL;
}

/** A site where the class can land and fill its tanks. */
function isRefuelingSite(cls: VehicleClass, field: MissionAirfield): boolean {
  return canLand(cls, field) && fuelStockLbs(field) >= fuelCapacityLbs(cls);
}

/** Checks a mission against one class and reports every limit, passed or failed. */
export function evaluateMission(req: MissionRequest): MissionEvaluation {
  const cls = req.vehicleClass;
  const c = FLEET.classes[cls];
  const { pickup, delivery } = req;
  const airdrop = req.deliveryMethod === 'LOW_ALTITUDE_AIRDROP';
  const reserve = reserveLbs(cls);
  const checks: MissionCheck[] = [];

  // Comparing this way round makes NaN fail.
  const check = (limit: MissionLimit, actual: number, allowed: number, detail: string) =>
    checks.push({ limit, actual, allowed, pass: actual <= allowed + EPSILON, detail });

  const validWeight = Number.isFinite(req.cargoWeightLbs) && req.cargoWeightLbs > 0;
  check(
    'PAYLOAD',
    validWeight ? req.cargoWeightLbs : NaN,
    c.maxPayloadLbs.value,
    validWeight ? `${cls} carries at most ${c.maxPayloadLbs.value} lb` : 'Cargo weight must be above zero'
  );
  check(
    'VOLUME',
    req.cargoVolumeCuFt >= 0 ? req.cargoVolumeCuFt : NaN,
    c.maxVolumeCuFt.value,
    `${cls} holds at most ${c.maxVolumeCuFt.value} cu ft`
  );
  check(
    'JMIC',
    Number.isInteger(req.jmicCount) && req.jmicCount >= 0 ? req.jmicCount : NaN,
    c.maxJmic.value,
    `${cls} holds at most ${c.maxJmic.value} JMIC`
  );
  check(
    'DELIVERY_METHOD',
    c.deliveryMethods.value.includes(req.deliveryMethod) ? 0 : 1,
    0,
    `${cls} delivers by ${c.deliveryMethods.value.join(', ')}`
  );

  // Runway: every runway takeoff or landing on the mission.
  const runwayFields: MissionAirfield[] = [];
  if (!c.verticalLanding.value) {
    runwayFields.push(pickup);
    if (!airdrop) runwayFields.push(delivery);
  } else if (req.deliveryMethod === 'CTOL_RUNWAY_UNLOAD') {
    runwayFields.push(delivery);
  }
  const shortest = runwayFields.length ? Math.min(...runwayFields.map(usableRunwayFt)) : Infinity;
  const neededRunway = runwayFields.length ? c.minRunwayFt.value ?? Infinity : 0;
  check(
    'RUNWAY',
    neededRunway,
    shortest,
    runwayFields.length
      ? `Needs ${neededRunway} ft of open runway at ${runwayFields.map((f) => f.airfieldId).join(', ')}`
      : 'No runway needed'
  );

  // Flight to pickup, flown empty.
  const atPickup = !req.aircraft || req.aircraft.currentAirfieldId === pickup.airfieldId;
  const toPickupNm = atPickup ? 0 : distanceNm(req.aircraft!, pickup);
  const fuelNow = req.aircraft ? req.aircraft.fuelLbs : reserve;
  check(
    'FLIGHT_TO_PICKUP',
    atPickup ? 0 : burnLbs(cls, toPickupNm) + reserve,
    atPickup ? 0 : fuelNow,
    atPickup ? 'Already at pickup' : `Fuel for ${Math.round(toPickupNm)} nm to pickup, plus reserve`
  );

  // Loaded flight. Fuel at takeoff is capped by payload, and topped up only from fuel on site.
  const maxTakeoffFuel = takeoffFuelLbs(cls, req.cargoWeightLbs);
  const fuelAtPickup = Math.max(0, fuelNow - burnLbs(cls, toPickupNm));
  const takeoffFuel = Math.min(maxTakeoffFuel, fuelAtPickup + fuelStockLbs(pickup));
  const allowedNm = Math.max(0, (takeoffFuel - reserve) / c.burnLbsPerNm.value);
  check(
    'LOADED_FLIGHT',
    req.loadedRouteNm >= 0 ? req.loadedRouteNm : NaN,
    allowedNm,
    `${cls} can fly ${Math.round(allowedNm)} nm with this load and the fuel available at ${pickup.airfieldId}`
  );

  // Recovery: after delivery, reach somewhere it can refuel.
  const recoveryNm = Math.min(
    Infinity,
    ...req.airfields.filter((f) => isRefuelingSite(cls, f)).map((f) => distanceNm(delivery, f))
  );
  const fuelAfter = Math.max(0, takeoffFuel - burnLbs(cls, req.loadedRouteNm));
  const fuelOnSite = airdrop
    ? 0
    : Math.min(fuelStockLbs(delivery), Math.max(0, fuelCapacityLbs(cls) - fuelAfter));
  check(
    'RECOVERY',
    burnLbs(cls, recoveryNm) + reserve,
    fuelAfter + fuelOnSite,
    Number.isFinite(recoveryNm)
      ? `Fuel for ${Math.round(recoveryNm)} nm to the nearest refueling site, plus reserve`
      : `No refueling site for ${cls}`
  );

  // Parking: each site it lands at and is not already parked at.
  const landings = [...(atPickup ? [] : [pickup]), ...(airdrop ? [] : [delivery])];
  const full = landings.filter((f) => {
    const free = c.verticalLanding.value
      ? f.vtolPadsTotal - f.vtolPadsOccupied
      : (f.runwaySpotsTotal ?? 0) - (f.runwaySpotsOccupied ?? 0);
    return free < 1;
  });
  check(
    'PARKING',
    full.length,
    0,
    full.length ? `No free spot at ${full.map((f) => f.airfieldId).join(', ')}` : 'Spots are free'
  );

  check(
    'PICKUP_STOCK',
    req.cargoWeightLbs,
    pickup.cargoStockLbs - (req.committedStockLbs ?? 0),
    `Uncommitted stock at ${pickup.airfieldId}`
  );

  return { feasible: checks.every((x) => x.pass), checks };
}

/** Evaluates every class, smallest first (R2.6). */
export function evaluateAllClasses(
  req: Omit<MissionRequest, 'vehicleClass' | 'aircraft'>
): Array<MissionEvaluation & { vehicleClass: VehicleClass }> {
  return VEHICLE_CLASSES.map((vehicleClass) => ({
    vehicleClass,
    ...evaluateMission({ ...req, vehicleClass }),
  }));
}
