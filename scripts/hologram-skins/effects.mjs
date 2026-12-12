import { groupsOf, indicesOf } from './boosters.mjs';
import { parseEffectFile, parseEffectParts } from '../lib/hologramEffectFile.mjs';
import { effectDraws, restActions, restEffect, SMART_LIGHT_SET } from '../lib/hologramEffects.mjs';
import { restLights } from '../lib/hologramPointLights.mjs';
import { restSmartLights } from '../lib/hologramSmartLights.mjs';

const PLAYS = 'Tr2ActionPlayCurveSet';
const NO_SMART_LIGHTS = { flares: [], beams: [], lamps: 0, skipped: [] };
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
  const playedAtRest = async (controllers) => {
    for (const path of controllers) if (!known.has(path)) known.set(path, playedBy(path));
    return (await Promise.all(controllers.map((path) => known.get(path)))).flat();
  };
  return {
    async lights(controllers, item, colors) {
      const played = await playedAtRest(controllers);
      const root = parseEffectParts(await open(black(item.redFilePath)));
      return restLights(root, item, played, colors);
    },
    async smartLights(item, locatorSets, colors) {
      const bytes = await open(black(item.redFilePath));
      if (!bytes.includes(SMART_LIGHT_SET)) return NO_SMART_LIGHTS;
      return restSmartLights(parseEffectParts(bytes), item, locatorSets, colors);
    },
    async draws(controllers, item) {
      const played = await playedAtRest(controllers);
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
