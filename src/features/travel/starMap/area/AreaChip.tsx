import { useTranslation } from 'react-i18next';
import {
  Button,
  IconButton,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { AREA_RADII } from '@/engine/starMap/markedArea';
import { useIsPhone } from '@/lib/useIsPhone';

interface AreaChipProps {
  centreName: string;
  count: number;
  radius: number;
  onRadius: (radius: number) => void;
  onClear: () => void;
}

export function AreaChip({ centreName, count, radius, onRadius, onClear }: AreaChipProps) {
  const { t } = useTranslation();
  const isPhone = useIsPhone();
  return (
    <div className="absolute bottom-2 left-2 flex max-w-[calc(100%-7.5rem)] flex-wrap items-center gap-x-2 gap-y-1 rounded-xs border border-line bg-panel px-2.5 py-1.5 text-sm">
      <span className="min-w-0 truncate font-semibold">
        {t('travel.starMap.area.title', { system: centreName })}
        <span className="font-normal text-text-dim tabular-nums">
          {' · '}
          {t('travel.starMap.area.systems', { count })}
        </span>
      </span>
      <Select value={String(radius)} onValueChange={(v) => onRadius(Number(v))}>
        <SelectTrigger aria-label={t('travel.starMap.area.radius')} size="sm" className="w-28">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {AREA_RADII.map((r) => (
            <SelectItem key={r} value={String(r)}>
              {t('travel.starMap.area.radiusValue', { count: r })}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {isPhone ? (
        <IconButton
          size="sm"
          icon={<Icon.Close />}
          label={t('travel.starMap.area.clear')}
          onClick={onClear}
        />
      ) : (
        <Button size="sm" onClick={onClear}>
          {t('travel.starMap.area.clear')}
        </Button>
      )}
    </div>
  );
}
