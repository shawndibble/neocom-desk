import { HOUR_MS, MINUTE_MS } from '../../../../../src/lib/age';
import { ARDEN, STATIONS } from '../../world/cast';

import { T } from '../../world/catalog';

export const HOME_LIST = {
  id: 'b18-home-market',
  name: 'Home market',
  locationId: STATIONS.nourvukaiken,
  items: [
    { typeId: T.drake, target: 24 },
    { typeId: T.hobgoblinII, target: 400 },
    { typeId: T.largeShieldExtenderII, target: 12 },
    { typeId: T.rifter, target: 30 },
    { typeId: T.capBooster400, target: 25_000 },
    { typeId: T.hurricane, target: 4 },
    { typeId: T.damageControlII, target: 30 },
    { typeId: T.heavyMissileLauncherII, target: 40 },
    { typeId: T.warpDisruptorII, target: 20 },
    { typeId: T.scourgeFury, target: 100_000 },
    { typeId: T.mexallon, target: 1_000_000 },
    { typeId: T.cScordite, target: 450_000 },
  ],
};

export const STOCK_SETTINGS = [{ key: 'sync.stockLists', value: [HOME_LIST] }];

export function stockAlertRows(now: number) {
  return [
    {
      id: 'b18-alert-hobgoblin',
      characterId: ARDEN.id,
      eventId: 'stockBelowTarget',
      title: 'Hobgoblin II is running low',
      body: 'Home market: 120 of 400 listed. 80 are in your hangar there.',
      firedAt: now - 26 * MINUTE_MS,
      typeId: T.hobgoblinII,
      notifiedHereAt: now - 26 * MINUTE_MS,
    },
    {
      id: 'b18-alert-drake',
      characterId: ARDEN.id,
      eventId: 'stockBelowTarget',
      title: 'Damage Control II sold out',
      body: 'Home market: 0 of 30 listed. 14 are in your hangar there.',
      firedAt: now - 3 * HOUR_MS,
      typeId: T.damageControlII,
      notifiedHereAt: now - 3 * HOUR_MS,
    },
  ];
}
