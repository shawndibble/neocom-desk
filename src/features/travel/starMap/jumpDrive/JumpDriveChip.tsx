import type { ReactNode } from 'react';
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
import { romanLevel } from '@/engine/projection';
import { JUMP_DRIVE_CLASSES, type JumpDriveClassId } from '@/engine/route/jumpDriveReach';
import { fixed1 } from '@/lib/fixedFormat';
import { useIsPhone } from '@/lib/useIsPhone';
import type { Calibration, JumpDriveChoice } from './useJumpDriveSetup';

interface JumpDriveChipProps {
  originName: string;
  shipClass: JumpDriveChoice;
  hullName: string | null;
  onShipClass: (shipClass: JumpDriveClassId | null) => void;
  calibration: Calibration | null;
  rangeLy: number | null;
  count: number | null;
  failed: boolean;
  onRetry: () => void;
  onClear: () => void;
  children?: ReactNode;
}

export function JumpDriveChip({
  originName,
  shipClass,
  hullName,
  onShipClass,
  calibration,
  rangeLy,
  count,
  failed,
  onRetry,
  onClear,
  children,
}: JumpDriveChipProps) {
  const { t } = useTranslation();
  const isPhone = useIsPhone();
  const ready = !failed && rangeLy !== null && count !== null && calibration !== null;
  const systems = ready ? t('travel.starMap.jumpDrive.systems', { count }) : '';
  const shortStatus = failed
    ? t('travel.starMap.jumpDrive.failed')
    : ready
      ? `${t('travel.starMap.jumpDrive.rangeShort', { ly: fixed1(rangeLy) })} · ${systems}`
      : t('travel.starMap.jumpDrive.loading');
  return (
    <div className="absolute top-2 left-2 flex max-w-[calc(100%-7.5rem)] flex-wrap items-center gap-x-2 gap-y-1 rounded-xs border border-line bg-panel/90 px-2.5 py-1.5 text-sm md:max-w-[calc(100%-1rem)]">
      <span className="min-w-0 basis-full truncate font-semibold sm:basis-auto">
        <span className="sm:hidden">
          {t('travel.starMap.jumpDrive.fromShort', { system: originName })}
          <span className="font-normal text-text-dim tabular-nums"> · {shortStatus}</span>
        </span>
        <span className="hidden sm:inline">
          {t('travel.starMap.jumpDrive.from', { system: originName })}
        </span>
      </span>
      <Select
        value={shipClass}
        onValueChange={(v) => onShipClass(v === 'hull' ? null : (v as JumpDriveClassId))}
      >
        <SelectTrigger
          aria-label={t('travel.starMap.jumpDrive.shipClass')}
          size="sm"
          className="w-40 sm:w-48"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {hullName !== null && (
            <SelectItem value="hull">
              {t('travel.starMap.jumpDrive.yourShip', { ship: hullName })}
            </SelectItem>
          )}
          {JUMP_DRIVE_CLASSES.map((c) => (
            <SelectItem key={c.id} value={c.id}>
              {t(`travel.starMap.jumpDrive.class.${c.id}`)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {failed ? (
        <>
          <span className="hidden text-text-dim sm:inline">
            {t('travel.starMap.jumpDrive.failed')}
          </span>
          <Button size="sm" onClick={onRetry}>
            {t('common.retry')}
          </Button>
        </>
      ) : (
        <span className="hidden text-text-dim tabular-nums sm:inline">
          {ready
            ? `${
                calibration.assumed
                  ? t('travel.starMap.jumpDrive.rangeAssumed', { ly: fixed1(rangeLy) })
                  : t('travel.starMap.jumpDrive.range', {
                      level: romanLevel(calibration.level),
                      ly: fixed1(rangeLy),
                    })
              } · ${systems}`
            : t('travel.starMap.jumpDrive.loading')}
        </span>
      )}
      {isPhone ? (
        <IconButton
          size="sm"
          icon={<Icon.Close />}
          label={t('travel.starMap.jumpDrive.clear')}
          onClick={onClear}
        />
      ) : (
        <Button size="sm" onClick={onClear}>
          {t('travel.starMap.jumpDrive.clear')}
        </Button>
      )}
      {children}
    </div>
  );
}
