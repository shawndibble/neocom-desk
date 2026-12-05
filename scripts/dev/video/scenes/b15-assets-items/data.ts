import { ARDEN, MIRA, STATIONS } from '../../world/cast';
import { T } from '../../world/catalog';
import type { AssetRow } from '../../world/assets';

const ARDEN_BASE = 2_000_000_000 + (ARDEN.id % 100) * 10_000_000;
const MIRA_BASE = 2_000_000_000 + (MIRA.id % 100) * 10_000_000;

export const ARDEN_DRAKE_1 = ARDEN_BASE + 2;
export const ARDEN_DRAKE_2 = ARDEN_BASE + 3;
export const MIRA_DRAKE = MIRA_BASE + 5_000_001;
export const MIRA_DRAKE_NAME = 'Salt Lantern';

type Child = Pick<AssetRow, 'type_id' | 'quantity'> & { flag: string };

const DRAKE_FIT: Child[] = [
  ...[0, 1, 2, 3, 4].flatMap((slot) => [
    { type_id: T.heavyMissileLauncherII, quantity: 1, flag: `HiSlot${slot}` },
    { type_id: T.scourgeFury, quantity: 1, flag: `HiSlot${slot}` },
  ]),
  { type_id: T.largeShieldExtenderII, quantity: 1, flag: 'MedSlot0' },
  { type_id: T.largeShieldExtenderII, quantity: 1, flag: 'MedSlot1' },
  { type_id: T.warpDisruptorII, quantity: 1, flag: 'MedSlot2' },
  { type_id: T.stasisWebifierII, quantity: 1, flag: 'MedSlot3' },
  { type_id: T.ballisticControlII, quantity: 1, flag: 'LoSlot0' },
  { type_id: T.ballisticControlII, quantity: 1, flag: 'LoSlot1' },
  { type_id: T.damageControlII, quantity: 1, flag: 'LoSlot2' },
  { type_id: T.hobgoblinII, quantity: 5, flag: 'DroneBay' },
  { type_id: T.scourgeFury, quantity: 1_200, flag: 'Cargo' },
  { type_id: T.nanitePaste, quantity: 60, flag: 'Cargo' },
  { type_id: T.capBooster400, quantity: 12, flag: 'Cargo' },
];

function children(parentId: number, offset: number, items: Child[]): AssetRow[] {
  return items.map((item, index) => ({
    item_id: offset + index,
    type_id: item.type_id,
    quantity: item.quantity,
    location_id: parentId,
    location_type: 'item',
    location_flag: item.flag,
    is_singleton: item.quantity === 1,
  })) as unknown as AssetRow[];
}

export function extraAssets(characterId: number): AssetRow[] {
  if (characterId === ARDEN.id)
    return [
      ...children(ARDEN_DRAKE_1, ARDEN_BASE + 20_000_000, DRAKE_FIT),
      ...children(ARDEN_DRAKE_2, ARDEN_BASE + 21_000_000, DRAKE_FIT),
    ];
  if (characterId === MIRA.id)
    return [
      {
        item_id: MIRA_DRAKE,
        type_id: T.drake,
        quantity: 1,
        location_id: STATIONS.tunttaras,
        location_type: 'station',
        location_flag: 'Hangar',
        is_singleton: true,
      },
      {
        item_id: MIRA_BASE + 5_000_002,
        type_id: T.hobgoblinII,
        quantity: 60,
        location_id: STATIONS.tunttaras,
        location_type: 'station',
        location_flag: 'Hangar',
        is_singleton: false,
      },
    ];
  return [];
}
