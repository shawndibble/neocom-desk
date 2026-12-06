import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { IskAmount, IskFigureGroup, Panel, StatChip, StatChips } from '@/components/ui';
import { HintText } from '@/components/ui/HintText';
import { fixed1 } from '@/lib/fixedFormat';
import { formatDuration } from '@/lib/duration';
import { cx } from '@/lib/cx';
import { DEFAULT_INVENTION_CONFIDENCE } from '@/engine/industry/invention';
import { formatPercent } from './format';
import { splitAttemptsRecord, type InventionAskRow } from './inventionPlanEdits';
import type { InventionPlanModel } from './inventionPlanModel';
import { parseOrKeep } from './planInputParsers';
import { PlanHeroFooter } from './PlanVerdictHero';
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
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 className="text-base font-semibold">{blueprintName}</h2>
          <span className="text-xs text-text-dim">{t('industry.inventionPage.kind')}</span>
          <span className="text-xs text-text-dim tabular-nums">
            {t('industry.inventionPage.tierSummary', {
              copies: t('industry.inventionPage.copiesCount', { count: model.copiesWanted }),
              runs: t('industry.inventionPage.runsCount', { count: using.runs }),
              me: using.me,
              te: using.te,
            })}
          </span>
        </div>

        <IskFigureGroup>
          <StatChips>
            <StatChip
              label={t('industry.inventionPage.costPerCopy')}
              emphasis
              value={
                costs.expectedPerCopy === null ? (
                  '—'
                ) : (
                  <HintText content={t('industry.inventionPage.costPerCopyHint')}>
                    <IskAmount value={costs.expectedPerCopy} />
                  </HintText>
                )
              }
            />
            <StatChip
              label={t('industry.inventionPage.perRun')}
              value={isk(costs.expectedPerRun)}
            />
            <StatChip
              label={t('industry.inventionPage.buyInstead')}
              value={
                buyInstead === null ? (
                  '—'
                ) : (
                  <span>
                    {t('industry.inventionPage.from')} <IskAmount value={buyInstead} />
                  </span>
                )
              }
            />
            <StatChip
              label={t('industry.inventionPage.sellValue')}
              value={
                sellValue === null ? (
                  '—'
                ) : (
                  <span>
                    {salePrice === null && '~'}
                    <IskAmount value={sellValue} />
                  </span>
                )
              }
            />
            <StatChip
              label={t('industry.inventionPage.time')}
              value={
                <HintText content={t('industry.inventionPage.estimateHint')}>
                  {formatDuration(model.seconds.total)}
                </HintText>
              }
            />
          </StatChips>
        </IskFigureGroup>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <InventionCopiesInput value={model.copiesWanted} onCommit={onCopiesWantedChange} />
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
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
          </span>
        </div>
      </div>
      <PlanHeroFooter>{footer}</PlanHeroFooter>
    </Panel>
  );
}
