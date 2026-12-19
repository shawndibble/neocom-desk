import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  Modal,
  SegmentedControl,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Spinner,
  StatChip,
  StatChips,
} from '@/components/ui';
import { Disclosure } from '@/components/ui/Disclosure';
import { IncompleteNotice } from '@/components/ui/IncompleteNotice';
import { DataGate } from '@/components/DataGate';
import type { BuildPlanRecord } from '@/db';
import { buyListText, type OreOrdering } from '@/engine/industry/oreBuyPlan';
import { TradeHubSelect } from '@/features/loyalty/TradeHubSelect';
import { RefiningSetupChips } from '@/features/refining/RefiningSetupChips';
import { getTradeHub, TRADE_HUBS, type TradeHub } from '@/market/hubs';
import { writeToClipboard } from '@/lib/clipboard';
import { formatIsk } from '@/lib/isk';
import { useCopyFeedback } from '@/lib/useCopyFeedback';
import { useIsPhone } from '@/lib/useIsPhone';
import type { CorpOwnedStockState } from '../corpOwnedStock';
import { formatVolume } from '../format';
import { BuyTable } from './BuyTable';
import { PhoneBuy } from './PhoneBuy';
import { PhoneCoverage } from './PhoneCoverage';
import { PhoneOwnOre } from './PhoneOwnOre';
import { PhoneSummary } from './PhoneSummary';
import { CoverageTable } from './CoverageTable';
import { OwnOreTable } from './OwnOreTable';
import { useMineralSourcing } from './useMineralSourcing';

type BuyAs = 'ore' | 'minerals';

function Step({ title, controls, children }: StepProps) {
  return (
    <section className="space-y-2 border-t border-line pt-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h3 className="font-semibold">{title}</h3>
        <div className="flex flex-wrap items-center gap-2 has-[>.grid]:w-full">{controls}</div>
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

function PhoneField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0 space-y-1">
      <p className="text-xs text-text-dim">{label}</p>
      {children}
    </div>
  );
}

function PhoneSelect<V extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: V;
  onChange: (value: V) => void;
  options: readonly { value: V; label: string }[];
}) {
  return (
    <Select value={value} onValueChange={(next) => onChange(next as V)}>
      <SelectTrigger aria-label={label} size="sm" className="w-full">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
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
  const [unusedOpen, setUnusedOpen] = useState(false);
  const { copied, flash } = useCopyFeedback<'buy' | 'reprocess' | 'buyFailed' | 'reprocessFailed'>(
    2000
  );
  const model = useMineralSourcing({
    needs,
    hub,
    ordering,
    excluded,
    plan,
    corpOwnedStock,
  });
  const { sourcing, summary, name, pricing } = model;
  const OwnOreList = isPhone ? PhoneOwnOre : OwnOreTable;
  const BuyList = isPhone ? PhoneBuy : BuyTable;
  const usedOres = model.ownedOres.filter((o) => o.unitsUsed > 0);
  const unusedOres = model.ownedOres.filter((o) => o.unitsUsed === 0);
  const toggleOre = (typeId: number) => {
    const next = new Set(excluded);
    if (!next.delete(typeId)) next.add(typeId);
    setExcluded(next);
  };

  const purchases = sourcing?.route.purchases ?? [];
  const oreShort = purchases.some((p) => model.shortage(p.typeId));
  const oreAdvised =
    purchases.length > 0 && !oreShort && (summary?.saving == null || summary.saving > 0);
  const buyAs: BuyAs = picked ?? (oreAdvised ? 'ore' : 'minerals');
  const option = summary?.[buyAs];
  const buyList = option?.lines ?? [];
  const short = Object.keys(sourcing?.remaining ?? {}).length > 0;
  const uncovered = sourcing?.route.uncovered ?? [];
  const reprocessList =
    sourcing?.owned.map((u) => ({ typeId: u.typeId, units: u.unitsUsed })) ?? [];
  const copyBuy = buyList.length > 0 && !(buyAs === 'ore' && (oreShort || purchases.length === 0));

  const shownSaving = buyAs === 'ore' && !oreShort && !pricing ? (summary?.saving ?? null) : null;

  async function copy(which: 'buy' | 'reprocess', list: { typeId: number; units: number }[]) {
    try {
      await writeToClipboard(buyListText(list, name));
      flash(which);
    } catch {
      flash(`${which}Failed`);
    }
  }

  const copyLabel = (which: 'buy' | 'reprocess') =>
    copied === which
      ? t('industry.minerals.copied')
      : copied === `${which}Failed`
        ? t('industry.minerals.copyFailed')
        : t(which === 'buy' ? 'industry.minerals.copyBuy' : 'industry.minerals.copyReprocess');

  const optionLabel = (value: BuyAs) => {
    const spend = summary?.[value].spend;
    const base = t(value === 'ore' ? 'industry.minerals.asOre' : 'industry.minerals.asMinerals');
    return spend == null || (value === 'ore' && purchases.length === 0)
      ? base
      : `${base} · ${formatIsk(spend)}`;
  };
  const hubSelect = <TradeHubSelect value={hub.id} onValueChange={setHubId} />;
  const orderingOptions: { value: OreOrdering; label: string }[] = [
    { value: 'cost', label: t('industry.minerals.cheapest') },
    { value: 'volume', label: t('industry.minerals.lightest') },
  ];

  return (
    <Modal
      open={open}
      onClose={onClose}
      placement={isPhone ? 'sheet-full' : 'wide'}
      title={t('industry.minerals.title')}
      footer={
        model.ready && (reprocessList.length > 0 || copyBuy) ? (
          <div className="flex flex-wrap justify-end gap-2">
            {reprocessList.length > 0 && (
              <Button onClick={() => void copy('reprocess', reprocessList)}>
                {copyLabel('reprocess')}
              </Button>
            )}
            {copyBuy && (
              <Button
                variant="primary"
                disabled={pricing}
                onClick={() => void copy('buy', buyList)}
              >
                {copyLabel('buy')}
              </Button>
            )}
          </div>
        ) : undefined
      }
    >
      <div className="space-y-3 text-sm">
        <DataGate
          status={model.failed ? 'failed' : 'ok'}
          title={t('industry.minerals.loadFailed')}
          onRetry={() => {
            setHubId(planHub.id);
            model.retry();
          }}
        >
          {!model.ready || !sourcing || !summary || !option ? (
            <>
              {hubSelect}
              <Spinner size="sm" showLabel label={t('industry.minerals.loading')} />
            </>
          ) : (
            <>
              {isPhone ? (
                <PhoneSummary
                  spend={option.spend}
                  saving={shownSaving}
                  haul={option.volume}
                  mineralHaul={buyAs === 'ore' ? summary.minerals.volume : null}
                  ownValue={summary.ownValue}
                  spareValue={summary.spareValue}
                />
              ) : (
                <StatChips>
                  <StatChip
                    emphasis
                    label={t('industry.minerals.spend')}
                    value={
                      option.spend === null
                        ? '—'
                        : t('industry.minerals.isk', { amount: formatIsk(option.spend) })
                    }
                  />
                  {shownSaving !== null && (
                    <StatChip
                      label={t(
                        shownSaving > 0 ? 'industry.minerals.saves' : 'industry.minerals.costsMore'
                      )}
                      value={t('industry.minerals.isk', {
                        amount: formatIsk(Math.abs(shownSaving)),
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
                  <StatChip
                    label={t('industry.minerals.haul')}
                    value={formatVolume(option.volume)}
                  />
                  {buyAs === 'ore' && (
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
              )}
              {summary.minerals.spend === null && (
                <p className="text-warning">{t('industry.minerals.unpriced')}</p>
              )}
              {isPhone ? (
                <PhoneCoverage coverage={option.coverage} name={name} />
              ) : (
                <CoverageTable coverage={option.coverage} name={name} />
              )}

              <Step
                title={t(
                  isPhone ? 'industry.minerals.ownTitleShort' : 'industry.minerals.ownTitle'
                )}
                controls={<RefiningSetupChips short={isPhone} />}
              >
                {model.ownedOres.length === 0 ? (
                  <p className="text-text-dim">{t('industry.minerals.noOwnOre')}</p>
                ) : (
                  <>
                    {usedOres.length > 0 && (
                      <OwnOreList ores={usedOres} name={name} onToggle={toggleOre} />
                    )}
                    {unusedOres.length > 0 && (
                      <Disclosure
                        label={t('industry.minerals.otherOres', { count: unusedOres.length })}
                        expanded={unusedOpen}
                        onToggle={() => setUnusedOpen(!unusedOpen)}
                      >
                        <OwnOreList ores={unusedOres} name={name} onToggle={toggleOre} />
                      </Disclosure>
                    )}
                  </>
                )}
                {model.incompleteCharacters.length > 0 && (
                  <IncompleteNotice
                    hint={t('industry.minerals.incomplete', {
                      names: model.incompleteCharacters.join(', '),
                    })}
                  />
                )}
              </Step>

              <Step
                title={t('industry.minerals.buyTitle')}
                controls={
                  isPhone ? (
                    <div className="grid w-full grid-cols-[1fr_1fr_1.4fr] gap-2">
                      <PhoneField label={t('industry.minerals.hubField')}>
                        <PhoneSelect<TradeHub['id']>
                          label={t('industry.minerals.hubField')}
                          value={hub.id}
                          onChange={setHubId}
                          options={TRADE_HUBS.map((h) => ({ value: h.id, label: h.systemName }))}
                        />
                      </PhoneField>
                      {short && (
                        <PhoneField label={t('industry.minerals.buyField')}>
                          <PhoneSelect<BuyAs>
                            label={t('industry.minerals.buyAs')}
                            value={buyAs}
                            onChange={setPicked}
                            options={[
                              { value: 'ore', label: t('industry.minerals.oreShort') },
                              { value: 'minerals', label: t('industry.minerals.asMinerals') },
                            ]}
                          />
                        </PhoneField>
                      )}
                      {buyAs === 'ore' && purchases.length > 0 && (
                        <PhoneField label={t('industry.minerals.ordering')}>
                          <PhoneSelect<OreOrdering>
                            label={t('industry.minerals.ordering')}
                            value={ordering}
                            onChange={setOrdering}
                            options={orderingOptions}
                          />
                        </PhoneField>
                      )}
                    </div>
                  ) : (
                    <>
                      {hubSelect}
                      {short && (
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
                          options={orderingOptions}
                        />
                      )}
                    </>
                  )
                }
              >
                {pricing && <p className="text-text-dim">{t('industry.minerals.pricing')}</p>}
                {!short ? (
                  <p className="text-success">{t('industry.minerals.allCovered')}</p>
                ) : buyAs === 'ore' && purchases.length === 0 ? (
                  <p className="text-text-dim">{t('industry.minerals.noRoute')}</p>
                ) : (
                  <BuyList
                    rows={buyList}
                    name={name}
                    showGives={buyAs === 'ore'}
                    hub={hub.systemName}
                    shortage={model.shortage}
                  />
                )}
                {buyAs === 'ore' && uncovered.length > 0 && purchases.length > 0 && (
                  <p className="text-warning">
                    {t('industry.minerals.uncovered', {
                      minerals: uncovered.map(name).join(', '),
                    })}
                  </p>
                )}
              </Step>

              <Disclosure
                label={t('industry.minerals.how')}
                expanded={howOpen}
                onToggle={() => setHowOpen(!howOpen)}
              >
                <div className="space-y-1 p-2 text-xs text-text-dim">
                  <p>{t('industry.minerals.howPrices', { hub: hub.systemName })}</p>
                  <p>{t('industry.minerals.howYield')}</p>
                  <p>{t('industry.minerals.howRoute')}</p>
                  <p>{t('industry.minerals.howStock')}</p>
                </div>
              </Disclosure>
            </>
          )}
        </DataGate>
      </div>
    </Modal>
  );
}
