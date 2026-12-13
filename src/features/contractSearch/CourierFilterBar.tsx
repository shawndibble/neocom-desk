import { type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  FilterBar,
  FilterChip,
  FilterField,
  IskInput,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SearchInput,
  TextInput,
} from '@/components/ui';
import type { SpaceKind } from '@/engine/space';
import {
  activeCourierFilters,
  type CourierUiFilter,
} from '@/features/contractSearch/courierFilterHelpers';
import { DELIVERY_RANGES, type DeliveryRange } from '@/features/contractSearch/courierFilterPref';
import type { JumpRange } from '@/engine/route/jumpRange';
import { JumpRangeSelect } from '@/features/route/JumpRangeControls';
import { OVER_RATE_FILTERS, type OverRateFilter } from '@/features/contractSearch/overRateFilter';
import type { RoutePreferenceKind } from '@/engine/route/jumpRoute';
import { ROUTE_PREFERENCE_LABEL_KEYS, ROUTE_PREFERENCES } from '@/features/route/routePreferences';
import { SolarSystemPicker } from '@/features/route/SolarSystemPicker';
import { UseGameLocationButton } from '@/features/route/UseGameLocationButton';
import { useSystemName } from '@/features/route/useSolarSystems';

function SystemField({
  label,
  value,
  shownValue,
  placeholder,
  clearLabel,
  onChange,
}: {
  label: string;
  value: number | null;
  shownValue: number | null;
  placeholder: string;
  clearLabel: string;
  onChange: (systemId: number | null) => void;
}) {
  return (
    <FilterField captionInline label={label}>
      <SolarSystemPicker
        value={shownValue}
        onChange={onChange}
        ariaLabel={label}
        placeholder={placeholder}
        field
        active={value !== null}
        className="w-44"
        footer={(close) =>
          value !== null && (
            <UseGameLocationButton
              label={clearLabel}
              onReset={() => onChange(null)}
              close={close}
            />
          )
        }
      />
    </FilterField>
  );
}

function RangeField({
  label,
  value,
  defaultValue,
  ranges,
  onChange,
}: {
  label: string;
  value: JumpRange;
  defaultValue: JumpRange;
  ranges?: readonly JumpRange[];
  onChange: (range: JumpRange) => void;
}) {
  const { t } = useTranslation();
  return (
    <FilterField captionInline label={label}>
      <JumpRangeSelect
        label={label}
        value={value}
        ranges={ranges}
        systemLabel={t('contractSearch.thisSystemOnly')}
        active={value !== defaultValue}
        onChange={onChange}
      />
    </FilterField>
  );
}

function IskFilterField({
  label,
  value,
  width,
  onChange,
}: {
  label: string;
  value: string;
  width: string;
  onChange: (value: string) => void;
}) {
  return (
    <FilterField captionInline label={label}>
      <IskInput
        aria-label={label}
        placeholder={label}
        className={width}
        value={value}
        onChange={onChange}
      />
    </FilterField>
  );
}

function NumericFilterField({
  label,
  value,
  width,
  onChange,
}: {
  label: string;
  value: string;
  width: string;
  onChange: (value: string) => void;
}) {
  return (
    <FilterField captionInline label={label}>
      <TextInput
        type="number"
        inputMode="numeric"
        min={0}
        aria-label={label}
        placeholder={label}
        className={width}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </FilterField>
  );
}

function RoutePreferenceField({
  value,
  onChange,
}: {
  value: RoutePreferenceKind;
  onChange: (preference: RoutePreferenceKind) => void;
}) {
  const { t } = useTranslation();
  const label = t('contractSearch.routePreferenceLabel');
  return (
    <FilterField captionInline label={label}>
      <Select value={value} onValueChange={(next) => onChange(next as RoutePreferenceKind)}>
        <SelectTrigger aria-label={label} className="w-44">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {ROUTE_PREFERENCES.map((preference) => (
            <SelectItem key={preference} value={preference}>
              {t(ROUTE_PREFERENCE_LABEL_KEYS[preference])}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </FilterField>
  );
}

interface CourierFilterBarProps {
  filter: CourierUiFilter;
  onChange: (filter: CourierUiFilter) => void;
  currentSystemId: number | null;
  regionNames: ReadonlyMap<number, string>;
  spaceKinds: readonly SpaceKind[];
  preference: RoutePreferenceKind;
  onPreferenceChange: (preference: RoutePreferenceKind) => void;
  actions?: ReactNode;
  resultCount?: number;
}

export function CourierFilterBar({
  filter,
  onChange,
  currentSystemId,
  regionNames,
  spaceKinds,
  preference,
  onPreferenceChange,
  actions,
  resultCount,
}: CourierFilterBarProps) {
  const { t } = useTranslation();
  const fromSystemName = useSystemName(filter.fromSystemId);
  const toSystemName = useSystemName(filter.toSystemId);
  const spaceField = (draft: CourierUiFilter, setDraft: (next: CourierUiFilter) => void) =>
    spaceKinds.length > 0 && (
      <FilterField captionInline label={t('contractSearch.destinationSpaceLabel')} stretch={false}>
        <div
          role="group"
          aria-label={t('contractSearch.destinationSpaceLabel')}
          className="flex flex-nowrap items-center gap-2"
        >
          {spaceKinds.map((kind) => (
            <FilterChip
              key={kind}
              size="md"
              label={t(`common.spaceOption.${kind}`)}
              selected={draft.destinationSpace.includes(kind)}
              onToggle={() =>
                setDraft({
                  ...draft,
                  destinationSpace: draft.destinationSpace.includes(kind)
                    ? draft.destinationSpace.filter((existing) => existing !== kind)
                    : [...draft.destinationSpace, kind],
                })
              }
            />
          ))}
        </div>
      </FilterField>
    );
  return (
    <FilterBar
      value={filter}
      inline={spaceField}
      onChange={onChange}
      active={activeCourierFilters(filter, t, {
        fromSystemName,
        toSystemName,
        regionNames,
        spaceKinds,
      })}
      resultCount={resultCount}
      rowAlign="end"
      actions={actions}
      className="border-b border-line px-3 py-2"
      search={
        <SearchInput
          value={filter.routeQuery}
          onChange={(event) => onChange({ ...filter, routeQuery: event.target.value })}
          placeholder={t('contractSearch.courierSearchPlaceholder')}
          className="min-w-48 flex-1"
        />
      }
    >
      {(draft, setDraft, surface) => (
        <>
          <SystemField
            label={t('contractSearch.fromSystemLabel')}
            value={draft.fromSystemId}
            shownValue={draft.fromSystemId ?? currentSystemId}
            placeholder={t('contractSearch.currentSystem')}
            clearLabel={t('contractSearch.useCurrentSystem')}
            onChange={(fromSystemId) => setDraft({ ...draft, fromSystemId })}
          />
          <RangeField
            label={t('contractSearch.pickupRangeLabel')}
            value={draft.maxPickupJumps}
            defaultValue="any"
            onChange={(maxPickupJumps) => setDraft({ ...draft, maxPickupJumps })}
          />
          <SystemField
            label={t('contractSearch.toSystemLabel')}
            value={draft.toSystemId}
            shownValue={draft.toSystemId}
            placeholder={t('contractSearch.allSystems')}
            clearLabel={t('contractSearch.allSystems')}
            onChange={(toSystemId) =>
              setDraft({
                ...draft,
                toSystemId,
                maxDeliveryJumps: toSystemId === null ? 'system' : draft.maxDeliveryJumps,
              })
            }
          />
          {draft.toSystemId !== null && (
            <RangeField
              label={t('contractSearch.deliveryRangeLabel')}
              value={draft.maxDeliveryJumps}
              defaultValue="system"
              ranges={DELIVERY_RANGES}
              onChange={(range) => setDraft({ ...draft, maxDeliveryJumps: range as DeliveryRange })}
            />
          )}
          {surface === 'sheet' && spaceField(draft, setDraft)}
          <IskFilterField
            label={t('contractSearch.minRewardLabel')}
            value={draft.minReward}
            width="w-32"
            onChange={(minReward) => setDraft({ ...draft, minReward })}
          />
          <IskFilterField
            label={t('contractSearch.maxCollateralLabel')}
            value={draft.maxCollateral}
            width="w-32"
            onChange={(maxCollateral) => setDraft({ ...draft, maxCollateral })}
          />
          <NumericFilterField
            label={t('contractSearch.maxVolumeLabel')}
            value={draft.maxVolume}
            width="w-32"
            onChange={(maxVolume) => setDraft({ ...draft, maxVolume })}
          />
          <NumericFilterField
            label={t('contractSearch.minDaysLabel')}
            value={draft.minDays}
            width="w-24"
            onChange={(minDays) => setDraft({ ...draft, minDays })}
          />
          <RoutePreferenceField value={preference} onChange={onPreferenceChange} />
          <FilterField captionInline label={t('contractSearch.overRateLabel')}>
            <Select
              value={draft.overRate}
              onValueChange={(value) => setDraft({ ...draft, overRate: value as OverRateFilter })}
            >
              <SelectTrigger
                className="w-44"
                aria-label={t('contractSearch.overRateLabel')}
                active={draft.overRate !== 'all'}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {OVER_RATE_FILTERS.map((option) => (
                  <SelectItem key={option} value={option}>
                    {t(`contractSearch.overRate.${option}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FilterField>
          <FilterField
            label={t('contractSearch.hideUncompletableLabel')}
            stretch={false}
            hideCaption
          >
            <FilterChip
              size="md"
              label={t('contractSearch.hideUncompletableLabel')}
              tooltip={t('contractSearch.hideUncompletableTooltip')}
              selected={draft.hideUncompletable}
              onToggle={() => setDraft({ ...draft, hideUncompletable: !draft.hideUncompletable })}
            />
          </FilterField>
        </>
      )}
    </FilterBar>
  );
}
