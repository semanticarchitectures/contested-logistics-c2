/**
 * Palantir Foundry TypeScript Functions on Objects (FoO)
 * ======================================================
 * Deployable into a Palantir Foundry Code Repository (Functions TypeScript v2)
 * backing the Action Types defined in `foundry/ontology/ontology.json`.
 *
 * The identical business logic runs locally inside `server/ontologyStore.ts`
 * so the demonstration app behaves identically in Emulator Mode and Live Foundry Mode.
 */

import { FLEET } from './fleetClasses';

export interface FoundryFunctionResult {
  success: boolean;
  summary: string;
  createdIds?: string[];
}

const NCU_M = FLEET.classes['NCU-M'];

export const NCU_M_LIMITS = {
  MAX_PAYLOAD_LBS: NCU_M.maxPayloadLbs.value,
  MAX_JMIC: NCU_M.maxJmic.value,
};

/**
 * Computes maximum permissible NCU-M range (nm) for a given payload (lbs), from the class range curve.
 * Mirrors `@Function()` validateMissionEnvelope in Foundry.
 */
export function computeMaxRangeNm(payloadLbs: number): number {
  const payload = Math.max(0, Math.min(NCU_M_LIMITS.MAX_PAYLOAD_LBS, payloadLbs));
  const curve = NCU_M.rangeCurve;
  const i = Math.max(1, curve.findIndex((point) => payload <= point.payloadLbs));
  const [a, b] = [curve[i - 1], curve[i]];
  const share = (payload - a.payloadLbs) / (b.payloadLbs - a.payloadLbs);
  return a.rangeNm + share * (b.rangeNm - a.rangeNm);
}

/**
 * @OntologyEditFunction() — createTransportMission
 * Validates NCU-M payload/range envelope and delivery method compatibility with destination runway/LZ,
 * then edits the Ontology to create TransportMission + FlightPlan + TASKING_ORDER C2Message.
 */
export function validateTransportMissionInput(params: {
  distanceNm: number;
  cargoWeightLbs: number;
  jmicCount: number;
  destinationRunwayStatus: string;
  deliveryMethod: string;
}): FoundryFunctionResult {
  if (params.cargoWeightLbs <= 0 || params.cargoWeightLbs > NCU_M_LIMITS.MAX_PAYLOAD_LBS) {
    return {
      success: false,
      summary: `Payload ${params.cargoWeightLbs} lbs exceeds NCU-M max capacity (${NCU_M_LIMITS.MAX_PAYLOAD_LBS} lbs).`,
    };
  }
  if (params.jmicCount < 0 || params.jmicCount > NCU_M_LIMITS.MAX_JMIC) {
    return {
      success: false,
      summary: `JMIC count ${params.jmicCount} exceeds NCU-M cabin limit (${NCU_M_LIMITS.MAX_JMIC} JMIC).`,
    };
  }
  const maxNm = computeMaxRangeNm(params.cargoWeightLbs);
  if (params.distanceNm > maxNm) {
    return {
      success: false,
      summary: `Route distance ${params.distanceNm.toFixed(1)} nm exceeds NCU-M range (${Math.round(maxNm)} nm) at ${params.cargoWeightLbs} lbs payload. Reduce payload or stage via Clark/Bicol.`,
    };
  }
  if (
    params.deliveryMethod === 'CTOL_RUNWAY_UNLOAD' &&
    params.destinationRunwayStatus !== 'OPEN'
  ) {
    return {
      success: false,
      summary: `Destination runway status is ${params.destinationRunwayStatus}; CTOL landing prohibited. Select VTOL_LAND_UNLOAD, SLING_LOAD_RELEASE, or LOW_ALTITUDE_AIRDROP.`,
    };
  }
  return {
    success: true,
    summary: `Validated within NCU-M envelope (${params.distanceNm.toFixed(1)} / ${Math.round(maxNm)} nm).`,
  };
}
