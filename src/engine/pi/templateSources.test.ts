import { describe, expect, it } from 'vitest';
import type { PlanetPin } from '@/esi/endpoints';
import { piFixture } from '@/sde/__fixtures__/pi';
import { templateSources, type TemplateCandidate } from './templateSources';

const RAW = 2268;
const OTHER_RAW = 2305;
const P1 = 3645;
const P2 = 9832;

type Schematic = ReturnType<typeof piFixture>['schematics'][string];
const pi = piFixture({
  schematics: {
    [String(P1)]: { schematicId: 1 } as Schematic,
    [String(P2)]: { schematicId: 2 } as Schematic,
  },
});
const recipe = { extracts: [RAW], makes: [{ typeId: P1, facility: 'basic' as const }] };

const pin = (over: Partial<PlanetPin>): PlanetPin => ({
  pin_id: 1,
  type_id: 1,
  latitude: 1,
  longitude: 1,
  ...over,
});
const extractor = (typeId: number) =>
  pin({ extractor_details: { product_type_id: typeId, heads: [] } });
const factory = (schematicId: number) => pin({ schematic_id: schematicId });

function colony(
  name: string,
  level: number,
  pins: PlanetPin[]
): TemplateCandidate & { name: string } {
  return { name, level, detail: { pins, links: [], routes: [] } };
}

const names = (candidates: (TemplateCandidate & { name: string })[], ccSkill = 5) =>
  templateSources(candidates, recipe, ccSkill, pi).map((match) => match.name);

describe('templateSources', () => {
  it('keeps colonies that extract and make exactly what the recipe does', () => {
    expect(
      names([
        colony('same', 4, [extractor(RAW), factory(1), factory(1), pin({})]),
        colony('other raw', 4, [extractor(OTHER_RAW), factory(1)]),
        colony('imports', 4, [factory(1)]),
        colony('extracts only', 4, [extractor(RAW)]),
        colony('goes further', 4, [extractor(RAW), factory(1), factory(2)]),
        colony('unknown schematic', 4, [extractor(RAW), factory(1), factory(99)]),
      ])
    ).toEqual(['same']);
  });

  it('leaves out a Command Center above the skill and lists the highest level first', () => {
    const pins = [extractor(RAW), factory(1)];
    expect(
      names([colony('low', 2, pins), colony('over', 5, pins), colony('high', 4, pins)], 4)
    ).toEqual(['high', 'low']);
  });
});
