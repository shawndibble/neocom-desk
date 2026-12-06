import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { IskAmount, IskFigureGroup, Panel } from '@/components/ui';
import { HintText } from '@/components/ui/HintText';
import { fixed1 } from '@/lib/fixedFormat';
import { formatDuration } from '@/lib/duration';
import { cx } from '@/lib/cx';
import { DEFAULT_INVENTION_CONFIDENCE } from '@/engine/industry/invention';
import { formatPercent } from './format';
import { splitAttemptsRecord, type InventionAskRow } from './inventionPlanEdits';
import type { InventionPlanModel } from './inventionPlanModel';
import { parseOrKeep } from './planInputParsers';
import { HeroStat, PlanHeroFooter } from './PlanVerdictHero';
import { SourcingInput } from './SourcingInput';

function CountInput({
  label,
  value,
  min,
  onCommit,
}: {
  label: string;
  value: number;
  min: number;
  onCommit: (value: number) => void;
}) {
  return (
    <label className="flex items-center gap-2 text-xs text-text-dim">
      {label}
      <SourcingInput
        value={value}
        label={label}
        inputMode="numeric"
        widthClassName="w-16"
        parse={(raw) => parseOrKeep(value, raw, (n) => Math.max(min, Math.round(n)))}
        onCommit={(next) => {
          if (next !== undefined && next !== value) onCommit(next);
        }}
      />
    </label>
  );
}

export function InventionCopiesInput({
  value,
  onCommit,
}: {
  value: number;
  onCommit: (value: number) => void;
}) {
  const { t } = useTranslation();
  return (
    <CountInput
      label={t('industry.inventionPage.copiesWanted')}
      value={value}
      min={1}
      onCommit={onCommit}
    />
  );
}

function tierAsk(
  asks: readonly InventionAskRow[],
  tier: { me: number; runs: number }
): number | null {
  const match = asks.find((a) => a.me === tier.me && a.runs === tier.runs);
  return match?.price ?? null;
}

interface InventionPlanHeroProps {
  model: InventionPlanModel;
  blueprintName: string;
  asks: readonly InventionAskRow[];
  salePrice: number | null;
  footer: ReactNode;
  onCopiesWantedChange: (copies: number) => void;
  onAttemptsChange: (attempts: Record<number, number>) => void;
}

export function InventionPlanHero({
  model,
  blueprintName,
  asks,
  salePrice,
  footer,
  onCopiesWantedChange,
  onAttemptsChange,
}: InventionPlanHeroProps) {
  const { t } = useTranslation();
  const { using, costs } = model;
  const askForTier = tierAsk(asks, using);
  const buyInstead = askForTier ?? model.sale.lowestAsk;
  const sellValue = salePrice ?? askForTier;
  const isk = (value: number | null) => (value === null ? '—' : <IskAmount value={value} />);
  const sure = model.chanceOfWanted >= DEFAULT_INVENTION_CONFIDENCE;

  return (
    <Panel className="border-line-bright" padded={false}>
      <div className="flex flex-col gap-4 p-4">
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
          <h2 className="text-base font-semibold">{blueprintName}</h2>
          <span className="text-xs text-text-dim">{t('industry.inventionPage.kind')}</span>
          <InventionCopiesInput value={model.copiesWanted} onCommit={onCopiesWantedChange} />
          <CountInput
            label={t('industry.inventionPage.attempts')}
            value={model.attempts}
            min={0}
            onCommit={(total) =>
              onAttemptsChange(
                splitAttemptsRecord(
                  total,
                  model.inventors.map((i) => ({
                    characterId: i.characterId,
                    chance: i.chance,
                    freeSlots: i.freeSlots,
                  }))
                )
              )
            }
          />
          <span className="text-xs">
            <b className={cx('font-semibold', sure ? 'text-success' : 'text-warning')}>
              {formatPercent(model.chanceOfWanted * 100)}
            </b>
            <span className="text-text-dim">
              {' '}
              {t('industry.inventionPage.chanceLine', {
                count: model.copiesWanted,
                expected: fixed1(model.expectedCopies),
              })}
            </span>
          </span>
          <span className="text-sm whitespace-nowrap text-text-dim tabular-nums">
            ·{' '}
            <HintText content={t('industry.inventionPage.estimateHint')}>
              {formatDuration(model.seconds.total)}
            </HintText>
          </span>
        </div>

        <IskFigureGroup>
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:gap-10">
            <div className="flex min-w-0 flex-col items-start gap-1.5 lg:flex-1">
              <p className="text-3xl leading-tight font-semibold tabular-nums">
                <span className="sr-only">{t('industry.inventionPage.costPerCopy')} </span>
                {costs.expectedPerCopy === null ? (
                  t('common.unknown')
                ) : (
                  <>
                    <IskAmount value={costs.expectedPerCopy} decimals={0} /> ISK
                  </>
                )}
              </p>
              <p className="text-sm text-text-dim">
                <HintText content={t('industry.inventionPage.costPerCopyHint')}>
                  {t('industry.inventionPage.costPerCopyLead')}
                </HintText>{' '}
                ·{' '}
                <span className="whitespace-nowrap">
                  {t('industry.inventionPage.tierSummary', {
                    copies: t('industry.inventionPage.copiesCount', { count: model.copiesWanted }),
                    runs: t('industry.inventionPage.runsCount', { count: using.runs }),
                    me: using.me,
                    te: using.te,
                  })}
                </span>
              </p>
            </div>
            <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:flex-1">
              <HeroStat label={t('industry.inventionPage.perRun')}>
                {isk(costs.expectedPerRun)}
              </HeroStat>
              <HeroStat label={t('industry.inventionPage.buyInstead')}>
                {buyInstead === null ? (
                  '—'
                ) : (
                  <span>
                    {t('industry.inventionPage.from')} <IskAmount value={buyInstead} />
                  </span>
                )}
              </HeroStat>
              <HeroStat label={t('industry.inventionPage.sellValue')}>
                {sellValue === null ? (
                  '—'
                ) : (
                  <span>
                    {salePrice === null && '~'}
                    <IskAmount value={sellValue} />
                  </span>
                )}
              </HeroStat>
            </dl>
          </div>
        </IskFigureGroup>
      </div>
      <PlanHeroFooter>{footer}</PlanHeroFooter>
    </Panel>
  );
}
