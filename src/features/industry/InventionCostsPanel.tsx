import { useTranslation } from 'react-i18next';
import { IskAmount, IskFigureGroup, Panel, ValueList, ValueRow } from '@/components/ui';
import { formatPercent } from './format';
import type { InventionPlanModel } from './inventionPlanModel';

export function InventionCostsPanel({ model }: { model: InventionPlanModel }) {
  const { t } = useTranslation();
  const { costs, chanceRange, copiesWanted, attempts } = model;
  const isk = (value: number | null) => (value === null ? '—' : <IskAmount value={value} />);
  const pct = (value: number) => formatPercent(value * 100);
  const total = costs.total;
  return (
    <Panel title={t('industry.inventionPage.costsTitle')}>
      <IskFigureGroup>
        <ValueList>
          <ValueRow label={t('industry.inventionPage.perAttempt')} value={isk(costs.perAttempt)} />
          <ValueRow
            label={t('industry.inventionPage.allAttempts', { count: attempts })}
            value={isk(total)}
          />
          <ValueRow label={t('industry.inventionPage.toSpend')} value={isk(costs.toSpend)} />
          <ValueRow
            label={t('industry.inventionPage.chancePerAttempt')}
            value={
              chanceRange === null
                ? '—'
                : chanceRange[0] === chanceRange[1]
                  ? pct(chanceRange[0])
                  : `${pct(chanceRange[0])} – ${pct(chanceRange[1])}`
            }
          />
          <ValueRow
            label={t('industry.inventionPage.expectedPerCopy')}
            value={isk(costs.expectedPerCopy)}
          />
          {total !== null &&
            copiesWanted > 0 &&
            [copiesWanted, copiesWanted + 1].map((count) => (
              <ValueRow
                key={count}
                label={t(
                  count === copiesWanted
                    ? 'industry.inventionPage.perCopyIfOnly'
                    : 'industry.inventionPage.perCopyIf',
                  { count }
                )}
                value={isk(total / count)}
              />
            ))}
        </ValueList>
      </IskFigureGroup>
    </Panel>
  );
}
