import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { generatedCopies } from '../scripts/generate-fleet-classes';
import { computeMaxRangeNm } from '../foundry/functions/src/index';
import { evaluateRangeEnvelope, maxRangeForPayloadNm } from '../shared/routing';
import { FoundryOntologyStore } from '../server/ontologyStore';
import type { CargoUas, FlightPlan, TransportMission } from '../shared/types';

const read = (path: string) => readFileSync(path, 'utf8');
const dataset = <T>(name: string) => JSON.parse(read(`foundry/datasets/${name}.json`)) as T[];

describe('Foundry copies stay in step with the app (R2.1, R7.2)', () => {
  it.each(Object.entries(generatedCopies()))('%s matches fleetClasses.json', (path, expected) => {
    expect(read(path), 'run `npm run generate`').toBe(expected);
  });

  it('gives the same range in the Foundry function and the app', () => {
    for (let lb = 0; lb <= 2000; lb += 50) {
      expect(computeMaxRangeNm(lb)).toBeCloseTo(maxRangeForPayloadNm(lb), 6);
    }
  });

  it('gives the same range status in the seed script and the app', () => {
    const missions = new Map(dataset<TransportMission>('transport_missions').map((m) => [m.missionId, m]));
    const plans = dataset<FlightPlan>('flight_plans');
    expect(plans.length).toBeGreaterThan(0);
    for (const plan of plans) {
      const { cargoWeightLbs } = missions.get(plan.missionId)!;
      expect(plan.rangeEnvelopeStatus).toBe(evaluateRangeEnvelope(plan.totalDistanceNm, cargoWeightLbs).status);
    }
  });

  it('uses the same aircraft fields and IDs in the ontology, dataset and app', () => {
    const ontology = JSON.parse(read('foundry/ontology/ontology.json'));
    const type = ontology.objectTypes.find((t: { apiName: string }) => t.apiName === 'CargoUas');
    const rows = dataset<CargoUas>('cargo_uas');
    const fleet = new FoundryOntologyStore().aircraft;
    expect(Object.keys(rows[0]).sort()).toEqual(Object.keys(type.properties).sort());
    expect(rows.map((a) => a.aircraftId)).toEqual(fleet.map((a) => a.aircraftId));
    expect(rows.every((a) => type.properties.vehicleClass.enum.includes(a.vehicleClass))).toBe(true);
    expect(fleet.every((a) => a.vehicleClass === 'NCU-M')).toBe(true);
  });
});

describe('Naming (R1.1)', () => {
  it('has no real product or supplier names in tracked files', () => {
    // The spec explains the rename and this file holds the pattern.
    const files = execFileSync('git', ['ls-files'], { encoding: 'utf8' })
      .split('\n')
      .filter((f) => f && !f.startsWith('.kiro/specs/') && f !== 'tests/generated.test.ts');
    const names = /mv-?250|beta technologies|\bbeta mv|sikorsky|\bmatrix|ge aerospace|\bge 1\.3|turbogenerator/i;
    expect(files.length).toBeGreaterThan(0);
    expect(files.filter((f) => names.test(f) || names.test(read(f)))).toEqual([]);
  });
});
