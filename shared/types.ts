export type AircraftStatus =
  | 'IN_FLIGHT'
  | 'LOADING'
  | 'UNLOADING'
  | 'READY'
  | 'REFUELING'
  | 'MAINTENANCE'
  | 'EMERGENCY';

export type AutonomyMode =
  | 'AUTONOMOUS'
  | 'SUPERVISED_BLOS'
  | 'REMOTE_OVERRIDE'
  | 'GROUND_IDLE';

export type AirfieldRole =
  | 'SOUTHERN_SUPPLY_HUB'
  | 'STAGING_HUB'
  | 'DISASTER_RELIEF_AIRFIELD'
  | 'AUSTERE_VTOL_LZ';

export type RunwayStatus =
  | 'OPEN'
  | 'DEGRADED_VTOL_ONLY'
  | 'OBSTRUCTED'
  | 'NONE_VTOL_PAD';

export type DamageLevel =
  | 'NONE'
  | 'MINOR'
  | 'MODERATE'
  | 'SEVERE'
  | 'CATASTROPHIC';

export type DeliveryMethod =
  | 'VTOL_LAND_UNLOAD'
  | 'CTOL_RUNWAY_UNLOAD'
  | 'LOW_ALTITUDE_AIRDROP'
  | 'SLING_LOAD_RELEASE'
  | 'HOVER_POWER_SUPPORT';

export type CargoCategory =
  | 'MEDICAL_TRAUMA'
  | 'CLEAN_WATER'
  | 'FOOD_MRE'
  | 'GENERATOR_POWER'
  | 'COMMS_STARLINK'
  | 'SHELTER_TARPS'
  | 'FUEL_BLADDER';

export type MissionPriority = 'FLASH' | 'IMMEDIATE' | 'PRIORITY' | 'ROUTINE';

export type MissionStatus =
  | 'PLANNED'
  | 'ASSIGNED'
  | 'EN_ROUTE_PICKUP'
  | 'LOADING'
  | 'IN_TRANSIT'
  | 'DELIVERING'
  | 'COMPLETED'
  | 'DIVERTED'
  | 'ABORTED';

export type RouteType =
  | 'DIRECT_VTOL'
  | 'WEATHER_AVOIDANCE_CORRIDOR'
  | 'COASTAL_LOW_LEVEL'
  | 'HIGH_ALTITUDE_FERRY';

export type RangeEnvelopeStatus =
  | 'WITHIN_RANGE'
  | 'NEAR_LIMIT'
  | 'EXCEEDS_ENVELOPE';

export type WaypointAction =
  | 'TAKEOFF_VTOL'
  | 'CLIMB'
  | 'CRUISE'
  | 'WEATHER_DEVIATION'
  | 'DESCENT'
  | 'AIRDROP_IP'
  | 'LAND_VTOL'
  | 'LAND_CTOL';

export interface Waypoint {
  seq: number;
  name: string;
  lat: number;
  lon: number;
  altitudeFt: number;
  speedKts: number;
  action: WaypointAction;
}

export type VehicleClass = 'NCU-S' | 'NCU-M' | 'NCU-L';

export interface CargoUas {
  $apiName?: 'CargoUas';
  $primaryKey?: string;
  aircraftId: string;
  vehicleClass: VehicleClass;
  callsign: string;
  serialNumber: string;
  squadron: string;
  status: AircraftStatus;
  autonomyMode: AutonomyMode;
  autonomyFirmware: string;
  homeAirfieldId: string;
  currentAirfieldId: string | null;
  assignedMissionId: string | null;
  activeFlightPlanId: string | null;
  latitude: number;
  longitude: number;
  altitudeFt: number;
  groundSpeedKts: number;
  headingDeg: number;
  fuelLbs: number;
  maxFuelLbs: number;
  batterySocPct: number;
  payloadLbs: number;
  maxPayloadLbs: number;
  cabinVolumeUsedCuFt: number;
  jmicLoaded: number;
  engineHours: number;
  offboardPowerActive: boolean;
  healthScorePct: number;
  sortiesCompleted: number;
  totalCargoDeliveredLbs: number;
  lastTelemetryAt: string;
  // Internal sim phase tracking (optional in Foundry OSDK)
  simPhaseTimerSec?: number;
  activeLeg?: 'TO_PICKUP' | 'TO_DELIVERY' | 'DIVERT' | null;
  waypointIndex?: number;
}

export interface Airfield {
  $apiName?: 'Airfield';
  $primaryKey?: string;
  airfieldId: string;
  name: string;
  region: string;
  role: AirfieldRole;
  latitude: number;
  longitude: number;
  elevationFt: number;
  runwayLengthFt: number;
  runwayStatus: RunwayStatus;
  vtolPadsTotal: number;
  vtolPadsOccupied: number;
  jp8ReserveGal: number;
  cargoStockLbs: number;
  cargoDemandLbs: number;
  typhoonDamageLevel: DamageLevel;
  roadAccessStatus: 'OPEN' | 'RESTRICTED' | 'SEVERED';
  gridPowerStatus: 'NORMAL' | 'GENERATOR' | 'OUTAGE';
  windKts: number;
  windDirDeg: number;
  visibilityNm: number;
  ceilingFt: number;
  supportedDeliveryMethods: DeliveryMethod[];
  notes: string;
}

export interface TransportMission {
  $apiName?: 'TransportMission';
  $primaryKey?: string;
  missionId: string;
  missionCode: string;
  priority: MissionPriority;
  status: MissionStatus;
  pickupAirfieldId: string;
  deliveryAirfieldId: string;
  assignedAircraftId: string | null;
  flightPlanId: string | null;
  cargoCategory: CargoCategory;
  cargoDescription: string;
  cargoWeightLbs: number;
  cargoVolumeCuFt: number;
  jmicCount: number;
  deliveryMethod: DeliveryMethod;
  requiresColdChain: boolean;
  requiresOffboardPower: boolean;
  requestedByUnit: string;
  createdAt: string;
  estimatedArrivalAt: string | null;
  completedAt: string | null;
  progressPct: number;
  notes: string;
}

export interface FlightPlan {
  $apiName?: 'FlightPlan';
  $primaryKey?: string;
  flightPlanId: string;
  missionId: string;
  aircraftId: string | null;
  originAirfieldId: string;
  destinationAirfieldId: string;
  routeType: RouteType;
  waypoints: Waypoint[];
  waypointsJson?: string;
  totalDistanceNm: number;
  estimatedFlightTimeMin: number;
  cruiseAltitudeFt: number;
  cruiseSpeedKts: number;
  estimatedFuelBurnLbs: number;
  fuelReserveLbs: number;
  rangeEnvelopeStatus: RangeEnvelopeStatus;
  weatherHazardRisk: 'LOW' | 'MODERATE' | 'HIGH';
  approvalStatus: 'DRAFT' | 'VALIDATED' | 'APPROVED' | 'ACTIVE' | 'COMPLETED' | 'DIVERTED';
  approvedBy: string | null;
  updatedAt: string;
}

export type C2MessageType =
  | 'TASKING_ORDER'
  | 'FLIGHT_PLAN_AUTH'
  | 'POSITION_REPORT'
  | 'DELIVERY_CONFIRM'
  | 'WEATHER_ADVISORY'
  | 'DIVERT_ORDER'
  | 'MAINTENANCE_ALERT'
  | 'EMERGENCY_RTB'
  | 'SITREP';

export type C2Channel =
  | 'SATCOM_BLOS'
  | 'LINK_16'
  | 'AUTONOMY_LINK'
  | 'VHF_ATC';

export interface C2Message {
  $apiName?: 'C2Message';
  $primaryKey?: string;
  messageId: string;
  timestamp: string;
  messageType: C2MessageType;
  priority: MissionPriority;
  sender: string;
  recipient: string;
  channel: C2Channel;
  aircraftId: string | null;
  missionId: string | null;
  airfieldId: string | null;
  body: string;
  acknowledged: boolean;
  acknowledgedBy: string | null;
}

export interface WeatherHazard {
  $apiName?: 'WeatherHazard';
  $primaryKey?: string;
  hazardId: string;
  name: string;
  hazardType:
    | 'TYPHOON_REMNANT'
    | 'SEVERE_TURBULENCE'
    | 'FLOOD_ZONE'
    | 'MOUNTAIN_OBSCURATION'
    | 'COASTAL_GALE';
  severity: 'EXTREME' | 'HIGH' | 'MODERATE';
  centerLat: number;
  centerLon: number;
  radiusNm: number;
  maxWindKts: number;
  ceilingFt: number;
  advisoryText: string;
  active: boolean;
}

export interface CargoDemand {
  $apiName?: 'CargoDemand';
  $primaryKey?: string;
  demandId: string;
  airfieldId: string;
  cargoCategory: CargoCategory;
  requestedLbs: number;
  deliveredLbs: number;
  urgency: 'CRITICAL' | 'HIGH' | 'STANDARD';
  affectedPopulation: number;
  preferredDeliveryMethod: DeliveryMethod;
  status: 'OPEN' | 'IN_PROGRESS' | 'FULFILLED';
  notes: string;
}

export interface SimulationState {
  running: boolean;
  speedMultiplier: number;
  simTimeIso: string;
  tickCount: number;
  totalCargoDeliveredLbs: number;
  completedSorties: number;
}

export interface TheaterSnapshot {
  ontologyRid: string;
  mode: 'emulator' | 'foundry';
  simulation: SimulationState;
  aircraft: CargoUas[];
  airfields: Airfield[];
  missions: TransportMission[];
  flightPlans: FlightPlan[];
  c2Messages: C2Message[];
  weatherHazards: WeatherHazard[];
  cargoDemands: CargoDemand[];
}

export interface CreateTransportMissionParams {
  pickupAirfieldId: string;
  deliveryAirfieldId: string;
  cargoCategory: CargoCategory;
  cargoDescription: string;
  cargoWeightLbs: number;
  jmicCount: number;
  deliveryMethod: DeliveryMethod;
  priority: MissionPriority;
  assignedAircraftId?: string | null;
  routeType?: RouteType;
  requiresColdChain?: boolean;
  requiresOffboardPower?: boolean;
  requestedByUnit?: string;
}

export interface AssignAircraftParams {
  missionId: string;
  aircraftId: string;
}

export interface RerouteFlightPlanParams {
  flightPlanId: string;
  routeType: RouteType;
  cruiseAltitudeFt: number;
}

export interface DivertAircraftParams {
  aircraftId: string;
  alternateAirfieldId: string;
  reason: string;
}

export interface SendC2MessageParams {
  messageType: C2MessageType;
  priority: MissionPriority;
  sender: string;
  recipient: string;
  channel: C2Channel;
  body: string;
  aircraftId?: string | null;
  missionId?: string | null;
  airfieldId?: string | null;
}

export interface AcknowledgeC2MessageParams {
  messageId: string;
  acknowledgedBy: string;
}

export interface AutoDispatchFleetParams {
  maxDispatches?: number;
}
