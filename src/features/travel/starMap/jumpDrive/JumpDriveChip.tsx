import { useTranslation } from 'react-i18next';
import {
  Button,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui';
import { romanLevel } from '@/engine/projection';
import { JUMP_DRIVE_CLASSES, type JumpDriveClassId } from '@/engine/route/jumpDriveReach';
import type { Calibration } from './useJumpDriveSetup';

interface JumpDriveChipProps {
  originName: string;
  shipClass: JumpDriveClassId;
  onShipClass: (shipClass: JumpDriveClassId) => void;
  calibration: Calibration | null;
  rangeLy: number | null;
  count: number | null;
  failed: boolean;
  onRetry: () => void;
  onClear: () => void;
}

export function JumpDriveChip({
  originName,
  shipClass,
  onShipClass,
  calibration,
  rangeLy,
  count,
  failed,
  onRetry,
  onClear,
}: JumpDriveChipProps) {
  const { t } = useTranslation();
  return (
    <div className="absolute top-2 left-2 flex max-w-[calc(100%-7rem)] flex-wrap items-center gap-x-2 gap-y-1 rounded-xs border border-line bg-panel/90 px-2.5 py-1.5 text-sm md:max-w-[calc(100%-1rem)]">
      <span className="font-semibold">
        {t('travel.starMap.jumpDrive.from', { system: originName })}
      </span>
      <Select value={shipClass} onValueChange={(v) => onShipClass(v as JumpDriveClassId)}>
        <SelectTrigger
          aria-label={t('travel.starMap.jumpDrive.shipClass')}
          size="sm"
          className="w-48"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {JUMP_DRIVE_CLASSES.map((c) => (
            <SelectItem key={c.id} value={c.id}>
              {t(`travel.starMap.jumpDrive.class.${c.id}`)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {failed ? (
        <>
          <span className="text-text-dim">{t('travel.starMap.jumpDrive.failed')}</span>
          <Button size="sm" onClick={onRetry}>
            {t('common.retry')}
          </Button>
        </>
      ) : (
        <span className="text-text-dim tabular-nums">
          {rangeLy === null || count === null || calibration === null
            ? t('travel.starMap.jumpDrive.loading')
            : `${
                calibration.assumed
                  ? t('travel.starMap.jumpDrive.rangeAssumed', { ly: rangeLy.toFixed(1) })
                  : t('travel.starMap.jumpDrive.range', {
                      level: romanLevel(calibration.level),
                      ly: rangeLy.toFixed(1),
                    })
              } · ${t('travel.starMap.jumpDrive.systems', { count })}`}
        </span>
      )}
      <Button size="sm" onClick={onClear}>
        {t('travel.starMap.jumpDrive.clear')}
      </Button>
    </div>
  );
}
