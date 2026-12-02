import { NPC_KILL_BUCKETS } from '@/engine/starMap/countScale';
import type { SystemKills } from '@/engine/route/routeSafety';
import { countLayer } from './layerParts';

export default countLayer<SystemKills>({
  id: 'npcKills',
  order: 20,
  labelKey: 'travel.starMap.layer.npcKills',
  buckets: NPC_KILL_BUCKETS,
  pick: (activity) => activity.kills,
  count: (v) => v.npcKills,
});
