import { describe, expect, it } from 'vitest';
import type { CharacterPlanetDetail, PlanetPin } from '@/esi/endpoints';
import { piFixture } from '@/sde/__fixtures__/pi';
import sample from './__fixtures__/minerBiofuelsTemplate.json';
import { colonyTemplate, colonyTemplateJson, type ColonyTemplateMeta } from './colonyTemplate';

const BIOFUELS = 2396;
const BIOFUELS_SCHEMATIC = 134;
const COMMAND_CENTER = 2254;
const CC_PIN_ID = 999;

const pi = piFixture({
  schematics: {
    [String(BIOFUELS)]: {
      schematicId: BIOFUELS_SCHEMATIC,
    } as ReturnType<typeof piFixture>['schematics'][string],
  },
});

const meta: ColonyTemplateMeta = {
  comment: sample.Cmt,
  commandCenterLevel: sample.CmdCtrLv,
  radiusKm: sample.Diam / 2,
  planetTypeId: sample.Pln,
};

const pinId = (index: number) => 1000 + index;

function samplePin(pin: (typeof sample.P)[number], i: number): PlanetPin {
  const base = { pin_id: pinId(i + 1), type_id: pin.T, latitude: pin.La, longitude: pin.Lo };
  if (pin.H > 0) {
    return {
      ...base,
      extractor_details: {
        product_type_id: pin.S as number,
        heads: Array.from({ length: pin.H }, (_, head_id) => ({
          head_id,
          latitude: 0,
          longitude: 0,
        })),
      },
    };
  }
  return pin.S === null ? base : { ...base, schematic_id: BIOFUELS_SCHEMATIC };
}

function sampleColony(): CharacterPlanetDetail {
  return {
    pins: [
      { pin_id: CC_PIN_ID, type_id: COMMAND_CENTER, latitude: 1.5, longitude: 2.6 },
      ...sample.P.map(samplePin),
    ],
    links: [
      { source_pin_id: CC_PIN_ID, destination_pin_id: pinId(8), link_level: 0 },
      ...sample.L.map((link) => ({
        source_pin_id: pinId(link.S),
        destination_pin_id: pinId(link.D),
        link_level: link.Lv,
      })),
    ],
    routes: [
      {
        route_id: 0,
        source_pin_id: pinId(8),
        destination_pin_id: CC_PIN_ID,
        content_type_id: BIOFUELS,
        quantity: 1,
      },
      ...sample.R.map((route, i) => ({
        route_id: i + 1,
        source_pin_id: pinId(route.P[0]),
        destination_pin_id: pinId(route.P[route.P.length - 1]),
        content_type_id: route.T,
        quantity: route.Q,
        waypoints: route.P.slice(1, -1).map(pinId),
      })),
    ],
  };
}

describe('colonyTemplate', () => {
  it('reproduces a real exported template, leaving out the Command Center', () => {
    expect(colonyTemplate(sampleColony(), pi, meta)).toEqual(sample);
  });

  it('keeps the key order of an exported template', () => {
    const template = colonyTemplate(sampleColony(), pi, meta)!;
    expect(Object.keys(template)).toEqual(Object.keys(sample));
    expect(Object.keys(template.P[0])).toEqual(Object.keys(sample.P[0]));
  });

  it('gives no template for a colony with nothing but a Command Center', () => {
    const colony = sampleColony();
    expect(
      colonyTemplate({ pins: colony.pins.slice(0, 1), links: [], routes: [] }, pi, meta)
    ).toBeNull();
    expect(colonyTemplate({ pins: [], links: [], routes: [] }, pi, meta)).toBeNull();
  });

  it('gives no template when a route or link points at a pin that is not in the layout', () => {
    const colony = sampleColony();
    const route = { ...colony.routes[1], waypoints: [5555] };
    expect(colonyTemplate({ ...colony, routes: [route] }, pi, meta)).toBeNull();
    const link = { source_pin_id: pinId(1), destination_pin_id: 5555, link_level: 0 };
    expect(colonyTemplate({ ...colony, links: [link] }, pi, meta)).toBeNull();
  });

  it('gives no template when the planet radius or a schematic is unknown', () => {
    expect(colonyTemplate(sampleColony(), pi, { ...meta, radiusKm: null })).toBeNull();
    expect(colonyTemplate(sampleColony(), piFixture({ schematics: {} }), meta)).toBeNull();
  });

  it('writes a whole-number diameter with a decimal point, as the client requires', () => {
    const template = colonyTemplate(sampleColony(), pi, meta)!;
    const json = colonyTemplateJson(template);
    expect(json).toContain('"Diam":8160.0,');
    expect(JSON.parse(json)).toEqual(template);
  });

  it('leaves a fractional diameter as it is, and the comment untouched', () => {
    const template = colonyTemplate(sampleColony(), pi, {
      ...meta,
      comment: '"Diam":1',
      radiusKm: 4000.25,
    })!;
    const json = colonyTemplateJson(template);
    expect(json).toContain('"Diam":8000.5,');
    expect(JSON.parse(json)).toEqual(template);
  });

  it('writes a whole-number pin position with a decimal point too', () => {
    const template = colonyTemplate(sampleColony(), pi, meta)!;
    template.P[0] = { ...template.P[0], La: 2, Lo: 3 };
    const json = colonyTemplateJson(template);
    expect(json).toContain('"La":2.0,"Lo":3.0,');
    expect(JSON.parse(json)).toEqual(template);
  });
});
