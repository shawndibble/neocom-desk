import { JUMP_BUCKETS } from '@/engine/starMap/countScale';
import { countLayer } from './layerParts';

export default countLayer<number>({
  id: 'jumps',
  order: 30,
  labelKey: 'travel.starMap.layer.jumps',
  buckets: JUMP_BUCKETS,
  pick: (activity) => activity.jumps,
  count: (v) => v,
});
