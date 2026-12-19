import { useTranslation } from 'react-i18next';
import { Panel, ValueList, ValueRow } from '@/components/ui';
import { biggestLosses } from '@/engine/industry/groupSummary';
import { formatIskCompact } from '@/lib/isk';
import type { GroupPlanFigures } from './groupPlanFigures';

export function GroupBiggestLoss({ figures }: { figures: readonly GroupPlanFigures[] }) {
  const { t } = useTranslation();
  const built = figures.flatMap((figure) =>
    figure.bought || figure.buildCost === null ? [] : [{ ...figure, buildCost: figure.buildCost }]
  );
  if (built.every((figure) => figure.buyCost === null)) return null;
  const losses = biggestLosses(built);

  return (
    <Panel title={t('industry.groupBiggestLoss')}>
      {losses.length === 0 ? (
        <p className="text-xs text-text-dim">{t('industry.groupNoLoss')}</p>
      ) : (
        <ValueList className="text-xs">
          {losses.map(({ planId, name, runs, loss }) => (
            <ValueRow
              key={planId}
              label={t('industry.groupLossRow', { name, runs })}
              value={formatIskCompact(-loss)}
              tone="danger"
            />
          ))}
        </ValueList>
      )}
    </Panel>
  );
}
