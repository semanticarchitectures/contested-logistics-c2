import type {
  AcknowledgeC2MessageParams,
  Airfield,
  AssignAircraftParams,
  AutoDispatchFleetParams,
  C2Message,
  CargoDemand,
  CreateTransportMissionParams,
  DivertAircraftParams,
  FlightPlan,
  Mv250Aircraft,
  RerouteFlightPlanParams,
  SendC2MessageParams,
  TransportMission,
  WeatherHazard,
} from '@shared/types';

export const $ontologyRid =
  import.meta.env.VITE_FOUNDRY_ONTOLOGY_RID ||
  'ri.ontology.main.ontology.luzon-lifeline-001';

export interface ObjectTypeDescriptor<T> {
  readonly type: 'object';
  readonly apiName: string;
  readonly rid: string;
  readonly displayName: string;
  readonly __phantom?: T;
}

export interface ActionTypeDescriptor<P> {
  readonly type: 'action';
  readonly apiName: string;
  readonly rid: string;
  readonly displayName: string;
  readonly __phantom?: P;
}

export const Mv250AircraftType: ObjectTypeDescriptor<Mv250Aircraft> = {
  type: 'object',
  apiName: 'Mv250Aircraft',
  rid: 'ri.ontology.main.object-type.mv250-aircraft',
  displayName: 'MV250 Cargo UAV',
};

export const AirfieldType: ObjectTypeDescriptor<Airfield> = {
  type: 'object',
  apiName: 'Airfield',
  rid: 'ri.ontology.main.object-type.airfield',
  displayName: 'Theater Airfield / LZ',
};

export const TransportMissionType: ObjectTypeDescriptor<TransportMission> = {
  type: 'object',
  apiName: 'TransportMission',
  rid: 'ri.ontology.main.object-type.transport-mission',
  displayName: 'Transport Mission',
};

export const FlightPlanType: ObjectTypeDescriptor<FlightPlan> = {
  type: 'object',
  apiName: 'FlightPlan',
  rid: 'ri.ontology.main.object-type.flight-plan',
  displayName: 'Flight Plan',
};

export const C2MessageType: ObjectTypeDescriptor<C2Message> = {
  type: 'object',
  apiName: 'C2Message',
  rid: 'ri.ontology.main.object-type.c2-message',
  displayName: 'C2 Message',
};

export const WeatherHazardType: ObjectTypeDescriptor<WeatherHazard> = {
  type: 'object',
  apiName: 'WeatherHazard',
  rid: 'ri.ontology.main.object-type.weather-hazard',
  displayName: 'Weather Hazard',
};

export const CargoDemandType: ObjectTypeDescriptor<CargoDemand> = {
  type: 'object',
  apiName: 'CargoDemand',
  rid: 'ri.ontology.main.object-type.cargo-demand',
  displayName: 'Relief Cargo Demand',
};

export const createTransportMissionAction: ActionTypeDescriptor<CreateTransportMissionParams> = {
  type: 'action',
  apiName: 'createTransportMission',
  rid: 'ri.ontology.main.action-type.create-transport-mission',
  displayName: 'Create Transport Mission & Flight Plan',
};

export const assignAircraftToMissionAction: ActionTypeDescriptor<AssignAircraftParams> = {
  type: 'action',
  apiName: 'assignAircraftToMission',
  rid: 'ri.ontology.main.action-type.assign-aircraft',
  displayName: 'Assign MV250 to Mission',
};

export const rerouteFlightPlanAction: ActionTypeDescriptor<RerouteFlightPlanParams> = {
  type: 'action',
  apiName: 'rerouteFlightPlan',
  rid: 'ri.ontology.main.action-type.reroute-flight-plan',
  displayName: 'Re-route Flight Plan',
};

export const divertAircraftAction: ActionTypeDescriptor<DivertAircraftParams> = {
  type: 'action',
  apiName: 'divertAircraft',
  rid: 'ri.ontology.main.action-type.divert-aircraft',
  displayName: 'Divert Airborne MV250',
};

export const sendC2MessageAction: ActionTypeDescriptor<SendC2MessageParams> = {
  type: 'action',
  apiName: 'sendC2Message',
  rid: 'ri.ontology.main.action-type.send-c2-message',
  displayName: 'Transmit C2 Message',
};

export const acknowledgeC2MessageAction: ActionTypeDescriptor<AcknowledgeC2MessageParams> = {
  type: 'action',
  apiName: 'acknowledgeC2Message',
  rid: 'ri.ontology.main.action-type.ack-c2-message',
  displayName: 'Acknowledge C2 Message',
};

export const autoDispatchFleetAction: ActionTypeDescriptor<AutoDispatchFleetParams> = {
  type: 'action',
  apiName: 'autoDispatchFleet',
  rid: 'ri.ontology.main.action-type.auto-dispatch-fleet',
  displayName: 'AIP Auto-Dispatch Ready Fleet',
};
