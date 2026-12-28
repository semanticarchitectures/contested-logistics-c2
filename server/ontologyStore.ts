import {
  MV250_SPECS,
  bearingDeg,
  buildFlightPlanRoute,
  evaluateRangeEnvelope,
  haversineDistanceNm,
} from '../shared/mv250Specs';
import {
  INITIAL_AIRFIELDS,
  INITIAL_CARGO_DEMANDS,
  INITIAL_WEATHER_HAZARDS,
} from '../shared/theaterData';
import type {
  AcknowledgeC2MessageParams,
  Airfield,
  AssignAircraftParams,
  AutoDispatchFleetParams,
  C2Message,
  CargoCategory,
  CargoDemand,
  CreateTransportMissionParams,
  DeliveryMethod,
  DivertAircraftParams,
  FlightPlan,
  MissionPriority,
  Mv250Aircraft,
  RerouteFlightPlanParams,
  RouteType,
  SendC2MessageParams,
  SimulationState,
  TheaterSnapshot,
  TransportMission,
  WeatherHazard,
} from '../shared/types';

export const ONTOLOGY_RID = 'ri.ontology.main.ontology.luzon-lifeline-001';

const SQUADRONS: Array<{ name: string; homeAirfieldId: string }> = [
  { name: 'DET-ALPHA (Clark)', homeAirfieldId: 'RPLC' },
  { name: 'DET-BRAVO (Mactan-Cebu)', homeAirfieldId: 'RPVM' },
  { name: 'DET-CHARLIE (Basa/Subic)', homeAirfieldId: 'RPUF' },
  { name: 'DET-DELTA (Bicol/Iloilo)', homeAirfieldId: 'RPLK' },
  { name: 'DET-ECHO (Villamor/Tacloban)', homeAirfieldId: 'RPLL' },
];

interface SeedMissionTemplate {
  pickup: string;
  delivery: string;
  category: CargoCategory;
  description: string;
  weightLbs: number;
  jmic: number;
  method: DeliveryMethod;
  priority: MissionPriority;
  routeType: RouteType;
  progress: number;
  coldChain?: boolean;
  offboardPower?: boolean;
  unit: string;
}

const INITIAL_ACTIVE_MISSIONS: SeedMissionTemplate[] = [
  // Long-range Southern Supply Hub -> Luzon runs (intra-theater 750nm profile, <=1,000 lbs)
  { pickup: 'RPVM', delivery: 'RPUR', category: 'MEDICAL_TRAUMA', description: 'Blood plasma cold-chain & surgical trauma JMICs', weightLbs: 960, jmic: 2, method: 'VTOL_LAND_UNLOAD', priority: 'FLASH', routeType: 'WEATHER_AVOIDANCE_CORRIDOR', progress: 0.62, coldChain: true, unit: 'Aurora Provincial Hospital EOC' },
  { pickup: 'RPVM', delivery: 'RPLC', category: 'MEDICAL_TRAUMA', description: 'Bulk IV fluids, antibiotics & surgical packs', weightLbs: 980, jmic: 2, method: 'CTOL_RUNWAY_UNLOAD', priority: 'IMMEDIATE', routeType: 'HIGH_ALTITUDE_FERRY', progress: 0.45, coldChain: true, unit: 'JTF-Luzon MedLog' },
  { pickup: 'RPVM', delivery: 'RPUY', category: 'COMMS_STARLINK', description: 'Starlink EOC kits & tactical VHF repeaters', weightLbs: 840, jmic: 1, method: 'VTOL_LAND_UNLOAD', priority: 'IMMEDIATE', routeType: 'WEATHER_AVOIDANCE_CORRIDOR', progress: 0.34, unit: 'Isabela PDRRMO' },
  { pickup: 'RPVI', delivery: 'RPLB', category: 'CLEAN_WATER', description: 'Modular RO water purification pods', weightLbs: 990, jmic: 2, method: 'CTOL_RUNWAY_UNLOAD', priority: 'PRIORITY', routeType: 'DIRECT_VTOL', progress: 0.58, unit: 'Subic Sea-Air Staging' },
  { pickup: 'RPVI', delivery: 'RPUB', category: 'MEDICAL_TRAUMA', description: 'Cordillera cold-chain insulin & trauma kits', weightLbs: 920, jmic: 2, method: 'VTOL_LAND_UNLOAD', priority: 'FLASH', routeType: 'WEATHER_AVOIDANCE_CORRIDOR', progress: 0.71, coldChain: true, unit: 'Baguio General Hospital' },
  { pickup: 'RPVP', delivery: 'RPLC', category: 'GENERATOR_POWER', description: 'Inverter generators & microgrid transfer switches', weightLbs: 950, jmic: 2, method: 'CTOL_RUNWAY_UNLOAD', priority: 'PRIORITY', routeType: 'HIGH_ALTITUDE_FERRY', progress: 0.41, unit: 'Clark JTF Engineering' },
  { pickup: 'RPVA', delivery: 'RPLL', category: 'FOOD_MRE', description: 'High-calorie infant & family emergency rations', weightLbs: 980, jmic: 2, method: 'CTOL_RUNWAY_UNLOAD', priority: 'PRIORITY', routeType: 'DIRECT_VTOL', progress: 0.52, unit: 'NDRRMC Villamor' },
  { pickup: 'RPVA', delivery: 'RPLK', category: 'MEDICAL_TRAUMA', description: 'Forward cold-chain trauma replenishment', weightLbs: 1850, jmic: 3, method: 'CTOL_RUNWAY_UNLOAD', priority: 'IMMEDIATE', routeType: 'DIRECT_VTOL', progress: 0.67, coldChain: true, unit: 'Bicol Forward Hub' },
  // Bicol Forward Hub -> Northern/Central Luzon (250nm tactical / high-payload runs)
  { pickup: 'RPLK', delivery: 'RPUR', category: 'CLEAN_WATER', description: 'Potable water bladders & chlorination tablets', weightLbs: 1850, jmic: 3, method: 'VTOL_LAND_UNLOAD', priority: 'FLASH', routeType: 'DIRECT_VTOL', progress: 0.48, unit: 'Baler Relief Command' },
  { pickup: 'RPLK', delivery: 'LZ-CASIGURAN', category: 'FOOD_MRE', description: '72-hr MRE humanitarian packs for isolated coast', weightLbs: 1650, jmic: 3, method: 'VTOL_LAND_UNLOAD', priority: 'FLASH', routeType: 'WEATHER_AVOIDANCE_CORRIDOR', progress: 0.56, unit: 'Casiguran Municipal EOC' },
  { pickup: 'RPLK', delivery: 'RPUY', category: 'SHELTER_TARPS', description: 'Typhoon-grade shelter tarps & rope kits', weightLbs: 1500, jmic: 3, method: 'CTOL_RUNWAY_UNLOAD', priority: 'PRIORITY', routeType: 'WEATHER_AVOIDANCE_CORRIDOR', progress: 0.25, unit: 'Cauayan Relief Airhead' },
  { pickup: 'RPLK', delivery: 'RPUT', category: 'CLEAN_WATER', description: 'Emergency RO water pods for Cagayan evacuees', weightLbs: 1200, jmic: 2, method: 'VTOL_LAND_UNLOAD', priority: 'IMMEDIATE', routeType: 'WEATHER_AVOIDANCE_CORRIDOR', progress: 0.39, unit: 'Tuguegarao Flood EOC' },
  // Central Luzon Staging Hubs (Clark / Basa / Subic / Villamor) -> Northern Luzon Disaster Sites (Full 1,600-2,000 lb tactical payload!)
  { pickup: 'RPLC', delivery: 'RPUR', category: 'GENERATOR_POWER', description: '20kW portable gensets + MV250 offboard power link', weightLbs: 1800, jmic: 2, method: 'HOVER_POWER_SUPPORT', priority: 'FLASH', routeType: 'WEATHER_AVOIDANCE_CORRIDOR', progress: 0.74, offboardPower: true, unit: 'Baler Hospital Microgrid' },
  { pickup: 'RPLC', delivery: 'RPUB', category: 'MEDICAL_TRAUMA', description: 'High-altitude triage packs & oxygen concentrators', weightLbs: 1920, jmic: 3, method: 'VTOL_LAND_UNLOAD', priority: 'FLASH', routeType: 'WEATHER_AVOIDANCE_CORRIDOR', progress: 0.36, coldChain: true, unit: 'Cordillera Medical Task Force' },
  { pickup: 'RPLC', delivery: 'LZ-BONTOC', category: 'MEDICAL_TRAUMA', description: 'Sling-rigged surgical trauma & cold-chain pod', weightLbs: 1450, jmic: 2, method: 'SLING_LOAD_RELEASE', priority: 'FLASH', routeType: 'WEATHER_AVOIDANCE_CORRIDOR', progress: 0.64, coldChain: true, unit: 'Bontoc Triage LZ Bravo' },
  { pickup: 'RPLC', delivery: 'RPUT', category: 'CLEAN_WATER', description: '3x JMIC potable water & hygiene kits', weightLbs: 1980, jmic: 3, method: 'VTOL_LAND_UNLOAD', priority: 'IMMEDIATE', routeType: 'DIRECT_VTOL', progress: 0.51, unit: 'Tuguegarao Flood EOC' },
  { pickup: 'RPLC', delivery: 'RPUY', category: 'FOOD_MRE', description: '3x JMIC MRE pallets for Magat River evacuees', weightLbs: 1950, jmic: 3, method: 'CTOL_RUNWAY_UNLOAD', priority: 'IMMEDIATE', routeType: 'DIRECT_VTOL', progress: 0.82, unit: 'Isabela Relief Airhead' },
  { pickup: 'RPLC', delivery: 'RPLH', category: 'FOOD_MRE', description: 'Far-north coastal food & clean water JMICs', weightLbs: 1820, jmic: 3, method: 'CTOL_RUNWAY_UNLOAD', priority: 'PRIORITY', routeType: 'DIRECT_VTOL', progress: 0.29, unit: 'Aparri/Lal-lo Logistics' },
  { pickup: 'RPUF', delivery: 'RPUQ', category: 'SHELTER_TARPS', description: 'Low-altitude precision airdrop shelter bundles', weightLbs: 1750, jmic: 3, method: 'LOW_ALTITUDE_AIRDROP', priority: 'IMMEDIATE', routeType: 'COASTAL_LOW_LEVEL', progress: 0.61, unit: 'Ilocos Sur Coastal EOC' },
  { pickup: 'RPUF', delivery: 'RPLI', category: 'COMMS_STARLINK', description: 'Starlink terminals & cellular COW repeaters', weightLbs: 1420, jmic: 2, method: 'VTOL_LAND_UNLOAD', priority: 'PRIORITY', routeType: 'COASTAL_LOW_LEVEL', progress: 0.44, unit: 'Ilocos Norte EOC' },
  { pickup: 'RPUF', delivery: 'LZ-CASIGURAN', category: 'FUEL_BLADDER', description: 'Sling-load collapsible diesel/JP-8 bladders', weightLbs: 1680, jmic: 2, method: 'SLING_LOAD_RELEASE', priority: 'FLASH', routeType: 'WEATHER_AVOIDANCE_CORRIDOR', progress: 0.55, unit: 'Casiguran Rescue Det' },
  { pickup: 'RPLB', delivery: 'RPLI', category: 'CLEAN_WATER', description: 'Desalination units from Subic amphibious ship', weightLbs: 1900, jmic: 3, method: 'CTOL_RUNWAY_UNLOAD', priority: 'IMMEDIATE', routeType: 'COASTAL_LOW_LEVEL', progress: 0.72, unit: 'Laoag Municipal Water' },
  { pickup: 'RPLB', delivery: 'RPUQ', category: 'FOOD_MRE', description: 'Bulk rice & MRE relief containers', weightLbs: 1960, jmic: 3, method: 'VTOL_LAND_UNLOAD', priority: 'PRIORITY', routeType: 'COASTAL_LOW_LEVEL', progress: 0.22, unit: 'Vigan Relief Center' },
  { pickup: 'RPLB', delivery: 'RPUB', category: 'GENERATOR_POWER', description: 'Portable hospital microgrid power units', weightLbs: 1740, jmic: 2, method: 'SLING_LOAD_RELEASE', priority: 'IMMEDIATE', routeType: 'DIRECT_VTOL', progress: 0.49, unit: 'Baguio Emergency Ops' },
  { pickup: 'RPLL', delivery: 'RPUR', category: 'MEDICAL_TRAUMA', description: 'NDRRMC trauma surgeons supply & blood units', weightLbs: 1600, jmic: 2, method: 'VTOL_LAND_UNLOAD', priority: 'FLASH', routeType: 'DIRECT_VTOL', progress: 0.85, coldChain: true, unit: 'Baler Ground Zero Triage' },
  { pickup: 'RPLL', delivery: 'LZ-CASIGURAN', category: 'CLEAN_WATER', description: 'Emergency potable bladders & trauma kits', weightLbs: 1840, jmic: 3, method: 'LOW_ALTITUDE_AIRDROP', priority: 'FLASH', routeType: 'WEATHER_AVOIDANCE_CORRIDOR', progress: 0.31, unit: 'Casiguran LZ Alpha' },
  { pickup: 'RPLL', delivery: 'RPUT', category: 'COMMS_STARLINK', description: 'NDRRMC satellite mesh & power banks', weightLbs: 1520, jmic: 2, method: 'VTOL_LAND_UNLOAD', priority: 'IMMEDIATE', routeType: 'DIRECT_VTOL', progress: 0.66, unit: 'Cagayan Provincial EOC' },
  { pickup: 'RPLL', delivery: 'LZ-BONTOC', category: 'FOOD_MRE', description: 'High-elevation austere LZ food & blanket pods', weightLbs: 1580, jmic: 2, method: 'VTOL_LAND_UNLOAD', priority: 'IMMEDIATE', routeType: 'WEATHER_AVOIDANCE_CORRIDOR', progress: 0.42, unit: 'Mountain Province EOC' },
];

const INITIAL_PLANNED_MISSIONS: Array<Omit<SeedMissionTemplate, 'progress'>> = [
  { pickup: 'RPVM', delivery: 'RPLC', category: 'MEDICAL_TRAUMA', description: 'Mactan-Cebu blood & surgical replenishment wave', weightLbs: 960, jmic: 2, method: 'CTOL_RUNWAY_UNLOAD', priority: 'IMMEDIATE', routeType: 'HIGH_ALTITUDE_FERRY', coldChain: true, unit: 'JTF-Luzon MedLog' },
  { pickup: 'RPLK', delivery: 'LZ-CASIGURAN', category: 'CLEAN_WATER', description: 'Wave-2 potable water purification pods', weightLbs: 1800, jmic: 3, method: 'VTOL_LAND_UNLOAD', priority: 'FLASH', routeType: 'WEATHER_AVOIDANCE_CORRIDOR', unit: 'Casiguran Municipal EOC' },
  { pickup: 'RPLC', delivery: 'LZ-BONTOC', category: 'GENERATOR_POWER', description: 'Sling-load 15kW hospital genset + fuel', weightLbs: 1620, jmic: 2, method: 'SLING_LOAD_RELEASE', priority: 'FLASH', routeType: 'WEATHER_AVOIDANCE_CORRIDOR', unit: 'Bontoc Triage LZ Bravo' },
  { pickup: 'RPUF', delivery: 'RPUT', category: 'CLEAN_WATER', description: '3x JMIC drinking water for Cagayan shelters', weightLbs: 1940, jmic: 3, method: 'VTOL_LAND_UNLOAD', priority: 'IMMEDIATE', routeType: 'DIRECT_VTOL', unit: 'Tuguegarao Flood EOC' },
  { pickup: 'RPLB', delivery: 'RPLH', category: 'SHELTER_TARPS', description: 'Coastal roofing kits & solar lanterns', weightLbs: 1780, jmic: 3, method: 'CTOL_RUNWAY_UNLOAD', priority: 'PRIORITY', routeType: 'COASTAL_LOW_LEVEL', unit: 'Aparri/Lal-lo Logistics' },
  { pickup: 'RPVI', delivery: 'RPLL', category: 'FOOD_MRE', description: 'Western Visayas MRE reserve air-bridge', weightLbs: 980, jmic: 2, method: 'CTOL_RUNWAY_UNLOAD', priority: 'ROUTINE', routeType: 'DIRECT_VTOL', unit: 'NDRRMC Villamor' },
];

export type OntologyObjectTypeName =
  | 'Mv250Aircraft'
  | 'Airfield'
  | 'TransportMission'
  | 'FlightPlan'
  | 'C2Message'
  | 'WeatherHazard'
  | 'CargoDemand';

export class FoundryOntologyStore {
  public aircraft: Mv250Aircraft[] = [];
  public airfields: Airfield[] = [];
  public missions: TransportMission[] = [];
  public flightPlans: FlightPlan[] = [];
  public c2Messages: C2Message[] = [];
  public weatherHazards: WeatherHazard[] = [];
  public cargoDemands: CargoDemand[] = [];
  public simulation: SimulationState = {
    running: true,
    speedMultiplier: 15,
    simTimeIso: new Date('2026-12-24T02:10:00.000Z').toISOString(),
    tickCount: 0,
    totalCargoDeliveredLbs: 146800,
    completedSorties: 94,
  };

  private missionSeq = 1;
  private flightPlanSeq = 1;
  private c2Seq = 1;

  constructor() {
    this.reset();
  }

  public reset(): void {
    this.missionSeq = 1;
    this.flightPlanSeq = 1;
    this.c2Seq = 1;

    this.simulation = {
      running: true,
      speedMultiplier: 15,
      simTimeIso: new Date('2026-12-24T02:10:00.000Z').toISOString(),
      tickCount: 0,
      totalCargoDeliveredLbs: 146800,
      completedSorties: 94,
    };

    this.airfields = INITIAL_AIRFIELDS.map((a) => ({
      $apiName: 'Airfield' as const,
      $primaryKey: a.airfieldId,
      ...a,
      supportedDeliveryMethods: [...a.supportedDeliveryMethods],
    }));
    this.weatherHazards = INITIAL_WEATHER_HAZARDS.map((w) => ({
      $apiName: 'WeatherHazard' as const,
      $primaryKey: w.hazardId,
      ...w,
    }));
    this.cargoDemands = INITIAL_CARGO_DEMANDS.map((d) => ({
      $apiName: 'CargoDemand' as const,
      $primaryKey: d.demandId,
      ...d,
    }));
    this.missions = [];
    this.flightPlans = [];
    this.c2Messages = [];
    this.aircraft = [];

    const afById = new Map(this.airfields.map((a) => [a.airfieldId, a]));

    // Build all 50 BETA Technologies MV250 UAVs
    for (let i = 1; i <= 50; i++) {
      const sq = SQUADRONS[(i - 1) % SQUADRONS.length];
      const home = afById.get(sq.homeAirfieldId)!;
      const aircraftId = `MV250-${String(i).padStart(2, '0')}`;
      const callsign = `LIFELINE-${String(i).padStart(2, '0')}`;

      let status: Mv250Aircraft['status'] = 'READY';
      if (i <= 28) status = 'IN_FLIGHT';
      else if (i <= 32) status = 'LOADING';
      else if (i === 33) status = 'UNLOADING';
      else if (i <= 44) status = 'READY';
      else if (i <= 47) status = 'REFUELING';
      else if (i <= 49) status = 'MAINTENANCE';
      else status = 'READY';

      const baseAirfield =
        i === 33
          ? afById.get('RPUR')! // Providing offboard 1MW ground power at Baler Ground Zero!
          : home;

      this.aircraft.push({
        $apiName: 'Mv250Aircraft',
        $primaryKey: aircraftId,
        aircraftId,
        callsign,
        serialNumber: `BETA-MV250-26-${1000 + i}`,
        squadron: sq.name,
        status,
        autonomyMode: status === 'IN_FLIGHT' ? 'MATRIX_AUTONOMOUS' : 'GROUND_IDLE',
        autonomyFirmware: 'MATRIX-v4.8.2-BLOS',
        homeAirfieldId: home.airfieldId,
        currentAirfieldId: status === 'IN_FLIGHT' ? null : baseAirfield.airfieldId,
        assignedMissionId: null,
        activeFlightPlanId: null,
        latitude: baseAirfield.latitude,
        longitude: baseAirfield.longitude,
        altitudeFt: status === 'IN_FLIGHT' ? 8500 : baseAirfield.elevationFt,
        groundSpeedKts: status === 'IN_FLIGHT' ? MV250_SPECS.cruiseSpeedKts : 0,
        headingDeg: 0,
        fuelLbs: status === 'REFUELING' ? 420 : Math.round(760 + ((i * 37) % 310)),
        maxFuelLbs: MV250_SPECS.maxFuelLbs,
        batterySocPct: Number((78 + ((i * 11) % 21)).toFixed(1)),
        payloadLbs: 0,
        maxPayloadLbs: MV250_SPECS.maxPayloadLbs,
        cabinVolumeUsedCuFt: 0,
        jmicLoaded: 0,
        turbogeneratorHours: Number((145.2 + i * 11.4).toFixed(1)),
        offboardPowerActive: i === 33, // MV250-33 exporting 1MW ground power at Baler!
        healthScorePct: status === 'MAINTENANCE' ? 76 + (i % 6) : 94 + (i % 7),
        sortiesCompleted: 1 + (i % 6),
        totalCargoDeliveredLbs: (1 + (i % 6)) * 1450,
        lastTelemetryAt: this.simulation.simTimeIso,
        simPhaseTimerSec: status === 'LOADING' ? 25 + (i % 3) * 15 : status === 'REFUELING' ? 35 : 0,
        activeLeg: null,
        waypointIndex: 0,
      });
    }

    // Bind first 28 MV250s to active in-flight missions across the Luzon & Southern Philippines theater
    INITIAL_ACTIVE_MISSIONS.forEach((tpl, idx) => {
      const ac = this.aircraft[idx];
      const origin = afById.get(tpl.pickup)!;
      const dest = afById.get(tpl.delivery)!;
      const missionId = this.nextMissionId();
      const flightPlanId = this.nextFlightPlanId();

      const route = buildFlightPlanRoute({
        origin,
        destination: dest,
        routeType: tpl.routeType,
        payloadLbs: tpl.weightLbs,
        deliveryMethod: tpl.method,
        hazards: this.weatherHazards,
      });

      const fp: FlightPlan = {
        $apiName: 'FlightPlan',
        $primaryKey: flightPlanId,
        flightPlanId,
        missionId,
        aircraftId: ac.aircraftId,
        originAirfieldId: origin.airfieldId,
        destinationAirfieldId: dest.airfieldId,
        routeType: tpl.routeType,
        waypoints: route.waypoints,
        totalDistanceNm: route.totalDistanceNm,
        estimatedFlightTimeMin: route.estimatedFlightTimeMin,
        cruiseAltitudeFt: route.cruiseAltitudeFt,
        cruiseSpeedKts: route.cruiseSpeedKts,
        estimatedFuelBurnLbs: route.estimatedFuelBurnLbs,
        fuelReserveLbs: route.fuelReserveLbs,
        rangeEnvelopeStatus: route.rangeEnvelopeStatus,
        weatherHazardRisk: route.weatherHazardRisk,
        approvalStatus: 'ACTIVE',
        approvedBy: 'JTF-LUZON-AOC',
        updatedAt: this.simulation.simTimeIso,
      };

      const eta = new Date(
        Date.parse(this.simulation.simTimeIso) +
          Math.round(route.estimatedFlightTimeMin * (1 - tpl.progress)) * 60_000
      ).toISOString();

      const msn: TransportMission = {
        $apiName: 'TransportMission',
        $primaryKey: missionId,
        missionId,
        missionCode: missionId,
        priority: tpl.priority,
        status: 'IN_TRANSIT',
        pickupAirfieldId: origin.airfieldId,
        deliveryAirfieldId: dest.airfieldId,
        assignedAircraftId: ac.aircraftId,
        flightPlanId,
        cargoCategory: tpl.category,
        cargoDescription: tpl.description,
        cargoWeightLbs: tpl.weightLbs,
        cargoVolumeCuFt: Math.min(250, Math.round(tpl.jmic * 74 + 18)),
        jmicCount: tpl.jmic,
        deliveryMethod: tpl.method,
        requiresColdChain: Boolean(tpl.coldChain),
        requiresOffboardPower: Boolean(tpl.offboardPower),
        requestedByUnit: tpl.unit,
        createdAt: new Date(Date.parse(this.simulation.simTimeIso) - (40 + idx * 3) * 60_000).toISOString(),
        estimatedArrivalAt: eta,
        completedAt: null,
        progressPct: Math.round(tpl.progress * 100),
        notes: `${tpl.method.replaceAll('_', ' ')} authorized into ${dest.airfieldId}.`,
      };

      // Place aircraft accurately along its flight plan polyline at `tpl.progress`
      const pos = this.interpolateAlongWaypoints(route.waypoints, tpl.progress);
      ac.latitude = pos.lat;
      ac.longitude = pos.lon;
      ac.headingDeg = pos.headingDeg;
      ac.altitudeFt = route.cruiseAltitudeFt;
      ac.groundSpeedKts = route.cruiseSpeedKts;
      ac.assignedMissionId = missionId;
      ac.activeFlightPlanId = flightPlanId;
      ac.payloadLbs = tpl.weightLbs;
      ac.cabinVolumeUsedCuFt = msn.cargoVolumeCuFt;
      ac.jmicLoaded = tpl.jmic;
      ac.activeLeg = 'TO_DELIVERY';
      ac.waypointIndex = pos.nextWpIndex;
      ac.fuelLbs = Math.max(
        260,
        Math.round(MV250_SPECS.maxFuelLbs - route.estimatedFuelBurnLbs * tpl.progress)
      );

      // Flag MV250-15 (Bontoc mountain sling-load) with a realistic weather/caution alert for live C2 demo
      if (ac.aircraftId === 'MV250-15') {
        ac.status = 'EMERGENCY';
        ac.autonomyMode = 'SUPERVISED_BLOS';
      }

      this.flightPlans.push(fp);
      this.missions.push(msn);
    });

    // Create 6 PLANNED missions awaiting aircraft assignment
    INITIAL_PLANNED_MISSIONS.forEach((tpl, idx) => {
      const origin = afById.get(tpl.pickup)!;
      const dest = afById.get(tpl.delivery)!;
      const missionId = this.nextMissionId();
      const flightPlanId = this.nextFlightPlanId();
      const route = buildFlightPlanRoute({
        origin,
        destination: dest,
        routeType: tpl.routeType,
        payloadLbs: tpl.weightLbs,
        deliveryMethod: tpl.method,
        hazards: this.weatherHazards,
      });

      this.flightPlans.push({
        $apiName: 'FlightPlan',
        $primaryKey: flightPlanId,
        flightPlanId,
        missionId,
        aircraftId: null,
        originAirfieldId: origin.airfieldId,
        destinationAirfieldId: dest.airfieldId,
        routeType: tpl.routeType,
        waypoints: route.waypoints,
        totalDistanceNm: route.totalDistanceNm,
        estimatedFlightTimeMin: route.estimatedFlightTimeMin,
        cruiseAltitudeFt: route.cruiseAltitudeFt,
        cruiseSpeedKts: route.cruiseSpeedKts,
        estimatedFuelBurnLbs: route.estimatedFuelBurnLbs,
        fuelReserveLbs: route.fuelReserveLbs,
        rangeEnvelopeStatus: route.rangeEnvelopeStatus,
        weatherHazardRisk: route.weatherHazardRisk,
        approvalStatus: 'VALIDATED',
        approvedBy: 'FOUNDRY-AIP-PLANNER',
        updatedAt: this.simulation.simTimeIso,
      });

      this.missions.push({
        $apiName: 'TransportMission',
        $primaryKey: missionId,
        missionId,
        missionCode: missionId,
        priority: tpl.priority,
        status: 'PLANNED',
        pickupAirfieldId: origin.airfieldId,
        deliveryAirfieldId: dest.airfieldId,
        assignedAircraftId: null,
        flightPlanId,
        cargoCategory: tpl.category,
        cargoDescription: tpl.description,
        cargoWeightLbs: tpl.weightLbs,
        cargoVolumeCuFt: Math.min(250, Math.round(tpl.jmic * 74 + 18)),
        jmicCount: tpl.jmic,
        deliveryMethod: tpl.method,
        requiresColdChain: Boolean(tpl.coldChain),
        requiresOffboardPower: Boolean(tpl.offboardPower),
        requestedByUnit: tpl.unit,
        createdAt: new Date(Date.parse(this.simulation.simTimeIso) - (12 - idx) * 60_000).toISOString(),
        estimatedArrivalAt: null,
        completedAt: null,
        progressPct: 0,
        notes: 'Validated against MV250 envelope; awaiting aircraft assignment.',
      });
    });

    // Seed authentic C2 message traffic
    const baseMs = Date.parse(this.simulation.simTimeIso);
    const seedMessages: Array<Omit<C2Message, '$apiName' | '$primaryKey' | 'messageId'>> = [
      {
        timestamp: new Date(baseMs - 1 * 60_000).toISOString(),
        messageType: 'WEATHER_ADVISORY',
        priority: 'FLASH',
        sender: 'LIFELINE-15 (MATRIX)',
        recipient: 'JTF-LUZON-C2 (CLARK)',
        channel: 'SATCOM_BLOS',
        aircraftId: 'MV250-15',
        missionId: 'MSN-LL-015',
        airfieldId: 'LZ-BONTOC',
        body: 'CAUTION: Severe downdraft & 36 kt gusting shear over Cordillera Ridge en route LZ-BONTOC with 1,450 lb surgical sling pod. Requesting supervisor authorization to hold, re-route, or divert to Baguio/Clark.',
        acknowledged: false,
        acknowledgedBy: null,
      },
      {
        timestamp: new Date(baseMs - 3 * 60_000).toISOString(),
        messageType: 'SITREP',
        priority: 'FLASH',
        sender: 'BALER GROUND ZERO EOC',
        recipient: 'JTF-LUZON-C2 (CLARK)',
        channel: 'SATCOM_BLOS',
        aircraftId: 'MV250-33',
        missionId: null,
        airfieldId: 'RPUR',
        body: 'LIFELINE-33 on VTOL Pad 1 exporting 420 kW offboard power via GE 1.3MW turbogenerator to Aurora Provincial Hospital triage wing. Runway 05/23 remains obstructed—VTOL pads 1-4 clear.',
        acknowledged: false,
        acknowledgedBy: null,
      },
      {
        timestamp: new Date(baseMs - 5 * 60_000).toISOString(),
        messageType: 'WEATHER_ADVISORY',
        priority: 'IMMEDIATE',
        sender: 'PAGASA / JTF METOC',
        recipient: 'ALL LIFELINE UNITS',
        channel: 'LINK_16',
        aircraftId: null,
        missionId: null,
        airfieldId: null,
        body: 'Super Typhoon AMIHAN remnant eye-wall exiting Lingayen Gulf (16.95N 119.85E, 58 kt max gusts). Sierra Madre feeder band active 11,000 ft tops. Enforce Weather Avoidance Corridor for Aurora/Cagayan transit.',
        acknowledged: false,
        acknowledgedBy: null,
      },
      {
        timestamp: new Date(baseMs - 8 * 60_000).toISOString(),
        messageType: 'TASKING_ORDER',
        priority: 'FLASH',
        sender: 'JTF-LUZON-C2 (CLARK)',
        recipient: 'LIFELINE-01',
        channel: 'SATCOM_BLOS',
        aircraftId: 'MV250-01',
        missionId: 'MSN-LL-001',
        airfieldId: 'RPUR',
        body: 'Execute intra-theater cold-chain blood plasma delivery RPVM (Mactan-Cebu) -> RPUR (Baler). 960 lbs / 2 JMIC, VTOL pad landing authorized.',
        acknowledged: true,
        acknowledgedBy: 'MATRIX-AUTO-ACK',
      },
      {
        timestamp: new Date(baseMs - 11 * 60_000).toISOString(),
        messageType: 'POSITION_REPORT',
        priority: 'ROUTINE',
        sender: 'LIFELINE-09 (MATRIX)',
        recipient: 'JTF-LUZON-C2 (CLARK)',
        channel: 'MATRIX_AUTONOMY',
        aircraftId: 'MV250-09',
        missionId: 'MSN-LL-009',
        airfieldId: 'RPUR',
        body: 'Passing WP3 ENROUTE-MID FL085 GS 175 kts, JP-8 845 lbs, Battery 91%. Carrying 1,850 lbs potable water from Bicol (RPLK) -> Baler (RPUR).',
        acknowledged: true,
        acknowledgedBy: 'WATCH-OFFICER-1',
      },
      {
        timestamp: new Date(baseMs - 15 * 60_000).toISOString(),
        messageType: 'DELIVERY_CONFIRM',
        priority: 'PRIORITY',
        sender: 'LIFELINE-33 (MATRIX)',
        recipient: 'JTF-LUZON-C2 (CLARK)',
        channel: 'SATCOM_BLOS',
        aircraftId: 'MV250-33',
        missionId: null,
        airfieldId: 'RPUR',
        body: 'Delivered 1,800 lbs trauma medical & water JMICs at RPUR Pad 1. Transitioned to HOVER_POWER_SUPPORT / ground export mode per Aurora EOC request.',
        acknowledged: true,
        acknowledgedBy: 'WATCH-OFFICER-1',
      },
      {
        timestamp: new Date(baseMs - 19 * 60_000).toISOString(),
        messageType: 'MAINTENANCE_ALERT',
        priority: 'PRIORITY',
        sender: 'DET-ALPHA MX (CLARK)',
        recipient: 'JTF-LUZON-C2 (CLARK)',
        channel: 'VHF_ATC',
        aircraftId: 'MV250-48',
        missionId: null,
        airfieldId: 'RPLC',
        body: 'MV250-48 & MV250-49 undergoing scheduled 250-hr lift-prop inverter & turbogenerator borescope inspection. Est RTS +4 hrs.',
        acknowledged: true,
        acknowledgedBy: 'MX-CHIEF',
      },
      {
        timestamp: new Date(baseMs - 24 * 60_000).toISOString(),
        messageType: 'FLIGHT_PLAN_AUTH',
        priority: 'IMMEDIATE',
        sender: 'CAAP / PAF AIRSPACE C2',
        recipient: 'ALL LIFELINE UNITS',
        channel: 'LINK_16',
        aircraftId: null,
        missionId: null,
        airfieldId: 'RPLC',
        body: 'Humanitarian UAV Corridor LUZON-NORTH (FL045-FL160) cleared for 50x BETA MV250 autonomous operations. Southern supply bridge RPVM/RPVI/RPLK -> RPLC active.',
        acknowledged: true,
        acknowledgedBy: 'JTF-AOC',
      },
    ];

    for (const msg of seedMessages) {
      const id = this.nextC2Id();
      this.c2Messages.push({
        $apiName: 'C2Message',
        $primaryKey: id,
        messageId: id,
        ...msg,
      });
    }

    this.recomputeAirfieldPads();
  }

  public nextMissionId(): string {
    return `MSN-LL-${String(this.missionSeq++).padStart(3, '0')}`;
  }

  public nextFlightPlanId(): string {
    return `FP-LL-${String(this.flightPlanSeq++).padStart(3, '0')}`;
  }

  public nextC2Id(): string {
    return `C2-${String(this.c2Seq++).padStart(4, '0')}`;
  }

  public interpolateAlongWaypoints(
    waypoints: FlightPlan['waypoints'],
    progress01: number
  ): { lat: number; lon: number; headingDeg: number; nextWpIndex: number } {
    if (waypoints.length < 2) {
      const w = waypoints[0] ?? { lat: 15.1858, lon: 120.5597 };
      return { lat: w.lat, lon: w.lon, headingDeg: 0, nextWpIndex: 0 };
    }
    const segLengths: number[] = [];
    let total = 0;
    for (let i = 0; i < waypoints.length - 1; i++) {
      const d = haversineDistanceNm(
        waypoints[i].lat,
        waypoints[i].lon,
        waypoints[i + 1].lat,
        waypoints[i + 1].lon
      );
      segLengths.push(d);
      total += d;
    }
    const targetDist = Math.max(0, Math.min(1, progress01)) * total;
    let acc = 0;
    for (let i = 0; i < segLengths.length; i++) {
      const seg = segLengths[i];
      if (acc + seg >= targetDist || i === segLengths.length - 1) {
        const t = seg > 0 ? Math.max(0, Math.min(1, (targetDist - acc) / seg)) : 0;
        const a = waypoints[i];
        const b = waypoints[i + 1];
        return {
          lat: Number((a.lat + (b.lat - a.lat) * t).toFixed(5)),
          lon: Number((a.lon + (b.lon - a.lon) * t).toFixed(5)),
          headingDeg: bearingDeg(a.lat, a.lon, b.lat, b.lon),
          nextWpIndex: i + 1,
        };
      }
      acc += seg;
    }
    const last = waypoints[waypoints.length - 1];
    return { lat: last.lat, lon: last.lon, headingDeg: 0, nextWpIndex: waypoints.length - 1 };
  }

  public recomputeAirfieldPads(): void {
    const counts = new Map<string, number>();
    for (const ac of this.aircraft) {
      if (ac.status !== 'IN_FLIGHT' && ac.status !== 'EMERGENCY' && ac.currentAirfieldId) {
        counts.set(ac.currentAirfieldId, (counts.get(ac.currentAirfieldId) ?? 0) + 1);
      }
    }
    for (const af of this.airfields) {
      af.vtolPadsOccupied = counts.get(af.airfieldId) ?? 0;
    }
  }

  public getSnapshot(): TheaterSnapshot {
    return {
      ontologyRid: ONTOLOGY_RID,
      mode: 'emulator',
      simulation: { ...this.simulation },
      aircraft: this.aircraft,
      airfields: this.airfields,
      missions: this.missions,
      flightPlans: this.flightPlans,
      c2Messages: this.c2Messages,
      weatherHazards: this.weatherHazards,
      cargoDemands: this.cargoDemands,
    };
  }

  public getCollection(objectType: OntologyObjectTypeName): Array<Record<string, unknown>> {
    switch (objectType) {
      case 'Mv250Aircraft':
        return this.aircraft as unknown as Array<Record<string, unknown>>;
      case 'Airfield':
        return this.airfields as unknown as Array<Record<string, unknown>>;
      case 'TransportMission':
        return this.missions as unknown as Array<Record<string, unknown>>;
      case 'FlightPlan':
        return this.flightPlans as unknown as Array<Record<string, unknown>>;
      case 'C2Message':
        return this.c2Messages as unknown as Array<Record<string, unknown>>;
      case 'WeatherHazard':
        return this.weatherHazards as unknown as Array<Record<string, unknown>>;
      case 'CargoDemand':
        return this.cargoDemands as unknown as Array<Record<string, unknown>>;
    }
  }

  /**
   * Foundry OSDK v2-compatible fetchPage query ($where, $orderBy, $pageSize)
   */
  public fetchObjects(
    objectType: OntologyObjectTypeName,
    options?: {
      pageSize?: number;
      where?: Record<string, unknown>;
      orderBy?: Record<string, 'asc' | 'desc'>;
    }
  ): { data: Array<Record<string, unknown>>; nextPageToken: string | null; totalCount: number } {
    let items = [...this.getCollection(objectType)];

    if (options?.where) {
      for (const [key, expected] of Object.entries(options.where)) {
        if (expected === undefined || expected === null) continue;
        items = items.filter((item) => item[key] === expected);
      }
    }

    if (options?.orderBy) {
      const entries = Object.entries(options.orderBy);
      if (entries.length > 0) {
        const [field, dir] = entries[0];
        items.sort((a, b) => {
          const av = a[field];
          const bv = b[field];
          if (av === bv) return 0;
          if (av == null) return 1;
          if (bv == null) return -1;
          const cmp = av < bv ? -1 : 1;
          return dir === 'desc' ? -cmp : cmp;
        });
      }
    }

    const totalCount = items.length;
    const pageSize = options?.pageSize ?? 200;
    const data = items.slice(0, pageSize);
    return {
      data,
      nextPageToken: items.length > pageSize ? String(pageSize) : null,
      totalCount,
    };
  }

  public getObject(
    objectType: OntologyObjectTypeName,
    primaryKey: string
  ): Record<string, unknown> | undefined {
    return this.getCollection(objectType).find((item) => item.$primaryKey === primaryKey);
  }

  public pushC2Message(params: SendC2MessageParams): C2Message {
    const id = this.nextC2Id();
    const msg: C2Message = {
      $apiName: 'C2Message',
      $primaryKey: id,
      messageId: id,
      timestamp: this.simulation.simTimeIso,
      messageType: params.messageType,
      priority: params.priority,
      sender: params.sender,
      recipient: params.recipient,
      channel: params.channel,
      aircraftId: params.aircraftId ?? null,
      missionId: params.missionId ?? null,
      airfieldId: params.airfieldId ?? null,
      body: params.body,
      acknowledged: false,
      acknowledgedBy: null,
    };
    this.c2Messages.unshift(msg);
    if (this.c2Messages.length > 250) {
      this.c2Messages.length = 250;
    }
    return msg;
  }

  // ==================== FOUNDRY ONTOLOGY ACTIONS ====================

  public applyAction(actionType: string, parameters: Record<string, unknown>): {
    validation: { result: 'VALID' | 'INVALID'; submissionCriteria: unknown[] };
    edits: { type: 'edits'; addedObjectCount: number; modifiedObjectCount: number };
    result: unknown;
  } {
    switch (actionType) {
      case 'createTransportMission':
        return this.actionCreateTransportMission(parameters as unknown as CreateTransportMissionParams);
      case 'assignAircraftToMission':
        return this.actionAssignAircraftToMission(parameters as unknown as AssignAircraftParams);
      case 'rerouteFlightPlan':
        return this.actionRerouteFlightPlan(parameters as unknown as RerouteFlightPlanParams);
      case 'divertAircraft':
        return this.actionDivertAircraft(parameters as unknown as DivertAircraftParams);
      case 'sendC2Message': {
        const msg = this.pushC2Message(parameters as unknown as SendC2MessageParams);
        return {
          validation: { result: 'VALID', submissionCriteria: [] },
          edits: { type: 'edits', addedObjectCount: 1, modifiedObjectCount: 0 },
          result: msg,
        };
      }
      case 'acknowledgeC2Message':
        return this.actionAcknowledgeC2Message(parameters as unknown as AcknowledgeC2MessageParams);
      case 'autoDispatchFleet':
        return this.actionAutoDispatchFleet(parameters as unknown as AutoDispatchFleetParams);
      default:
        throw new Error(`Unknown Foundry Ontology ActionType: ${actionType}`);
    }
  }

  private actionCreateTransportMission(params: CreateTransportMissionParams) {
    const pickup = this.airfields.find((a) => a.airfieldId === params.pickupAirfieldId);
    const delivery = this.airfields.find((a) => a.airfieldId === params.deliveryAirfieldId);
    if (!pickup || !delivery) {
      throw new Error('Pickup or delivery airfield not found in Ontology.');
    }
    if (pickup.airfieldId === delivery.airfieldId) {
      throw new Error('Pickup and delivery airfields must be distinct.');
    }
    if (params.cargoWeightLbs <= 0 || params.cargoWeightLbs > MV250_SPECS.maxPayloadLbs) {
      throw new Error(
        `Cargo weight (${params.cargoWeightLbs} lbs) must be between 1 and ${MV250_SPECS.maxPayloadLbs} lbs for BETA MV250.`
      );
    }
    if (params.jmicCount < 0 || params.jmicCount > MV250_SPECS.maxJmicContainers) {
      throw new Error(`JMIC count (${params.jmicCount}) exceeds MV250 cabin limit (3 JMICs).`);
    }
    if (
      params.deliveryMethod === 'CTOL_RUNWAY_UNLOAD' &&
      delivery.runwayStatus !== 'OPEN'
    ) {
      throw new Error(
        `CTOL_RUNWAY_UNLOAD not permitted at ${delivery.airfieldId} (runway status: ${delivery.runwayStatus}). Use VTOL_LAND_UNLOAD, SLING_LOAD_RELEASE, or LOW_ALTITUDE_AIRDROP.`
      );
    }

    const routeType: RouteType = params.routeType ?? 'DIRECT_VTOL';
    const route = buildFlightPlanRoute({
      origin: pickup,
      destination: delivery,
      routeType,
      payloadLbs: params.cargoWeightLbs,
      deliveryMethod: params.deliveryMethod,
      hazards: this.weatherHazards,
    });

    const env = evaluateRangeEnvelope(route.totalDistanceNm, params.cargoWeightLbs);
    if (!env.feasible) {
      throw new Error(
        `Mission exceeds BETA MV250 payload-range envelope: ${route.totalDistanceNm} nm route requires <= ${Math.round(env.maxAllowedNm)} nm max range at ${params.cargoWeightLbs} lbs payload. Reduce payload or stage via Clark/Bicol.`
      );
    }

    const missionId = this.nextMissionId();
    const flightPlanId = this.nextFlightPlanId();

    const fp: FlightPlan = {
      $apiName: 'FlightPlan',
      $primaryKey: flightPlanId,
      flightPlanId,
      missionId,
      aircraftId: null,
      originAirfieldId: pickup.airfieldId,
      destinationAirfieldId: delivery.airfieldId,
      routeType,
      waypoints: route.waypoints,
      totalDistanceNm: route.totalDistanceNm,
      estimatedFlightTimeMin: route.estimatedFlightTimeMin,
      cruiseAltitudeFt: route.cruiseAltitudeFt,
      cruiseSpeedKts: route.cruiseSpeedKts,
      estimatedFuelBurnLbs: route.estimatedFuelBurnLbs,
      fuelReserveLbs: route.fuelReserveLbs,
      rangeEnvelopeStatus: route.rangeEnvelopeStatus,
      weatherHazardRisk: route.weatherHazardRisk,
      approvalStatus: 'VALIDATED',
      approvedBy: 'JTF-LUZON-PLANNER',
      updatedAt: this.simulation.simTimeIso,
    };

    const mission: TransportMission = {
      $apiName: 'TransportMission',
      $primaryKey: missionId,
      missionId,
      missionCode: missionId,
      priority: params.priority,
      status: 'PLANNED',
      pickupAirfieldId: pickup.airfieldId,
      deliveryAirfieldId: delivery.airfieldId,
      assignedAircraftId: null,
      flightPlanId,
      cargoCategory: params.cargoCategory,
      cargoDescription: params.cargoDescription || `${params.cargoCategory} relief package`,
      cargoWeightLbs: params.cargoWeightLbs,
      cargoVolumeCuFt: Math.min(250, Math.max(25, params.jmicCount * 75 + 20)),
      jmicCount: params.jmicCount,
      deliveryMethod: params.deliveryMethod,
      requiresColdChain: Boolean(params.requiresColdChain),
      requiresOffboardPower: Boolean(params.requiresOffboardPower),
      requestedByUnit: params.requestedByUnit || `${delivery.airfieldId} Relief EOC`,
      createdAt: this.simulation.simTimeIso,
      estimatedArrivalAt: null,
      completedAt: null,
      progressPct: 0,
      notes: `Planned via Foundry OSDK (${route.totalDistanceNm} nm, ${route.rangeEnvelopeStatus}).`,
    };

    this.flightPlans.unshift(fp);
    this.missions.unshift(mission);

    if (params.assignedAircraftId) {
      this.assignAircraftInternal(mission, fp, params.assignedAircraftId);
    } else {
      this.pushC2Message({
        messageType: 'FLIGHT_PLAN_AUTH',
        priority: params.priority,
        sender: 'JTF-LUZON-PLANNER',
        recipient: 'FLEET-OPS',
        channel: 'LINK_16',
        missionId,
        airfieldId: delivery.airfieldId,
        body: `Created ${missionId} (${pickup.airfieldId} -> ${delivery.airfieldId}, ${params.cargoWeightLbs} lbs ${params.cargoCategory}, ${params.deliveryMethod}). FlightPlan ${flightPlanId} validated (${route.totalDistanceNm} nm).`,
      });
    }

    return {
      validation: { result: 'VALID' as const, submissionCriteria: [] },
      edits: { type: 'edits' as const, addedObjectCount: 3, modifiedObjectCount: params.assignedAircraftId ? 1 : 0 },
      result: { mission, flightPlan: fp },
    };
  }

  private assignAircraftInternal(
    mission: TransportMission,
    fp: FlightPlan,
    aircraftId: string
  ): Mv250Aircraft {
    const ac = this.aircraft.find((a) => a.aircraftId === aircraftId);
    if (!ac) throw new Error(`Aircraft ${aircraftId} not found.`);
    if (ac.status !== 'READY') {
      throw new Error(`Aircraft ${aircraftId} is currently ${ac.status}; select a READY MV250.`);
    }

    const pickup = this.airfields.find((a) => a.airfieldId === mission.pickupAirfieldId)!;
    mission.assignedAircraftId = ac.aircraftId;
    fp.aircraftId = ac.aircraftId;
    fp.approvalStatus = 'ACTIVE';
    fp.updatedAt = this.simulation.simTimeIso;

    ac.assignedMissionId = mission.missionId;
    ac.activeFlightPlanId = fp.flightPlanId;
    ac.offboardPowerActive = false;

    const alreadyAtPickup = ac.currentAirfieldId === pickup.airfieldId;
    if (alreadyAtPickup) {
      mission.status = 'LOADING';
      ac.status = 'LOADING';
      ac.autonomyMode = 'GROUND_IDLE';
      ac.simPhaseTimerSec = 20;
      ac.activeLeg = 'TO_DELIVERY';
      ac.waypointIndex = 1;
    } else {
      mission.status = 'EN_ROUTE_PICKUP';
      ac.status = 'IN_FLIGHT';
      ac.autonomyMode = 'MATRIX_AUTONOMOUS';
      ac.currentAirfieldId = null;
      ac.altitudeFt = 7500;
      ac.groundSpeedKts = MV250_SPECS.cruiseSpeedKts;
      ac.headingDeg = bearingDeg(ac.latitude, ac.longitude, pickup.latitude, pickup.longitude);
      ac.activeLeg = 'TO_PICKUP';
      ac.waypointIndex = 0;
    }

    mission.estimatedArrivalAt = new Date(
      Date.parse(this.simulation.simTimeIso) + (fp.estimatedFlightTimeMin + 12) * 60_000
    ).toISOString();

    this.recomputeAirfieldPads();

    this.pushC2Message({
      messageType: 'TASKING_ORDER',
      priority: mission.priority,
      sender: 'JTF-LUZON-C2 (CLARK)',
      recipient: ac.callsign,
      channel: 'SATCOM_BLOS',
      aircraftId: ac.aircraftId,
      missionId: mission.missionId,
      airfieldId: mission.deliveryAirfieldId,
      body: `ASSIGNED ${mission.missionCode}: ${mission.pickupAirfieldId} -> ${mission.deliveryAirfieldId} | ${mission.cargoWeightLbs} lbs ${mission.cargoCategory} (${mission.jmicCount} JMIC) via ${mission.deliveryMethod}. Matrix FlightPlan ${fp.flightPlanId} uploaded.`,
    });

    return ac;
  }

  private actionAssignAircraftToMission(params: AssignAircraftParams) {
    const mission = this.missions.find((m) => m.missionId === params.missionId);
    if (!mission) throw new Error(`Mission ${params.missionId} not found.`);
    if (mission.status !== 'PLANNED') {
      throw new Error(`Mission ${mission.missionId} is ${mission.status}, not PLANNED.`);
    }
    const fp = this.flightPlans.find((f) => f.flightPlanId === mission.flightPlanId);
    if (!fp) throw new Error(`FlightPlan for ${mission.missionId} not found.`);

    const ac = this.assignAircraftInternal(mission, fp, params.aircraftId);
    return {
      validation: { result: 'VALID' as const, submissionCriteria: [] },
      edits: { type: 'edits' as const, addedObjectCount: 1, modifiedObjectCount: 3 },
      result: { mission, aircraft: ac, flightPlan: fp },
    };
  }

  private actionRerouteFlightPlan(params: RerouteFlightPlanParams) {
    const fp = this.flightPlans.find((f) => f.flightPlanId === params.flightPlanId);
    if (!fp) throw new Error(`FlightPlan ${params.flightPlanId} not found.`);
    const mission = this.missions.find((m) => m.missionId === fp.missionId);
    const origin = this.airfields.find((a) => a.airfieldId === fp.originAirfieldId)!;
    const dest = this.airfields.find((a) => a.airfieldId === fp.destinationAirfieldId)!;

    const route = buildFlightPlanRoute({
      origin,
      destination: dest,
      routeType: params.routeType,
      payloadLbs: mission?.cargoWeightLbs ?? 1000,
      deliveryMethod: mission?.deliveryMethod ?? 'VTOL_LAND_UNLOAD',
      hazards: this.weatherHazards,
      cruiseAltitudeFt: params.cruiseAltitudeFt,
    });

    fp.routeType = params.routeType;
    fp.waypoints = route.waypoints;
    fp.totalDistanceNm = route.totalDistanceNm;
    fp.estimatedFlightTimeMin = route.estimatedFlightTimeMin;
    fp.cruiseAltitudeFt = route.cruiseAltitudeFt;
    fp.cruiseSpeedKts = route.cruiseSpeedKts;
    fp.estimatedFuelBurnLbs = route.estimatedFuelBurnLbs;
    fp.fuelReserveLbs = route.fuelReserveLbs;
    fp.rangeEnvelopeStatus = route.rangeEnvelopeStatus;
    fp.weatherHazardRisk = route.weatherHazardRisk;
    fp.updatedAt = this.simulation.simTimeIso;

    if (fp.aircraftId) {
      const ac = this.aircraft.find((a) => a.aircraftId === fp.aircraftId);
      if (ac) {
        if (ac.status === 'EMERGENCY') {
          ac.status = 'IN_FLIGHT';
          ac.autonomyMode = 'MATRIX_AUTONOMOUS';
        }
        ac.altitudeFt = fp.cruiseAltitudeFt;
        ac.groundSpeedKts = fp.cruiseSpeedKts;
        ac.waypointIndex = Math.min(2, fp.waypoints.length - 1);
      }
    }

    this.pushC2Message({
      messageType: 'FLIGHT_PLAN_AUTH',
      priority: 'IMMEDIATE',
      sender: 'JTF-LUZON-C2 (CLARK)',
      recipient: fp.aircraftId ? this.aircraft.find((a) => a.aircraftId === fp.aircraftId)?.callsign ?? fp.aircraftId : 'FLEET-OPS',
      channel: 'MATRIX_AUTONOMY',
      aircraftId: fp.aircraftId,
      missionId: fp.missionId,
      airfieldId: fp.destinationAirfieldId,
      body: `Re-routed ${fp.flightPlanId} to ${fp.routeType} @ FL${Math.round(fp.cruiseAltitudeFt / 100)} (${fp.totalDistanceNm} nm, WX Risk: ${fp.weatherHazardRisk}).`,
    });

    return {
      validation: { result: 'VALID' as const, submissionCriteria: [] },
      edits: { type: 'edits' as const, addedObjectCount: 1, modifiedObjectCount: 2 },
      result: fp,
    };
  }

  private actionDivertAircraft(params: DivertAircraftParams) {
    const ac = this.aircraft.find((a) => a.aircraftId === params.aircraftId);
    if (!ac) throw new Error(`Aircraft ${params.aircraftId} not found.`);
    const alt = this.airfields.find((a) => a.airfieldId === params.alternateAirfieldId);
    if (!alt) throw new Error(`Alternate airfield ${params.alternateAirfieldId} not found.`);

    const mission = ac.assignedMissionId
      ? this.missions.find((m) => m.missionId === ac.assignedMissionId)
      : undefined;
    const fp = ac.activeFlightPlanId
      ? this.flightPlans.find((f) => f.flightPlanId === ac.activeFlightPlanId)
      : undefined;

    const divertDist = haversineDistanceNm(ac.latitude, ac.longitude, alt.latitude, alt.longitude);
    const divertWps: FlightPlan['waypoints'] = [
      {
        seq: 1,
        name: 'DIVERT-POS',
        lat: Number(ac.latitude.toFixed(4)),
        lon: Number(ac.longitude.toFixed(4)),
        altitudeFt: Math.max(ac.altitudeFt, 6500),
        speedKts: MV250_SPECS.cruiseSpeedKts,
        action: 'WEATHER_DEVIATION',
      },
      {
        seq: 2,
        name: `${alt.airfieldId} ALT-LZ`,
        lat: Number(alt.latitude.toFixed(4)),
        lon: Number(alt.longitude.toFixed(4)),
        altitudeFt: alt.elevationFt,
        speedKts: 0,
        action: 'LAND_VTOL',
      },
    ];

    if (fp) {
      fp.destinationAirfieldId = alt.airfieldId;
      fp.waypoints = divertWps;
      fp.totalDistanceNm = Math.round(divertDist * 10) / 10;
      fp.estimatedFlightTimeMin = Math.max(8, Math.round((divertDist / 175) * 60 + 5));
      fp.approvalStatus = 'DIVERTED';
      fp.weatherHazardRisk = 'LOW';
      fp.updatedAt = this.simulation.simTimeIso;
    }

    if (mission) {
      mission.status = 'DIVERTED';
      mission.deliveryAirfieldId = alt.airfieldId;
      mission.notes = `Diverted to ${alt.airfieldId}: ${params.reason}`;
    }

    ac.status = 'IN_FLIGHT';
    ac.autonomyMode = 'SUPERVISED_BLOS';
    ac.activeLeg = 'DIVERT';
    ac.waypointIndex = 1;
    ac.headingDeg = bearingDeg(ac.latitude, ac.longitude, alt.latitude, alt.longitude);
    ac.groundSpeedKts = MV250_SPECS.cruiseSpeedKts;

    this.pushC2Message({
      messageType: 'DIVERT_ORDER',
      priority: 'FLASH',
      sender: 'JTF-LUZON-C2 (CLARK)',
      recipient: ac.callsign,
      channel: 'SATCOM_BLOS',
      aircraftId: ac.aircraftId,
      missionId: mission?.missionId ?? null,
      airfieldId: alt.airfieldId,
      body: `DIVERT IMMEDIATE: ${ac.callsign} proceed direct ${alt.airfieldId} (${alt.name}, ${Math.round(divertDist)} nm). Reason: ${params.reason}.`,
    });

    return {
      validation: { result: 'VALID' as const, submissionCriteria: [] },
      edits: { type: 'edits' as const, addedObjectCount: 1, modifiedObjectCount: 3 },
      result: { aircraft: ac, mission, flightPlan: fp },
    };
  }

  private actionAcknowledgeC2Message(params: AcknowledgeC2MessageParams) {
    const msg = this.c2Messages.find((m) => m.messageId === params.messageId);
    if (!msg) throw new Error(`C2Message ${params.messageId} not found.`);
    msg.acknowledged = true;
    msg.acknowledgedBy = params.acknowledgedBy || 'WATCH-OFFICER-1';
    return {
      validation: { result: 'VALID' as const, submissionCriteria: [] },
      edits: { type: 'edits' as const, addedObjectCount: 0, modifiedObjectCount: 1 },
      result: msg,
    };
  }

  private actionAutoDispatchFleet(params: AutoDispatchFleetParams) {
    const maxDispatches = params.maxDispatches ?? 6;
    let dispatched = 0;
    const dispatchedMissions: string[] = [];

    const readyAircraft = () =>
      this.aircraft.filter((a) => a.status === 'READY' && a.fuelLbs >= 400);

    // 1. First assign READY MV250s to existing PLANNED missions by priority
    const priorityRank: Record<MissionPriority, number> = {
      FLASH: 0,
      IMMEDIATE: 1,
      PRIORITY: 2,
      ROUTINE: 3,
    };
    const planned = this.missions
      .filter((m) => m.status === 'PLANNED')
      .sort((a, b) => priorityRank[a.priority] - priorityRank[b.priority]);

    for (const mission of planned) {
      if (dispatched >= maxDispatches) break;
      const candidates = readyAircraft();
      if (candidates.length === 0) break;
      const pickup = this.airfields.find((a) => a.airfieldId === mission.pickupAirfieldId)!;
      // Pick closest ready MV250 to the pickup airfield
      candidates.sort(
        (a, b) =>
          haversineDistanceNm(a.latitude, a.longitude, pickup.latitude, pickup.longitude) -
          haversineDistanceNm(b.latitude, b.longitude, pickup.latitude, pickup.longitude)
      );
      const fp = this.flightPlans.find((f) => f.flightPlanId === mission.flightPlanId);
      if (fp) {
        this.assignAircraftInternal(mission, fp, candidates[0].aircraftId);
        dispatched++;
        dispatchedMissions.push(mission.missionCode);
      }
    }

    // 2. If capacity remains, synthesize new missions from OPEN/IN_PROGRESS CargoDemand
    const urgencyRank: Record<CargoDemand['urgency'], number> = {
      CRITICAL: 0,
      HIGH: 1,
      STANDARD: 2,
    };
    const openDemands = this.cargoDemands
      .filter((d) => d.status !== 'FULFILLED' && d.requestedLbs > d.deliveredLbs)
      .sort((a, b) => urgencyRank[a.urgency] - urgencyRank[b.urgency]);

    const supplyHubs = this.airfields.filter(
      (a) => (a.role === 'STAGING_HUB' || a.role === 'SOUTHERN_SUPPLY_HUB') && a.cargoStockLbs > 5000
    );

    for (const demand of openDemands) {
      if (dispatched >= maxDispatches) break;
      const candidates = readyAircraft();
      if (candidates.length === 0) break;
      const dest = this.airfields.find((a) => a.airfieldId === demand.airfieldId);
      if (!dest) continue;

      // Pick nearest feasible supply hub
      const sortedHubs = [...supplyHubs].sort(
        (a, b) =>
          haversineDistanceNm(a.latitude, a.longitude, dest.latitude, dest.longitude) -
          haversineDistanceNm(b.latitude, b.longitude, dest.latitude, dest.longitude)
      );
      const hub = sortedHubs[0];
      if (!hub) continue;

      const dist = haversineDistanceNm(hub.latitude, hub.longitude, dest.latitude, dest.longitude);
      const remaining = demand.requestedLbs - demand.deliveredLbs;
      const maxWt = dist <= 230 ? 1900 : 960;
      const weightLbs = Math.min(remaining, maxWt);
      const jmicCount = weightLbs > 1300 ? 3 : weightLbs > 700 ? 2 : 1;

      candidates.sort(
        (a, b) =>
          haversineDistanceNm(a.latitude, a.longitude, hub.latitude, hub.longitude) -
          haversineDistanceNm(b.latitude, b.longitude, hub.latitude, hub.longitude)
      );

      const res = this.actionCreateTransportMission({
        pickupAirfieldId: hub.airfieldId,
        deliveryAirfieldId: dest.airfieldId,
        cargoCategory: demand.cargoCategory,
        cargoDescription: `AIP Auto-Dispatched ${demand.cargoCategory} relief (${demand.demandId})`,
        cargoWeightLbs: weightLbs,
        jmicCount,
        deliveryMethod: demand.preferredDeliveryMethod,
        priority: demand.urgency === 'CRITICAL' ? 'FLASH' : 'IMMEDIATE',
        assignedAircraftId: candidates[0].aircraftId,
        routeType: 'WEATHER_AVOIDANCE_CORRIDOR',
        requiresColdChain: demand.cargoCategory === 'MEDICAL_TRAUMA',
        requiresOffboardPower: demand.preferredDeliveryMethod === 'HOVER_POWER_SUPPORT',
        requestedByUnit: `${dest.airfieldId} EOC (AIP Auto-Match)`,
      });
      demand.status = 'IN_PROGRESS';
      dispatched++;
      dispatchedMissions.push((res.result as { mission: TransportMission }).mission.missionCode);
    }

    if (dispatched > 0) {
      this.pushC2Message({
        messageType: 'SITREP',
        priority: 'PRIORITY',
        sender: 'FOUNDRY-AIP-DISPATCHER',
        recipient: 'JTF-LUZON-C2 (CLARK)',
        channel: 'LINK_16',
        body: `AIP Auto-Dispatch tasked ${dispatched} READY MV250 aircraft (${dispatchedMissions.join(', ')}) optimizing payload-range envelopes and Luzon typhoon demand urgency.`,
      });
    }

    return {
      validation: { result: 'VALID' as const, submissionCriteria: [] },
      edits: { type: 'edits' as const, addedObjectCount: dispatched, modifiedObjectCount: dispatched * 2 },
      result: { dispatchedCount: dispatched, missionCodes: dispatchedMissions },
    };
  }
}
