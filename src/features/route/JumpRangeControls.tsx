import { useTranslation } from 'react-i18next';
import {
  LiveNote,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui';
import { JUMP_RANGES, type JumpRange } from '@/engine/route/jumpRange';
import type { CurrentSystemState, JumpRangeStatus } from './currentSystem';
import { SolarSystemPicker } from './SolarSystemPicker';
import { UseGameLocationButton } from './UseGameLocationButton';
import { useSystemName } from './useSolarSystems';

interface JumpRangeSelectProps {
  value: JumpRange;
  onChange: (next: JumpRange) => void;
  className?: string;
  anyLabel?: string;
  active?: boolean;
  label?: string;
  systemLabel?: string;
  ranges?: readonly JumpRange[];
}

export function JumpRangeSelect({
  value,
  onChange,
  className = 'w-40',
  anyLabel,
  active,
  label,
  systemLabel,
  ranges = JUMP_RANGES,
}: JumpRangeSelectProps) {
  const { t } = useTranslation();
  const optionText = (range: JumpRange) => {
    if (range === 'any' && anyLabel !== undefined) return anyLabel;
    if (range === 'system' && systemLabel !== undefined) return systemLabel;
    return t(`jumpRange.option.${range}`);
  };
  return (
    <Select value={value} onValueChange={(next) => onChange(next as JumpRange)}>
      <SelectTrigger
        aria-label={label ?? t('jumpRange.label')}
        className={className}
        active={active}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {ranges.map((range) => (
          <SelectItem key={range} value={range}>
            {optionText(range)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

interface CurrentSystemPickerProps {
  current: CurrentSystemState;
}

export function CurrentSystemPicker({ current }: CurrentSystemPickerProps) {
  const { t } = useTranslation();
  const currentName = useSystemName(current.systemId);

  const label =
    current.systemId === null
      ? t('jumpRange.fromUnknown')
      : t('jumpRange.from', { system: currentName ?? '…' });

  return (
    <SolarSystemPicker
      value={current.systemId}
      onChange={(systemId) => current.pick(systemId)}
      disabled={!current.loaded}
      ariaLabel={t('jumpRange.changeSystem', { current: label })}
      triggerLabel={
        <>
          {label}
          {current.source === 'picked' && (
            <span className="text-text-dim">{t('jumpRange.pickedSuffix')}</span>
          )}
        </>
      }
      hint={
        current.visitor
          ? t('jumpRange.visitorHint')
          : current.source === 'picked'
            ? t('jumpRange.pickedHint')
            : current.source === 'game'
              ? t('jumpRange.gameHint')
              : t('jumpRange.noGameHint')
      }
      footer={(close) =>
        current.source === 'picked' &&
        !current.visitor && <UseGameLocationButton onReset={current.clearPick} close={close} />
      }
    />
  );
}

export function JumpRangeNote({ status }: { status: JumpRangeStatus }) {
  const { t } = useTranslation();
  if (status !== 'no-origin' && status !== 'unknown') return null;
  return (
    <LiveNote className="text-text-dim">
      {t(status === 'no-origin' ? 'jumpRange.noOrigin' : 'jumpRange.graphUnavailable')}
    </LiveNote>
  );
}
