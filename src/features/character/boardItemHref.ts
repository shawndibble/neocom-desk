import type { CharacterBoardItem } from '@/engine/character/board';
import { highlightHref } from '@/lib/highlightParam';

export const PI_COLONIES_PATH = '/planetary-industry/colonies';

export function boardItemHref(item: CharacterBoardItem): string | null {
  switch (item.kind) {
    case 'contractExpiry':
      return highlightHref('/contracts/history', item.sourceId);
    case 'industryJob':
      return highlightHref('/industry', item.sourceId);
    case 'orderExpiry':
      return highlightHref('/market/orders', item.sourceId);
    case 'planetExtraction':
      return item.detailId ? highlightHref(PI_COLONIES_PATH, item.detailId) : PI_COLONIES_PATH;
    case 'skillTraining':
      return '/skills';
    case 'structureFuel':
      return '/corp/structures';
    case 'fleetOp':
      return `/fleets/${item.sourceId}`;
    default:
      return null;
  }
}
