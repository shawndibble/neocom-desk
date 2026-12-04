import { JUMP_RANGES } from '@/engine/route/jumpRange';
import { REQUEST_FILTERS } from '@/engine/communities/requests';
import { enumParam, nullableTextParam, textParam } from '@/lib/urlState';
import { COMMUNITY_TABS } from './communityTabs';

export const COMMUNITY_URL = {
  tab: enumParam(COMMUNITY_TABS, 'blueprints'),
  request: nullableTextParam(),
};

export const REQUESTS_URL = {
  show: enumParam(REQUEST_FILTERS, 'open'),
  q: textParam(),
  jumps: enumParam(JUMP_RANGES, 'any'),
  request: nullableTextParam(),
};

export const ALL_COMMUNITIES_PARAM = 'all';
