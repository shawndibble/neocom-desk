import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Modal, SegmentedControl, Spinner, StatChip, StatChips } from '@/components/ui';
import { Disclosure } from '@/components/ui/Disclosure';
import { DataGate } from '@/components/DataGate';
import type { BuildPlanRecord } from '@/db';
import { oreBuyListText, type OreOrdering } from '@/engine/industry/oreBuyPlan';
import { TradeHubSelect } from '@/features/loyalty/TradeHubSelect';
import { RefiningSetupChips } from '@/features/refining/RefiningSetupChips';
import { getTradeHub, type TradeHub } from '@/market/hubs';
import { writeToClipboard } from '@/lib/clipboard';
import { formatIsk, formatIskCompact } from '@/lib/isk';
import { useCopyFeedback } from '@/lib/useCopyFeedback';
import { useIsPhone } from '@/lib/useIsPhone';
import type { CorpOwnedStockState } from '../corpOwnedStock';
import { formatVolume } from '../format';
import { BuyTable, type BuyRow } from './BuyTable';
import { CoverageTable } from './CoverageTable';
import { OwnOreTable } from './OwnOreTable';
import { useMineralSourcing } from './useMineralSourcing';

type BuyAs = 'ore' | 'minerals';

function Step({ title, controls, children }: StepProps) {
  return (
    <section className="space-y-2 border-t border-line pt-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h3 className="font-semibold">{title}</h3>
        <div className="flex flex-wrap items-center gap-2">{controls}</div>
      </div>
      {children}
    </section>
  );
}

interface StepProps {
  title: string;
  controls: ReactNode;
  children: ReactNode;
}

export function MineralSourcingDialog({
  open,
  onClose,
  hub: planHub,
  needs,
  plan,
  corpOwnedStock,
}: {
  open: boolean;
  onClose: () => void;
  hub: TradeHub;
  needs: Readonly<Record<number, number>>;
  plan: Pick<BuildPlanRecord, 'includeCorpAssets' | 'ownedStockScope'>;
  corpOwnedStock: CorpOwnedStockState;
}) {
  const { t } = useTranslation();
  const isPhone = useIsPhone();
  const [hubId, setHubId] = useState(planHub.id);
  const hub = hubId === planHub.id ? planHub : (getTradeHub(hubId) ?? planHub);
  const [ordering, setOrdering] = useState<OreOrdering>('cost');
  const [picked, setPicked] = useState<BuyAs | null>(null);
  const [excluded, setExcluded] = useState<ReadonlySet<number>>(new Set<number>());
  const [howOpen, setHowOpen] = useState(false);
  const { copied, flash } = useCopyFeedback<'buy' | 'reprocess' | 'failed'>(2000);
  const model = useMineralSourcing({
    needs,
    hub,
    ordering,
    excluded,
    plan,
    corpOwnedStock,
  });
  const { sourcing, summary, name, pricing, underfilled } = model;

  const purchases = sourcing?.route.purchases ?? [];
  const oreAdvised =
    purchases.length > 0 && !underfilled && (summary?.saving == null || summary.saving > 0);
  const buyAs: BuyAs = picked ?? (oreAdvised ? 'ore' : 'minerals');
  const option = summary && (buyAs === 'ore' ? summary.ore : summary.minerals);
  const short = Object.entries(sourcing?.remaining ?? {}).map(
    ([id, units]) => [Number(id), units] as const
  );

  const mineralRow = ([typeId, units]: readonly [number, number]): BuyRow => ({
    typeId,
    units,
    volume: units * (model.mineralVolume[typeId] ?? 0),
    cost: model.mineralCost[typeId] ? units * model.mineralCost[typeId] : null,
  });
  const rows: BuyRow[] =
    buyAs === 'minerals'
      ? short.map(mineralRow)
      : purchases.map((p) => ({ ...p, cost: model.unitCost(p) * p.units }));
  const uncovered = short.filter(([id]) => sourcing?.route.uncovered.includes(id));
  const buyList =
    buyAs === 'minerals'
      ? short.map(([typeId, units]) => ({ typeId, units }))
      : [...purchases, ...uncovered.map(([typeId, units]) => ({ typeId, units }))];
  const reprocessList =
    sourcing?.owned.map((u) => ({ typeId: u.typeId, units: u.unitsUsed })) ?? [];

  async function copy(which: 'buy' | 'reprocess', list: { typeId: number; units: number }[]) {
    try {
      await writeToClipboard(oreBuyListText(list, name));
      flash(which);
    } catch {
      flash('failed');
    }
  }

  const copyLabel = (which: 'buy' | 'reprocess') =>
    copied === which
      ? t('industry.minerals.copied')
      : copied === 'failed'
        ? t('industry.minerals.copyFailed')
        : t(which === 'buy' ? 'industry.minerals.copyBuy' : 'industry.minerals.copyReprocess');

  const optionLabel = (value: BuyAs) => {
    const spend = value === 'ore' ? summary?.ore.spend : summary?.minerals?.spend;
    const base = t(value === 'ore' ? 'industry.minerals.asOre' : 'industry.minerals.asMinerals');
    return spend === undefined || (value === 'ore' && purchases.length === 0)
      ? base
      : `${base} · ${formatIskCompact(spend)}`;
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      placement={isPhone ? 'sheet-full' : 'wide'}
      title={t('industry.minerals.title')}
    >
      <div className="space-y-3 text-sm">
        <DataGate
          status={model.failed ? 'failed' : 'ok'}
          title={t('industry.minerals.loadFailed')}
          onRetry={model.retry}
        >
          {!model.ready || !sourcing || !summary ? (
            <Spinner size="sm" showLabel label={t('industry.minerals.loading')} />
          ) : (
            <>
              <StatChips>
                <StatChip
                  emphasis
                  label={t('industry.minerals.spend')}
                  value={
                    option ? t('industry.minerals.isk', { amount: formatIsk(option.spend) }) : '—'
                  }
                />
                {buyAs === 'ore' && !underfilled && !pricing && summary.saving !== null && (
                  <StatChip
                    emphasis
                    label={t(
                      summary.saving > 0 ? 'industry.minerals.saves' : 'industry.minerals.costsMore'
                    )}
                    value={t('industry.minerals.isk', {
                      amount: formatIsk(Math.abs(summary.saving)),
                    })}
                    tooltip={
                      summary.spareValue > 0
                        ? t('industry.minerals.spareCredit', {
                            amount: formatIsk(summary.spareValue),
                          })
                        : undefined
                    }
                  />
                )}
                {option && (
                  <StatChip
                    emphasis
                    label={t('industry.minerals.haul')}
                    value={formatVolume(option.volume)}
                  />
                )}
                {buyAs === 'ore' && summary.minerals && (
                  <StatChip
                    label={t('industry.minerals.haulAsMinerals')}
                    value={formatVolume(summary.minerals.volume)}
                  />
                )}
                {summary.ownValue > 0 && (
                  <StatChip
                    label={t('industry.minerals.ownValue')}
                    value={t('industry.minerals.isk', { amount: formatIsk(summary.ownValue) })}
                  />
                )}
              </StatChips>
              {!summary.minerals && (
                <p className="text-warning">{t('industry.minerals.unpriced')}</p>
              )}
              <CoverageTable
                coverage={sourcing.coverage}
                asMinerals={buyAs === 'minerals'}
                name={name}
              />

              <Step title={t('industry.minerals.ownTitle')} controls={<RefiningSetupChips />}>
                {model.ownedOres.length === 0 ? (
                  <p className="text-text-dim">{t('industry.minerals.noOwnOre')}</p>
                ) : (
                  <OwnOreTable
                    ores={model.ownedOres}
                    name={name}
                    onToggle={(typeId) => {
                      const next = new Set(excluded);
                      if (!next.delete(typeId)) next.add(typeId);
                      setExcluded(next);
                    }}
                  />
                )}
                {model.incompleteCharacters.length > 0 && (
                  <p className="text-xs text-warning">
                    {t('industry.minerals.incomplete', {
                      names: model.incompleteCharacters.join(', '),
                    })}
                  </p>
                )}
              </Step>

              <Step
                title={t('industry.minerals.buyTitle')}
                controls={
                  <>
                    <TradeHubSelect value={hub.id} onValueChange={setHubId} />
                    {short.length > 0 && (
                      <SegmentedControl<BuyAs>
                        label={t('industry.minerals.buyAs')}
                        value={buyAs}
                        onChange={setPicked}
                        options={[
                          { value: 'ore', label: optionLabel('ore') },
                          { value: 'minerals', label: optionLabel('minerals') },
                        ]}
                      />
                    )}
                    {buyAs === 'ore' && purchases.length > 0 && (
                      <SegmentedControl<OreOrdering>
                        label={t('industry.minerals.ordering')}
                        value={ordering}
                        onChange={setOrdering}
                        options={[
                          { value: 'cost', label: t('industry.minerals.cheapest') },
                          { value: 'volume', label: t('industry.minerals.lightest') },
                        ]}
                      />
                    )}
                  </>
                }
              >
                {pricing && <p className="text-text-dim">{t('industry.minerals.pricing')}</p>}
                {underfilled && (
                  <p className="text-warning">
                    {t('industry.minerals.underfilled', { hub: hub.systemName })}
                  </p>
                )}
                {short.length === 0 ? (
                  <p className="text-success">{t('industry.minerals.allCovered')}</p>
                ) : buyAs === 'ore' && purchases.length === 0 ? (
                  <p className="text-text-dim">{t('industry.minerals.noRoute')}</p>
                ) : (
                  <BuyTable rows={rows} name={name} showGives={buyAs === 'ore'} />
                )}
                {buyAs === 'ore' && uncovered.length > 0 && purchases.length > 0 && (
                  <p className="text-warning">
                    {t('industry.minerals.uncovered', {
                      minerals: uncovered.map(([id]) => name(id)).join(', '),
                    })}
                  </p>
                )}
              </Step>

              <div className="flex flex-wrap items-end justify-between gap-2 border-t border-line pt-3">
                <Disclosure
                  label={t('industry.minerals.how')}
                  expanded={howOpen}
                  onToggle={() => setHowOpen(!howOpen)}
                  className="min-w-0 flex-1 basis-64"
                >
                  <div className="space-y-1 p-2 text-xs text-text-dim">
                    <p>{t('industry.minerals.howPrices', { hub: hub.name })}</p>
                    <p>{t('industry.minerals.howYield')}</p>
                    <p>{t('industry.minerals.howRoute')}</p>
                    <p>{t('industry.minerals.howStock')}</p>
                  </div>
                </Disclosure>
                <div className="flex flex-wrap gap-2">
                  {reprocessList.length > 0 && (
                    <Button onClick={() => void copy('reprocess', reprocessList)}>
                      {copyLabel('reprocess')}
                    </Button>
                  )}
                  {buyList.length > 0 &&
                    !(buyAs === 'ore' && (underfilled || purchases.length === 0)) && (
                      <Button
                        variant="accent"
                        disabled={pricing}
                        onClick={() => void copy('buy', buyList)}
                      >
                        {copyLabel('buy')}
                      </Button>
                    )}
                </div>
              </div>
            </>
          )}
        </DataGate>
      </div>
    </Modal>
  );
}
