import { describe, expect, it } from 'vitest';
import {
  parseFactionColors,
  surfaceOf,
  partSets,
  skinSetName,
  textureSetOf,
} from './hologramSkins.mjs';

function table(strings, encoding) {
  const body = Buffer.from(strings.join('\0') + '\0', encoding);
  const out = Buffer.alloc(6 + body.length);
  out.writeUInt32LE(2 + body.length, 0);
  body.copy(out, 6);
  return out;
}

function colorSetFile(colors) {
  const names = ['EveSOFDataFactionColorSet', ...colors.map(([name]) => name)];
  const members = Buffer.alloc(colors.length * 18);
  colors.forEach(([, rgb], i) => {
    members.writeUInt16LE(i + 1, i * 18);
    rgb.forEach((value, c) => members.writeFloatLE(value, i * 18 + 2 + c * 4));
  });
  const object = Buffer.alloc(10 + members.length);
  object.writeUInt32LE(1, 0);
  object.writeUInt32LE(2 + members.length, 4);
  object.writeUInt16LE(0, 8);
  members.copy(object, 10);
  return Buffer.concat([Buffer.alloc(8), table(names, 'latin1'), table([], 'utf16le'), object]);
}

describe('parseFactionColors', () => {
  it('reads the primary, secondary and tertiary colours of a colour set', () => {
    const file = colorSetFile([
      ['Primary', [0.696, 0.345, 0.172, 1]],
      ['Secondary', [0.568, 0.181, 0.044, 1]],
      ['Tertiary', [0.243, 0.243, 0.204, 1]],
      ['White', [1, 1, 1, 1]],
    ]);
    expect(parseFactionColors(file)).toEqual({
      primary: [0.696, 0.345, 0.172],
      secondary: [0.568, 0.181, 0.044],
      tertiary: [0.243, 0.243, 0.204],
    });
  });

  it('is null for a file without the three colours', () => {
    expect(parseFactionColors(colorSetFile([['Primary', [1, 0, 0, 1]]]))).toBeNull();
  });
});

describe('textureSetOf', () => {
  it('names a set after its albedo and keeps the other maps', () => {
    const set = textureSetOf([
      { name: 'AlbedoMap', resFilePath: 'res:/dx9/model/ship/minmatar/frigate/mf4/mf4_t1_a.dds' },
      { name: 'MaterialMap', resFilePath: 'res:/m.dds' },
      { name: 'DirtMap', resFilePath: 'res:/d.dds' },
    ]);
    expect(set).toMatchObject({ material: 'res:/m.dds', roughness: null, glow: null });
    expect(set?.name).toMatch(/^mf4_t1-[0-9a-f]{6}$/);
    expect(textureSetOf([{ name: 'NormalMap', resFilePath: 'x' }])).toBeNull();
  });

  it('tells two albedos with the same file name apart', () => {
    expect(skinSetName('res:/a/x_a.dds')).not.toBe(skinSetName('res:/b/x_a.dds'));
  });
});

describe('partSets', () => {
  const area = (normalMap, albedo) => ({
    normalMap,
    textures: [{ name: 'AlbedoMap', resFilePath: albedo }],
  });

  it('gives each part the set of the area with its normal map', () => {
    const { sets, ambiguous } = partSets(
      ['n1', 'n2'],
      [area('n2', 'res:/b_a.dds'), area('n1', 'res:/a_a.dds')]
    );
    expect(sets.map((set) => set?.albedo)).toEqual(['res:/a_a.dds', 'res:/b_a.dds']);
    expect(ambiguous).toBe(false);
  });

  it('flags a normal map shared by areas with different albedos', () => {
    expect(
      partSets(['n1'], [area('n1', 'res:/a_a.dds'), area('n1', 'res:/b_a.dds')]).ambiguous
    ).toBe(true);
  });
});

describe('surfaceOf', () => {
  it('reads a dark brushed metal as dark, metallic and fairly rough', () => {
    const surface = surfaceOf('grey_gunmetal_brushed');
    expect(surface.metal).toBeGreaterThan(0.6);
    expect(surface.color.every((channel) => channel < 0.4)).toBe(true);
  });

  it('reads an enamel as saturated paint with no metal', () => {
    const red = surfaceOf('red_revolution_enamel');
    const yellow = surfaceOf('yellow_industrial_enamel');
    expect(red.metal).toBe(0);
    expect(red.color[0]).toBeGreaterThan(red.color[1] * 2);
    expect(yellow.color[0]).toBeGreaterThan(yellow.color[2] * 2);
  });

  it('makes polished surfaces glossier than matt ones', () => {
    expect(surfaceOf('black_obsidian_polished').rough).toBeLessThan(
      surfaceOf('white_bone_matt').rough
    );
  });

  it('falls back to a neutral grey for a name it does not know', () => {
    const surface = surfaceOf('sanshabase_blend_01');
    expect(surface.color).toHaveLength(3);
    expect(surface.metal).toBeGreaterThanOrEqual(0);
  });

  it('reads blued steel as a dark metal, not a saturated blue', () => {
    const surface = surfaceOf('blue_bluedsteel_metallic');
    expect(surface.metal).toBeGreaterThan(0.6);
    expect(Math.max(...surface.color)).toBeLessThan(0.3);
  });

  it('reads rust as a mid-dark orange brown', () => {
    const [red, green, blue] = surfaceOf('brown_rust_matt').color;
    expect(red).toBeGreaterThan(green);
    expect(green).toBeGreaterThan(blue);
  });
});
