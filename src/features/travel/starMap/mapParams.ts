import { enumParam, optionalIdParam } from '@/lib/urlState';
import { DEFAULT_LAYER_ID, LAYER_IDS } from './layers/registry';
import { MAP_VIEWS } from './starMapContext';

export const MAP_PARAMS = {
  colorBy: enumParam(LAYER_IDS, DEFAULT_LAYER_ID),
  system: optionalIdParam(),
  region: optionalIdParam(),
  view: enumParam(MAP_VIEWS, '2d'),
  follow: optionalIdParam(),
};
