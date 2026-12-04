import { useTranslation } from 'react-i18next';
import { Well } from '@/components/ui/Well';
import type { IndustryActivity } from '@/engine/industry/types';
import { formatCostIndex } from '@/features/industry/format';
import { useCheaperNearbySystems } from '@/features/industry/useCheaperNearbySystems';
import { costIndexActivity } from '../layers/costIndex';
import type { PanelSectionProps } from './types';

export const order = 25;

function CheaperNearby({
  systemId,
  activity,
  index,
}: {
  systemId: number;
  activity: IndustryActivity;
  index: number;
}) {
  const { t } = useTranslation();
  const [best] = useCheaperNearbySystems(systemId, activity, index);
  if (!best) return null;
  return (
    <Well as="p" className="text-sm">
      {t('travel.starMap.panel.cheaperNearby', {
        system: best.name,
        jumps: t('travel.starMap.nearest.jumps', { count: best.jumps }),
        index: formatCostIndex(best.index),
      })}
    </Well>
  );
}

export default function CostIndexSection({ system, layer, data }: PanelSectionProps) {
  const activity = costIndexActivity(layer.id);
  const index = data.status === 'ready' ? data.values.get(system.id) : undefined;
  if (!activity || typeof index !== 'number') return null;
  return <CheaperNearby systemId={system.id} activity={activity} index={index} />;
}
