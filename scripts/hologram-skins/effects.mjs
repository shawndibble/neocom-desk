import { groupsOf, indicesOf } from './boosters.mjs';
import { parseEffectFile } from '../lib/hologramEffectFile.mjs';
import { effectDraws, restActions, restEffect } from '../lib/hologramEffects.mjs';

const PLAYS = 'Tr2ActionPlayCurveSet';
const black = (path) => path.replace(/\.red$/i, '.black');

export function createEffectReader(open, readGr2) {
  const known = new Map();
  const playedBy = async (path) => {
    const bytes = await open(black(path));
    if (!bytes.includes(PLAYS)) return [];
    return restActions(parseEffectFile(bytes))
      .map(({ action }) => action)
      .filter((action) => action.class === PLAYS);
  };
  return {
    async draws(controllers, item) {
      for (const path of controllers) if (!known.has(path)) known.set(path, playedBy(path));
      const played = (await Promise.all(controllers.map((path) => known.get(path)))).flat();
      const root = parseEffectFile(await open(black(item.redFilePath)));
      const { flickers } = restEffect(root, played);
      return { ...effectDraws(root, item), flickers };
    },
    async mesh(path) {
      const [mesh] = readGr2(await open(path)).get('Meshes');
      return {
        vertices: mesh
          .get('PrimaryVertexData')
          .get('Vertices')
          .map((vertex) => ({
            position: vertex.get('Position'),
            normal: vertex.get('Normal').slice(0, 3),
            uv: vertex.get('TextureCoordinates0'),
          })),
        indices: indicesOf(mesh),
        groups: groupsOf(mesh).map(({ first, length }) => [first, length]),
      };
    },
  };
}

export async function pickEffects({ reader, picks, types, factionGroups }) {
  const picked = {};
  const problems = [];
  const reasons = new Map();
  const note = (reason, hull) => reasons.set(reason, [...(reasons.get(reason) ?? []), hull]);
  for (const [hull, { sets, controllers, centre, size }] of Object.entries(picks)) {
    const groups = new Set(
      types.filter(([name]) => name === hull).flatMap(([, faction]) => factionGroups[faction] ?? [])
    );
    for (const set of sets) {
      if (!groups.has(set.visibilityGroup)) continue;
      if (set.unreadable) {
        note('a child set could not be read', hull);
        continue;
      }
      for (const item of set.items) {
        try {
          const draws = await reader.draws(controllers, item);
          for (const reason of draws.skipped) note(reason, hull);
          if (draws.lights > 0) note('the lights an effect casts on the hull', hull);
          if (draws.flickers > 0)
            problems.push(
              `${hull}: ${draws.flickers} flickering effect curves are held at their middle value`
            );
          if (draws.layers.length + draws.flares.length === 0) continue;
          picked[hull] ??= { centre, size, sets: [] };
          picked[hull].sets.push({ group: set.visibilityGroup, draws });
        } catch (error) {
          note(error.message, hull);
        }
      }
    }
  }
  for (const [reason, hulls] of reasons) {
    const names = [...new Set(hulls)];
    problems.push(
      `effects not drawn on ${names.length} hulls (${names.slice(0, 3).join(', ')}): ${reason}`
    );
  }
  return { picked, problems };
}
