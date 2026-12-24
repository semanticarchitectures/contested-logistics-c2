import type {
  Airfield,
  DeliveryMethod,
  RangeEnvelopeStatus,
  RouteType,
  Waypoint,
  WeatherHazard,
} from './types';

/**
 * Authoritative BETA Technologies MV250 Performance Envelope
 * - Series Hybrid-Electric VTOL UAV (GE Aerospace 1.3 MW turbogenerator + Sikorsky Matrix Autonomy)
 * - Four fixed-pitch lift propellers + single variable-pitch pusher propeller
 * - Military fuel compatible: JP-8 / JP-5 / NATO F-34 / F-44
 */
export const MV250_SPECS = {
  model: 'BETA Technologies MV250',
  propulsion: 'Series Hybrid-Electric VTOL (GE 1.3 MW Turbogenerator)',
  autonomySuite: 'Sikorsky MATRIX™ Autonomous Flight Control',
  maxPayloadLbs: 2000,
  cabinVolumeCuFt: 250,
  maxJmicContainers: 3,
  cruiseSpeedKts: 175,
  ferrySpeedKts: 165,
  tacticalRangeFullPayloadNm: 250, // 2,000 lb payload
  intraTheaterRange1000LbNm: 750, // 1,000 lb payload
  ferryRangeZeroPayloadNm: 1300, // 0 lb payload / ISR ferry profile
  maxEnduranceHrs: 12,
  serviceCeilingFt: 20000,
  standardCruiseAltFt: 8500,
  maxFuelLbs: 1100, // JP-8 usable fuel
  baseFuelBurnLbsPerHr: 125, // Baseline cruise burn at ~175 kts
  vtolTransitionBurnLbs: 28, // Per vertical takeoff/landing cycle
  offboardPowerKw: 1000, // >1.0 MW available for ground units / airborne payloads
} as const;

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;
const EARTH_RADIUS_NM = 3440.065;

export function haversineDistanceNm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const dLat = (lat2 - lat1) * DEG_TO_RAD;
  const dLon = (lon2 - lon1) * DEG_TO_RAD;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * DEG_TO_RAD) *
      Math.cos(lat2 * DEG_TO_RAD) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_NM * c;
}

export function bearingDeg(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const phi1 = lat1 * DEG_TO_RAD;
  const phi2 = lat2 * DEG_TO_RAD;
  const lambda = (lon2 - lon1) * DEG_TO_RAD;
  const y = Math.sin(lambda) * Math.cos(phi2);
  const x =
    Math.cos(phi1) * Math.sin(phi2) -
    Math.sin(phi1) * Math.cos(phi2) * Math.cos(lambda);
  const deg = (Math.atan2(y, x) * RAD_TO_DEG + 360) % 360;
  return Math.round(deg);
}

/**
 * Computes max allowable range (nm) for a given cargo payload (lbs)
 * piecewise-linearly interpolated across the official MV250 payload-range curve:
 *   0 lbs     -> 1,300 nm (ferry)
 *   1,000 lbs -> 750 nm (intra-theater)
 *   2,000 lbs -> 250 nm (tactical full payload)
 */
export function maxRangeForPayloadNm(payloadLbs: number): number {
  const clamped = Math.max(0, Math.min(MV250_SPECS.maxPayloadLbs, payloadLbs));
  if (clamped <= 1000) {
    return 1300 - (clamped / 1000) * (1300 - 750);
  }
  return 750 - ((clamped - 1000) / 1000) * (750 - 250);
}

export function evaluateRangeEnvelope(
  distanceNm: number,
  payloadLbs: number
): {
  status: RangeEnvelopeStatus;
  maxAllowedNm: number;
  feasible: boolean;
} {
  const maxAllowedNm = maxRangeForPayloadNm(payloadLbs);
  if (payloadLbs > MV250_SPECS.maxPayloadLbs || distanceNm > maxAllowedNm) {
    return { status: 'EXCEEDS_ENVELOPE', maxAllowedNm, feasible: false };
  }
  if (distanceNm <= 250) {
    return { status: 'WITHIN_TACTICAL_250NM', maxAllowedNm, feasible: true };
  }
  if (distanceNm <= 750) {
    return { status: 'WITHIN_INTRA_THEATER_750NM', maxAllowedNm, feasible: true };
  }
  return { status: 'FERRY_PROFILE_1300NM', maxAllowedNm, feasible: true };
}

export function estimateFuelBurnLbs(
  distanceNm: number,
  payloadLbs: number,
  cruiseSpeedKts: number = MV250_SPECS.cruiseSpeedKts
): number {
  const flightHours = distanceNm / Math.max(110, cruiseSpeedKts);
  const payloadFactor = 1 + (payloadLbs / MV250_SPECS.maxPayloadLbs) * 0.34;
  const burn =
    flightHours * MV250_SPECS.baseFuelBurnLbsPerHr * payloadFactor +
    MV250_SPECS.vtolTransitionBurnLbs * 2;
  return Math.round(burn);
}

function pointToSegmentDistanceNm(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return haversineDistanceNm(px, py, ax, ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  const projLat = ax + t * dx;
  const projLon = ay + t * dy;
  return haversineDistanceNm(px, py, projLat, projLon);
}

export function assessWeatherRisk(
  waypoints: Waypoint[],
  hazards: WeatherHazard[]
): { risk: 'LOW' | 'MODERATE' | 'HIGH'; intersectingHazards: WeatherHazard[] } {
  const activeHazards = hazards.filter((h) => h.active);
  const hit: WeatherHazard[] = [];

  for (const h of activeHazards) {
    for (let i = 0; i < waypoints.length - 1; i++) {
      const a = waypoints[i];
      const b = waypoints[i + 1];
      const d = pointToSegmentDistanceNm(
        h.centerLat,
        h.centerLon,
        a.lat,
        a.lon,
        b.lat,
        b.lon
      );
      if (d <= h.radiusNm * 0.95) {
        hit.push(h);
        break;
      }
    }
  }

  if (hit.some((h) => h.severity === 'EXTREME')) {
    return { risk: 'HIGH', intersectingHazards: hit };
  }
  if (hit.some((h) => h.severity === 'HIGH')) {
    return { risk: 'MODERATE', intersectingHazards: hit };
  }
  return { risk: 'LOW', intersectingHazards: hit };
}

/**
 * Generates an ordered, weather-aware MV250 flight plan between two airfields/LZs.
 */
export function buildFlightPlanRoute(params: {
  origin: Airfield;
  destination: Airfield;
  routeType: RouteType;
  payloadLbs: number;
  deliveryMethod: DeliveryMethod;
  hazards: WeatherHazard[];
  cruiseAltitudeFt?: number;
}): {
  waypoints: Waypoint[];
  totalDistanceNm: number;
  estimatedFlightTimeMin: number;
  cruiseAltitudeFt: number;
  cruiseSpeedKts: number;
  estimatedFuelBurnLbs: number;
  fuelReserveLbs: number;
  rangeEnvelopeStatus: RangeEnvelopeStatus;
  weatherHazardRisk: 'LOW' | 'MODERATE' | 'HIGH';
} {
  const { origin, destination, routeType, payloadLbs, deliveryMethod, hazards } =
    params;

  const cruiseAltitudeFt =
    params.cruiseAltitudeFt ??
    (routeType === 'HIGH_ALTITUDE_FERRY'
      ? 16000
      : routeType === 'COASTAL_LOW_LEVEL'
      ? 4500
      : routeType === 'WEATHER_AVOIDANCE_CORRIDOR'
      ? 11000
      : 8500);

  const cruiseSpeedKts =
    routeType === 'COASTAL_LOW_LEVEL'
      ? 155
      : routeType === 'HIGH_ALTITUDE_FERRY'
      ? 180
      : MV250_SPECS.cruiseSpeedKts;

  const midLat = (origin.latitude + destination.latitude) / 2;
  const midLon = (origin.longitude + destination.longitude) / 2;

  const waypoints: Waypoint[] = [
    {
      seq: 1,
      name: `${origin.airfieldId} PAD`,
      lat: Number(origin.latitude.toFixed(4)),
      lon: Number(origin.longitude.toFixed(4)),
      altitudeFt: origin.elevationFt,
      speedKts: 0,
      action: 'TAKEOFF_VTOL',
    },
    {
      seq: 2,
      name: `TOC-${origin.airfieldId}`,
      lat: Number((origin.latitude + (destination.latitude - origin.latitude) * 0.14).toFixed(4)),
      lon: Number((origin.longitude + (destination.longitude - origin.longitude) * 0.14).toFixed(4)),
      altitudeFt: cruiseAltitudeFt,
      speedKts: cruiseSpeedKts,
      action: 'CLIMB',
    },
  ];

  // Check if direct path intersects an active high/extreme hazard
  const directRisk = assessWeatherRisk(
    [
      waypoints[0],
      {
        seq: 99,
        name: destination.airfieldId,
        lat: destination.latitude,
        lon: destination.longitude,
        altitudeFt: destination.elevationFt,
        speedKts: 0,
        action: 'LAND_VTOL',
      },
    ],
    hazards
  );

  if (
    routeType === 'WEATHER_AVOIDANCE_CORRIDOR' ||
    (routeType === 'DIRECT_VTOL' && directRisk.intersectingHazards.length > 0 && directRisk.risk === 'HIGH')
  ) {
    // Dogleg west or east around the primary intersecting storm cell
    const storm = directRisk.intersectingHazards[0] ?? hazards.find((h) => h.active);
    const offsetLon = storm
      ? midLon >= storm.centerLon
        ? storm.centerLon + (storm.radiusNm / 60) * 1.25
        : storm.centerLon - (storm.radiusNm / 60) * 1.25
      : midLon - 0.55;
    const offsetLat = storm ? (midLat + storm.centerLat) / 2 : midLat;

    waypoints.push({
      seq: 3,
      name: 'WX-AVOID-WP',
      lat: Number(offsetLat.toFixed(4)),
      lon: Number(offsetLon.toFixed(4)),
      altitudeFt: cruiseAltitudeFt,
      speedKts: cruiseSpeedKts,
      action: 'WEATHER_DEVIATION',
    });
  } else if (routeType === 'COASTAL_LOW_LEVEL') {
    // Hug the western South China Sea / Lingayen coastal corridor
    waypoints.push({
      seq: 3,
      name: 'COAST-CORR-W',
      lat: Number(midLat.toFixed(4)),
      lon: Number(Math.min(midLon, 119.95).toFixed(4)),
      altitudeFt: cruiseAltitudeFt,
      speedKts: cruiseSpeedKts,
      action: 'CRUISE',
    });
  } else {
    waypoints.push({
      seq: 3,
      name: 'ENROUTE-MID',
      lat: Number(midLat.toFixed(4)),
      lon: Number(midLon.toFixed(4)),
      altitudeFt: cruiseAltitudeFt,
      speedKts: cruiseSpeedKts,
      action: 'CRUISE',
    });
  }

  waypoints.push({
    seq: 4,
    name:
      deliveryMethod === 'LOW_ALTITUDE_AIRDROP'
        ? `DROP-IP-${destination.airfieldId}`
        : `TOD-${destination.airfieldId}`,
    lat: Number((origin.latitude + (destination.latitude - origin.latitude) * 0.87).toFixed(4)),
    lon: Number((origin.longitude + (destination.longitude - origin.longitude) * 0.87).toFixed(4)),
    altitudeFt:
      deliveryMethod === 'LOW_ALTITUDE_AIRDROP'
        ? destination.elevationFt + 800
        : destination.elevationFt + 1800,
    speedKts: deliveryMethod === 'LOW_ALTITUDE_AIRDROP' ? 95 : 115,
    action: deliveryMethod === 'LOW_ALTITUDE_AIRDROP' ? 'AIRDROP_IP' : 'DESCENT',
  });

  waypoints.push({
    seq: 5,
    name: `${destination.airfieldId} ${deliveryMethod === 'CTOL_RUNWAY_UNLOAD' ? 'RWY' : 'LZ'}`,
    lat: Number(destination.latitude.toFixed(4)),
    lon: Number(destination.longitude.toFixed(4)),
    altitudeFt: destination.elevationFt,
    speedKts: 0,
    action: deliveryMethod === 'CTOL_RUNWAY_UNLOAD' ? 'LAND_CTOL' : 'LAND_VTOL',
  });

  let totalDistanceNm = 0;
  for (let i = 0; i < waypoints.length - 1; i++) {
    totalDistanceNm += haversineDistanceNm(
      waypoints[i].lat,
      waypoints[i].lon,
      waypoints[i + 1].lat,
      waypoints[i + 1].lon
    );
  }
  totalDistanceNm = Math.round(totalDistanceNm * 10) / 10;

  const estimatedFlightTimeMin = Math.max(
    12,
    Math.round((totalDistanceNm / cruiseSpeedKts) * 60 + 8)
  );
  const estimatedFuelBurnLbs = estimateFuelBurnLbs(
    totalDistanceNm,
    payloadLbs,
    cruiseSpeedKts
  );
  const fuelReserveLbs = Math.max(0, Math.round(MV250_SPECS.maxFuelLbs - estimatedFuelBurnLbs));
  const envelope = evaluateRangeEnvelope(totalDistanceNm, payloadLbs);
  const wx = assessWeatherRisk(waypoints, hazards);

  return {
    waypoints,
    totalDistanceNm,
    estimatedFlightTimeMin,
    cruiseAltitudeFt,
    cruiseSpeedKts,
    estimatedFuelBurnLbs,
    fuelReserveLbs,
    rangeEnvelopeStatus: envelope.status,
    weatherHazardRisk: wx.risk,
  };
}
