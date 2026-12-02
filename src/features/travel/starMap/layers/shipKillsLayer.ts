import { SHIP_KILL_BUCKETS } from '@/engine/starMap/countScale';
import type { SystemKills } from '@/engine/route/routeSafety';
import { countLayer } from './layerParts';

export default countLayer<SystemKills>({
  id: 'shipKills',
  order: 10,
  labelKey: 'travel.starMap.layer.shipKills',
  buckets: SHIP_KILL_BUCKETS,
  pick: (activity) => activity.kills,
  count: (v) => v.shipKills + v.podKills,
  pods: (v) => v.podKills,
});
