import {
  MV250_SPECS,
  bearingDeg,
  haversineDistanceNm,
} from '../shared/mv250Specs';
import type { FoundryOntologyStore } from './ontologyStore';

/**
 * Real-time 50-Aircraft BETA Technologies MV250 Physics & Mission Lifecycle Simulator
 */
export class TheaterSimulationEngine {
  constructor(private readonly store: FoundryOntologyStore) {}

  /**
   * Advances simulation by `realDeltaSec * speedMultiplier` simulated seconds.
   */
  public step(realDeltaSec = 1): void {
    const sim = this.store.simulation;
    if (!sim.running) return;

    const dtSec = realDeltaSec * sim.speedMultiplier;
    sim.tickCount += 1;
    sim.simTimeIso = new Date(Date.parse(sim.simTimeIso) + dtSec * 1000).toISOString();

    const afById = new Map(this.store.airfields.map((a) => [a.airfieldId, a]));
    const missionById = new Map(this.store.missions.map((m) => [m.missionId, m]));
    const fpById = new Map(this.store.flightPlans.map((f) => [f.flightPlanId, f]));

    for (const ac of this.store.aircraft) {
      ac.lastTelemetryAt = sim.simTimeIso;

      // 1. Ground Loading phase
      if (ac.status === 'LOADING') {
        ac.simPhaseTimerSec = (ac.simPhaseTimerSec ?? 20) - dtSec;
        if (ac.simPhaseTimerSec <= 0) {
          const mission = ac.assignedMissionId ? missionById.get(ac.assignedMissionId) : undefined;
          const fp = ac.activeFlightPlanId ? fpById.get(ac.activeFlightPlanId) : undefined;
          if (mission && fp) {
            const pickup = afById.get(mission.pickupAirfieldId);
            if (pickup) {
              pickup.cargoStockLbs = Math.max(0, pickup.cargoStockLbs - mission.cargoWeightLbs);
            }
            ac.payloadLbs = mission.cargoWeightLbs;
            ac.cabinVolumeUsedCuFt = mission.cargoVolumeCuFt;
            ac.jmicLoaded = mission.jmicCount;
            ac.fuelLbs = MV250_SPECS.maxFuelLbs;
            ac.batterySocPct = 98;
            ac.status = 'IN_FLIGHT';
            ac.autonomyMode = 'MATRIX_AUTONOMOUS';
            ac.currentAirfieldId = null;
            ac.altitudeFt = fp.cruiseAltitudeFt;
            ac.groundSpeedKts = fp.cruiseSpeedKts;
            ac.activeLeg = 'TO_DELIVERY';
            ac.waypointIndex = Math.min(1, fp.waypoints.length - 1);
            mission.status = 'IN_TRANSIT';
            mission.progressPct = 5;
          } else {
            ac.status = 'READY';
          }
        }
        continue;
      }

      // 2. Ground Unloading / Delivery phase
      if (ac.status === 'UNLOADING') {
        if (ac.offboardPowerActive) {
          // MV250-33 exporting power stays on pad unless manually tasked
          ac.fuelLbs = Math.max(200, ac.fuelLbs - (dtSec / 3600) * 55);
          continue;
        }
        ac.simPhaseTimerSec = (ac.simPhaseTimerSec ?? 25) - dtSec;
        if (ac.simPhaseTimerSec <= 0) {
          const mission = ac.assignedMissionId ? missionById.get(ac.assignedMissionId) : undefined;
          const fp = ac.activeFlightPlanId ? fpById.get(ac.activeFlightPlanId) : undefined;

          if (mission) {
            const dest = afById.get(mission.deliveryAirfieldId);
            if (dest) {
              dest.cargoStockLbs += mission.cargoWeightLbs;
              dest.cargoDemandLbs = Math.max(0, dest.cargoDemandLbs - mission.cargoWeightLbs);
            }

            // Credit matching CargoDemand
            const matchingDemand = this.store.cargoDemands.find(
              (d) =>
                d.airfieldId === mission.deliveryAirfieldId &&
                d.cargoCategory === mission.cargoCategory &&
                d.status !== 'FULFILLED'
            );
            if (matchingDemand) {
              matchingDemand.deliveredLbs = Math.min(
                matchingDemand.requestedLbs,
                matchingDemand.deliveredLbs + mission.cargoWeightLbs
              );
              matchingDemand.status =
                matchingDemand.deliveredLbs >= matchingDemand.requestedLbs
                  ? 'FULFILLED'
                  : 'IN_PROGRESS';
            }

            mission.status = 'COMPLETED';
            mission.progressPct = 100;
            mission.completedAt = sim.simTimeIso;
            if (fp) fp.approvalStatus = 'COMPLETED';

            ac.sortiesCompleted += 1;
            ac.totalCargoDeliveredLbs += mission.cargoWeightLbs;
            sim.totalCargoDeliveredLbs += mission.cargoWeightLbs;
            sim.completedSorties += 1;

            this.store.pushC2Message({
              messageType: 'DELIVERY_CONFIRM',
              priority: mission.priority === 'FLASH' ? 'IMMEDIATE' : 'ROUTINE',
              sender: `${ac.callsign} (MATRIX)`,
              recipient: 'JTF-LUZON-C2 (CLARK)',
              channel: 'MATRIX_AUTONOMY',
              aircraftId: ac.aircraftId,
              missionId: mission.missionId,
              airfieldId: mission.deliveryAirfieldId,
              body: `DELIVERY COMPLETE: ${mission.missionCode} — ${mission.cargoWeightLbs} lbs ${mission.cargoCategory} delivered to ${mission.deliveryAirfieldId} via ${mission.deliveryMethod}.`,
            });
          }

          ac.payloadLbs = 0;
          ac.cabinVolumeUsedCuFt = 0;
          ac.jmicLoaded = 0;
          ac.assignedMissionId = null;
          ac.activeFlightPlanId = null;
          ac.activeLeg = null;
          ac.status = ac.fuelLbs < 650 ? 'REFUELING' : 'READY';
          ac.simPhaseTimerSec = ac.status === 'REFUELING' ? 40 : 0;
          this.store.recomputeAirfieldPads();
        }
        continue;
      }

      // 3. Refueling phase
      if (ac.status === 'REFUELING') {
        ac.fuelLbs = Math.min(MV250_SPECS.maxFuelLbs, ac.fuelLbs + dtSec * 12);
        ac.batterySocPct = Math.min(100, Number((ac.batterySocPct + dtSec * 0.4).toFixed(1)));
        if (ac.fuelLbs >= MV250_SPECS.maxFuelLbs - 5) {
          ac.fuelLbs = MV250_SPECS.maxFuelLbs;
          ac.status = 'READY';
          ac.simPhaseTimerSec = 0;
        }
        continue;
      }

      // 4. Airborne flight kinematics (IN_FLIGHT or EMERGENCY)
      if (ac.status === 'IN_FLIGHT' || ac.status === 'EMERGENCY') {
        const mission = ac.assignedMissionId ? missionById.get(ac.assignedMissionId) : undefined;
        const fp = ac.activeFlightPlanId ? fpById.get(ac.activeFlightPlanId) : undefined;

        let targetLat: number | null = null;
        let targetLon: number | null = null;

        if (ac.activeLeg === 'TO_PICKUP' && mission) {
          const pickup = afById.get(mission.pickupAirfieldId);
          if (pickup) {
            targetLat = pickup.latitude;
            targetLon = pickup.longitude;
          }
        } else if (fp && fp.waypoints.length > 0) {
          const idx = Math.min(ac.waypointIndex ?? fp.waypoints.length - 1, fp.waypoints.length - 1);
          targetLat = fp.waypoints[idx].lat;
          targetLon = fp.waypoints[idx].lon;
        }

        if (targetLat === null || targetLon === null) continue;

        const speedKts = ac.status === 'EMERGENCY' ? 125 : ac.groundSpeedKts || MV250_SPECS.cruiseSpeedKts;
        const stepNm = (speedKts / 3600) * dtSec;
        const distNm = haversineDistanceNm(ac.latitude, ac.longitude, targetLat, targetLon);
        ac.headingDeg = bearingDeg(ac.latitude, ac.longitude, targetLat, targetLon);

        // Fuel & turbogenerator burn
        const payloadFactor = 1 + (ac.payloadLbs / MV250_SPECS.maxPayloadLbs) * 0.34;
        const burn = (dtSec / 3600) * MV250_SPECS.baseFuelBurnLbsPerHr * payloadFactor;
        ac.fuelLbs = Math.max(95, Number((ac.fuelLbs - burn).toFixed(1)));
        ac.turbogeneratorHours = Number((ac.turbogeneratorHours + dtSec / 3600).toFixed(2));

        if (distNm <= Math.max(stepNm, 1.5)) {
          // Arrived at target waypoint or airfield
          ac.latitude = targetLat;
          ac.longitude = targetLon;

          if (ac.activeLeg === 'TO_PICKUP' && mission) {
            const pickup = afById.get(mission.pickupAirfieldId);
            ac.currentAirfieldId = mission.pickupAirfieldId;
            ac.altitudeFt = pickup?.elevationFt ?? 100;
            ac.groundSpeedKts = 0;
            ac.status = 'LOADING';
            ac.autonomyMode = 'GROUND_IDLE';
            ac.simPhaseTimerSec = 25;
            mission.status = 'LOADING';
            this.store.recomputeAirfieldPads();
          } else if (fp && (ac.waypointIndex ?? 0) < fp.waypoints.length - 1) {
            ac.waypointIndex = (ac.waypointIndex ?? 0) + 1;
            const nextWp = fp.waypoints[ac.waypointIndex];
            if (nextWp.altitudeFt > 0) ac.altitudeFt = nextWp.altitudeFt;
            if (nextWp.speedKts > 0) ac.groundSpeedKts = nextWp.speedKts;
          } else {
            // Reached final destination!
            const destId = fp?.destinationAirfieldId ?? mission?.deliveryAirfieldId ?? ac.homeAirfieldId;
            const dest = afById.get(destId);
            ac.currentAirfieldId = destId;
            ac.altitudeFt = dest?.elevationFt ?? 100;
            ac.groundSpeedKts = 0;
            ac.status = 'UNLOADING';
            ac.autonomyMode = 'GROUND_IDLE';
            ac.simPhaseTimerSec = 25;
            if (mission) {
              mission.status = 'DELIVERING';
              mission.progressPct = 95;
            }
            this.store.recomputeAirfieldPads();
          }
        } else {
          // Move along great-circle step
          const frac = stepNm / distNm;
          ac.latitude = Number((ac.latitude + (targetLat - ac.latitude) * frac).toFixed(5));
          ac.longitude = Number((ac.longitude + (targetLon - ac.longitude) * frac).toFixed(5));

          // Update mission progress percentage smoothly
          if (mission && fp && ac.activeLeg === 'TO_DELIVERY') {
            const dest = afById.get(mission.deliveryAirfieldId);
            if (dest && fp.totalDistanceNm > 0) {
              const rem = haversineDistanceNm(ac.latitude, ac.longitude, dest.latitude, dest.longitude);
              mission.progressPct = Math.max(
                5,
                Math.min(94, Math.round((1 - rem / fp.totalDistanceNm) * 100))
              );
            }
          }
        }
      }
    }

    // Periodic gentle weather drift for Typhoon Amihan remnant core moving WNW into South China Sea
    if (sim.tickCount % 12 === 0) {
      const core = this.store.weatherHazards.find((h) => h.hazardId === 'WX-AMIHAN-CORE');
      if (core && core.centerLon > 118.4) {
        core.centerLat = Number((core.centerLat + 0.008).toFixed(3));
        core.centerLon = Number((core.centerLon - 0.012).toFixed(3));
      }
    }
  }
}
