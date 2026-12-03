import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Checkbox, FilterChip, SegmentedControl } from '@/components/ui';
import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import type { JumpRange } from '@/engine/route/jumpRange';
import type { CurrentSystemState, JumpRangeStatus } from '@/features/route/currentSystem';
import {
  CurrentSystemPicker,
  JumpRangeNote,
  JumpRangeSelect,
} from '@/features/route/JumpRangeControls';
import {
  ACQUISITION_SOURCE_GROUPS,
  type AcquisitionFilters,
  type AcquisitionSourceGroup,
} from './blueprintAcquisitionRows';

const ME_OPTIONS = ['0', '5', '10'] as const;
const TE_OPTIONS = ['0', '10', '20'] as const;

interface AcquisitionFilterBarProps {
  filters: AcquisitionFilters;
  onChange: (next: AcquisitionFilters) => void;
  counts: ReadonlyMap<AcquisitionSourceGroup, number>;
  canInvent: boolean;
  range: JumpRange;
  onRangeChange: (next: JumpRange) => void;
  rangeStatus: JumpRangeStatus;
  currentSystem: CurrentSystemState;
}

export function AcquisitionFilterBar({
  filters,
  onChange,
  counts,
  canInvent,
  range,
  onRangeChange,
  rangeStatus,
  currentSystem,
}: AcquisitionFilterBarProps) {
  const { t } = useTranslation();
  const hideId = useId();
  const toggle = (group: AcquisitionSourceGroup) => {
    const sources = new Set(filters.sources);
    if (sources.has(group)) sources.delete(group);
    else sources.add(group);
    onChange({ ...filters, sources });
  };
  const level = (value: string) =>
    value === '0' ? t('industry.bpAcqAny') : t('industry.bpAcqAtLeast', { value });
  return (
    <div className="flex flex-col gap-2 rounded-xs border border-line bg-bg/40 p-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className={eyebrowClassName}>{t('industry.bpAcqSourceLabel')}</span>
        {ACQUISITION_SOURCE_GROUPS.map((group) => {
          const disabled = group === 'invent' && !canInvent;
          return (
            <FilterChip
              key={group}
              label={t(`industry.bpAcqSourceGroup.${group}`)}
              selected={!disabled && filters.sources.has(group)}
              onToggle={() => toggle(group)}
              count={disabled ? undefined : (counts.get(group) ?? 0)}
              disabled={disabled}
              tooltip={disabled ? t('industry.bpAcqInventUnavailable') : undefined}
            />
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <SegmentedControl
          size="sm"
          label={t('industry.bpAcqTypeLabel')}
          value={filters.type}
          onChange={(type) => onChange({ ...filters, type })}
          options={[
            { value: 'all', label: t('industry.bpAcqTypeAll') },
            { value: 'copy', label: t('industry.bpAcqTypeCopy') },
            { value: 'original', label: t('industry.bpAcqTypeOriginal') },
          ]}
        />
        <SegmentedControl
          size="sm"
          label={t('industry.bpAcqMinMe')}
          value={String(filters.minMe) as (typeof ME_OPTIONS)[number]}
          onChange={(value) => onChange({ ...filters, minMe: Number(value) })}
          options={ME_OPTIONS.map((value) => ({ value, label: level(value) }))}
        />
        <SegmentedControl
          size="sm"
          label={t('industry.bpAcqMinTe')}
          value={String(filters.minTe) as (typeof TE_OPTIONS)[number]}
          onChange={(value) => onChange({ ...filters, minTe: Number(value) })}
          options={TE_OPTIONS.map((value) => ({ value, label: level(value) }))}
        />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <JumpRangeSelect value={range} onChange={onRangeChange} active={range !== 'any'} />
        <CurrentSystemPicker current={currentSystem} />
      </div>
      <JumpRangeNote status={rangeStatus} />
      <div className="flex items-center gap-2">
        <Checkbox
          id={hideId}
          checked={filters.hideBlocked}
          onChange={(e) => onChange({ ...filters, hideBlocked: e.target.checked })}
        />
        <label htmlFor={hideId} className="text-xs">
          {t('industry.bpAcqHideBlocked')}
        </label>
      </div>
    </div>
  );
}
