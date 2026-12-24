/**
 * Palantir Foundry TypeScript Functions on Objects (FoO)
 * ======================================================
 * Deployable into a Palantir Foundry Code Repository (Functions TypeScript v2)
 * backing the Action Types defined in `foundry/ontology/ontology.json`.
 *
 * The identical business logic runs locally inside `server/ontologyStore.ts`
 * so the demonstration app behaves identically in Emulator Mode and Live Foundry Mode.
 */

export interface FoundryFunctionResult {
  success: boolean;
  summary: string;
  createdIds?: string[];
}

export const MV250_LIMITS = {
  MAX_PAYLOAD_LBS: 2000,
  MAX_JMIC: 3,
  TACTICAL_RANGE_NM: 250,
  INTRA_THEATER_RANGE_NM: 750,
  FERRY_RANGE_NM: 1300,
  CRUISE_KTS: 175,
};

/**
 * Computes maximum permissible MV250 range (nm) for a given payload (lbs).
 * Mirrors `@Function()` validateMissionEnvelope in Foundry.
 */
export function computeMv250MaxRangeNm(payloadLbs: number): number {
  const clamped = Math.max(0, Math.min(MV250_LIMITS.MAX_PAYLOAD_LBS, payloadLbs));
  if (clamped <= 1000) {
    return 1300 - (clamped / 1000) * 550;
  }
  return 750 - ((clamped - 1000) / 1000) * 500;
}

/**
 * @OntologyEditFunction() — createTransportMission
 * Validates MV250 payload/range envelope and delivery method compatibility with destination runway/LZ,
 * then edits the Ontology to create TransportMission + FlightPlan + TASKING_ORDER C2Message.
 */
export function validateTransportMissionInput(params: {
  distanceNm: number;
  cargoWeightLbs: number;
  jmicCount: number;
  destinationRunwayStatus: string;
  deliveryMethod: string;
}): FoundryFunctionResult {
  if (params.cargoWeightLbs <= 0 || params.cargoWeightLbs > MV250_LIMITS.MAX_PAYLOAD_LBS) {
    return {
      success: false,
      summary: `Payload ${params.cargoWeightLbs} lbs exceeds BETA MV250 max capacity (${MV250_LIMITS.MAX_PAYLOAD_LBS} lbs).`,
    };
  }
  if (params.jmicCount < 0 || params.jmicCount > MV250_LIMITS.MAX_JMIC) {
    return {
      success: false,
      summary: `JMIC count ${params.jmicCount} exceeds MV250 cabin limit (3 JMIC / 250 cu ft).`,
    };
  }
  const maxNm = computeMv250MaxRangeNm(params.cargoWeightLbs);
  if (params.distanceNm > maxNm) {
    return {
      success: false,
      summary: `Route distance ${params.distanceNm.toFixed(1)} nm exceeds MV250 range (${Math.round(maxNm)} nm) at ${params.cargoWeightLbs} lbs payload. Reduce payload or stage via Clark/Bicol.`,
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
    summary: `Validated within MV250 envelope (${params.distanceNm.toFixed(1)} / ${Math.round(maxNm)} nm).`,
  };
}
