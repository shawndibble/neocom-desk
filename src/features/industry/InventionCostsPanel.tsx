import { useTranslation } from 'react-i18next';
import { IskFigureGroup, Panel, ValueList, ValueRow } from '@/components/ui';
import { formatPercent } from './format';
import { IskOrDash } from './IskOrDash';
import type { InventionPlanModel } from './inventionPlanModel';

export function InventionCostsPanel({ model }: { model: InventionPlanModel }) {
  const { t } = useTranslation();
  const { costs, chanceRange, copiesWanted, attempts } = model;
  const pct = (value: number) => formatPercent(value * 100);
  const total = costs.total;
  return (
    <Panel title={t('industry.inventionPage.costsTitle')}>
      <IskFigureGroup>
        <ValueList>
          <ValueRow
            label={t('industry.inventionPage.perAttempt')}
            value={<IskOrDash value={costs.perAttempt} />}
          />
          <ValueRow
            label={t('industry.inventionPage.allAttempts', { count: attempts })}
            value={<IskOrDash value={total} />}
          />
          <ValueRow
            label={t('industry.inventionPage.toSpend')}
            value={<IskOrDash value={costs.toSpend} />}
          />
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
            value={<IskOrDash value={costs.expectedPerCopy} />}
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
                value={<IskOrDash value={total / count} />}
              />
            ))}
        </ValueList>
      </IskFigureGroup>
    </Panel>
  );
}
