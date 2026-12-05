import { HOUR_MS, DAY_MS } from '../../../../../src/lib/age';
import { CORPORATION } from '../../world/cast';
import { T } from '../../world/catalog';

export const BUYBACK = {
  id: 310_001,
  issuerId: 91_000_000,
  price: 47_500_000,
  issuedAgoMs: 1 * HOUR_MS,
  lifetimeMs: 14 * DAY_MS,
  corporationId: CORPORATION.id,
  items: [
    { typeId: T.isogen, quantity: 120_000 },
    { typeId: T.nocxium, quantity: 22_000 },
    { typeId: T.zydrine, quantity: 12_000 },
    { typeId: T.megacyte, quantity: 5_500 },
  ],
} as const;
