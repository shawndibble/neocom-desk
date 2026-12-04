import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  FilterChip,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SegmentedControl,
} from '@/components/ui';
import { FilterBar, FilterField, type ActiveFilter } from '@/components/ui/FilterBar';
import { DEFAULT_JUMP_RANGE, type JumpRange } from '@/engine/route/jumpRange';
import type { CurrentSystemState, JumpRangeStatus } from '@/features/route/currentSystem';
import {
  CurrentSystemPicker,
  JumpRangeNote,
  JumpRangeSelect,
} from '@/features/route/JumpRangeControls';
import type { Translate } from '@/lib/translate';
import { getTradeHub, TRADE_HUBS, type TradeHub } from '@/market/hubs';
import {
  ACQUISITION_SOURCE_GROUPS,
  type AcquisitionFilters,
  type AcquisitionSourceGroup,
} from './blueprintAcquisitionRows';

const ME_OPTIONS = ['0', '5', '10'] as const;
const TE_OPTIONS = ['0', '10', '20'] as const;

export type ContractScope = 'hub' | 'all';

export interface AcquisitionPickerFilters extends AcquisitionFilters {
  range: JumpRange;
  hubId: TradeHub['id'];
  contractScope: ContractScope;
}

interface AcquisitionFilterBarProps {
  value: AcquisitionPickerFilters;
  onChange: (next: AcquisitionPickerFilters) => void;
  planHubId: TradeHub['id'];
  hubRegionName: string;
  counts: ReadonlyMap<AcquisitionSourceGroup, number>;
  canInvent: boolean;
  rangeStatus: JumpRangeStatus;
  currentSystem: CurrentSystemState;
  resultCount: number;
  onSeeAll: () => void;
  columnPicker: ReactNode;
}

const atLeast = (value: number | string, t: Translate) => t('industry.bpAcqAtLeast', { value });

function activeFilters(
  value: AcquisitionPickerFilters,
  planHubId: TradeHub['id'],
  canInvent: boolean,
  t: Translate
): ActiveFilter<AcquisitionPickerFilters>[] {
  const level = (n: number) => atLeast(n, t);
  const offered = ACQUISITION_SOURCE_GROUPS.filter((group) => group !== 'invent' || canInvent);
  const shown = offered.filter((group) => value.sources.has(group));
  const active: ActiveFilter<AcquisitionPickerFilters>[] = [];
  if (shown.length < offered.length)
    active.push({
      label: t('industry.bpAcqSourceLabel'),
      value: shown.map((group) => t(`industry.bpAcqSourceGroup.${group}`)).join(', ') || '—',
      clear: (v) => ({ ...v, sources: new Set(ACQUISITION_SOURCE_GROUPS) }),
      inline: true,
    });
  if (value.type !== 'all')
    active.push({
      label: t('industry.bpAcqTypeLabel'),
      value: t(value.type === 'copy' ? 'industry.bpAcqTypeCopy' : 'industry.bpAcqTypeOriginal'),
      clear: (v) => ({ ...v, type: 'all' }),
    });
  if (value.minMe > 0)
    active.push({
      label: t('industry.bpAcqMinMe'),
      value: level(value.minMe),
      clear: (v) => ({ ...v, minMe: 0 }),
    });
  if (value.minTe > 0)
    active.push({
      label: t('industry.bpAcqMinTe'),
      value: level(value.minTe),
      clear: (v) => ({ ...v, minTe: 0 }),
    });
  if (value.range !== DEFAULT_JUMP_RANGE)
    active.push({
      label: t('jumpRange.label'),
      value: t(`jumpRange.option.${value.range}`),
      clear: (v) => ({ ...v, range: DEFAULT_JUMP_RANGE }),
    });
  if (value.hubId !== planHubId)
    active.push({
      label: t('industry.bpAcqHubLabel'),
      value: getTradeHub(value.hubId)?.name ?? value.hubId,
      clear: (v) => ({ ...v, hubId: planHubId }),
    });
  if (value.contractScope === 'all')
    active.push({
      label: t('industry.bpAcqContractRegion'),
      value: t('industry.bpAcqAllRegions'),
      clear: (v) => ({ ...v, contractScope: 'hub' }),
    });
  if (value.hideBlocked)
    active.push({
      label: t('industry.bpAcqHideBlocked'),
      clear: (v) => ({ ...v, hideBlocked: false }),
    });
  return active;
}

function SourceChips({
  value,
  onChange,
  counts,
  canInvent,
}: {
  value: AcquisitionPickerFilters;
  onChange: (next: AcquisitionPickerFilters) => void;
  counts: ReadonlyMap<AcquisitionSourceGroup, number>;
  canInvent: boolean;
}) {
  const { t } = useTranslation();
  const toggle = (group: AcquisitionSourceGroup) => {
    const sources = new Set(value.sources);
    if (sources.has(group)) sources.delete(group);
    else sources.add(group);
    onChange({ ...value, sources });
  };
  return (
    <div
      role="group"
      aria-label={t('industry.bpAcqSourceLabel')}
      className="flex flex-wrap gap-1.5"
    >
      {ACQUISITION_SOURCE_GROUPS.map((group) => {
        const disabled = group === 'invent' && !canInvent;
        return (
          <FilterChip
            key={group}
            label={t(`industry.bpAcqSourceGroup.${group}`)}
            selected={!disabled && value.sources.has(group)}
            onToggle={() => toggle(group)}
            count={disabled ? undefined : (counts.get(group) ?? 0)}
            disabled={disabled}
            tooltip={disabled ? t('industry.bpAcqInventUnavailable') : undefined}
          />
        );
      })}
    </div>
  );
}

export function AcquisitionFilterBar({
  value,
  onChange,
  planHubId,
  hubRegionName,
  counts,
  canInvent,
  rangeStatus,
  currentSystem,
  resultCount,
  onSeeAll,
  columnPicker,
}: AcquisitionFilterBarProps) {
  const { t } = useTranslation();
  const level = (n: string) => (n === '0' ? t('industry.bpAcqAny') : atLeast(n, t));
  const chips = (
    draft: AcquisitionPickerFilters,
    set: (next: AcquisitionPickerFilters) => void
  ) => <SourceChips value={draft} onChange={set} counts={counts} canInvent={canInvent} />;
  const field = (label: string, control: ReactNode) => (
    <FilterField label={label} captionInline>
      {control}
    </FilterField>
  );
  return (
    <FilterBar
      value={value}
      onChange={onChange}
      active={activeFilters(value, planHubId, canInvent, t)}
      resultCount={resultCount}
      triggerSize="sm"
      inline={chips}
      actions={columnPicker}
      trailing={
        <Button size="sm" variant="ghost" className="ml-auto" onClick={onSeeAll}>
          {t('industry.bpAcqSeeAll')}
        </Button>
      }
    >
      {(draft, set, surface) => (
        <>
          {surface === 'sheet' && field(t('industry.bpAcqSourceLabel'), chips(draft, set))}
          {field(
            t('industry.bpAcqTypeLabel'),
            <SegmentedControl
              size="sm"
              label={t('industry.bpAcqTypeLabel')}
              value={draft.type}
              onChange={(type) => set({ ...draft, type })}
              options={[
                { value: 'all', label: t('industry.bpAcqTypeAll') },
                { value: 'copy', label: t('industry.bpAcqTypeCopy') },
                { value: 'original', label: t('industry.bpAcqTypeOriginal') },
              ]}
            />
          )}
          {field(
            t('industry.bpAcqMinMe'),
            <SegmentedControl
              size="sm"
              label={t('industry.bpAcqMinMe')}
              value={String(draft.minMe) as (typeof ME_OPTIONS)[number]}
              onChange={(n) => set({ ...draft, minMe: Number(n) })}
              options={ME_OPTIONS.map((n) => ({ value: n, label: level(n) }))}
            />
          )}
          {field(
            t('industry.bpAcqMinTe'),
            <SegmentedControl
              size="sm"
              label={t('industry.bpAcqMinTe')}
              value={String(draft.minTe) as (typeof TE_OPTIONS)[number]}
              onChange={(n) => set({ ...draft, minTe: Number(n) })}
              options={TE_OPTIONS.map((n) => ({ value: n, label: level(n) }))}
            />
          )}
          {field(
            t('jumpRange.label'),
            <div className="flex flex-wrap items-center gap-2">
              <JumpRangeSelect
                value={draft.range}
                onChange={(range) => set({ ...draft, range })}
                active={draft.range !== DEFAULT_JUMP_RANGE}
              />
              <CurrentSystemPicker current={currentSystem} />
              <JumpRangeNote status={rangeStatus} />
            </div>
          )}
          {field(
            t('industry.bpAcqHubLabel'),
            <Select
              value={draft.hubId}
              onValueChange={(id) => set({ ...draft, hubId: id as TradeHub['id'] })}
            >
              <SelectTrigger
                size="sm"
                aria-label={t('industry.bpAcqHubLabel')}
                className="w-56"
                active={draft.hubId !== planHubId}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TRADE_HUBS.map((hub) => (
                  <SelectItem key={hub.id} value={hub.id}>
                    {hub.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          {field(
            t('industry.bpAcqContractRegion'),
            <Select
              value={draft.contractScope}
              onValueChange={(scope) => set({ ...draft, contractScope: scope as ContractScope })}
            >
              <SelectTrigger
                size="sm"
                aria-label={t('industry.bpAcqContractRegion')}
                className="w-44"
                active={draft.contractScope === 'all'}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="hub">{hubRegionName}</SelectItem>
                <SelectItem value="all">{t('industry.bpAcqAllRegions')}</SelectItem>
              </SelectContent>
            </Select>
          )}
          <FilterField label={t('industry.bpAcqHideBlocked')} stretch={false} hideCaption>
            <FilterChip
              label={t('industry.bpAcqHideBlocked')}
              selected={draft.hideBlocked}
              onToggle={() => set({ ...draft, hideBlocked: !draft.hideBlocked })}
            />
          </FilterField>
        </>
      )}
    </FilterBar>
  );
}
