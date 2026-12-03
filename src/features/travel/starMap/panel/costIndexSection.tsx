import { useTranslation } from 'react-i18next';
import { formatCostIndex } from '@/features/industry/format';
import { useCheaperNearbySystems } from '@/features/industry/useCheaperNearbySystems';
import { costIndexActivity } from '../layers/costIndex';
import type { PanelSectionProps } from './types';

export const order = 25;

export default function CostIndexSection({ system, layer, data }: PanelSectionProps) {
  const { t } = useTranslation();
  const activity = costIndexActivity(layer.id);
  const value = activity && data.status === 'ready' ? data.values.get(system.id) : undefined;
  const index = typeof value === 'number' ? value : null;
  const [best] = useCheaperNearbySystems(
    index === null ? undefined : system.id,
    activity ?? 'manufacturing',
    index
  );
  if (!best) return null;
  return (
    <p className="text-sm">
      {t('travel.starMap.panel.cheaperNearby', {
        system: best.name,
        jumps: t('travel.starMap.nearest.jumps', { count: best.jumps }),
        index: formatCostIndex(best.index),
      })}
    </p>
  );
}
