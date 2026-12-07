import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { ActionTileTone } from '@/components/ui/ActionTile';
import * as Icon from '@/components/ui/icons';
import { MAX_STOPS } from '@/engine/route/tripPlan';
import type { MapSystem } from '@/engine/starMap/model';
import { useAvoidSystem } from '@/features/route/useAvoidSystem';
import { useJumpDriveRange } from './jumpDrive/jumpDriveStore';
import type { MapTrip } from './starMapContext';

export interface SystemAction {
  label: string;
  name: string;
  icon: ReactNode;
  tone: ActionTileTone;
  pressed: boolean;
  disabled: boolean;
  onClick: () => void;
}

export function useSystemActions(
  system: Pick<MapSystem, 'id' | 'name'>,
  trip: MapTrip
): {
  stop: SystemAction;
  start: SystemAction;
  avoid: SystemAction;
  jump: (SystemAction & { reason: string | null }) | null;
} {
  const { t } = useTranslation();
  const { setStops, setStart, fromId, stopRefs, stops } = trip;
  const { isAvoided, toggle: toggleAvoid } = useAvoidSystem(system.id);
  const { id, name } = system;
  const rangeOn = useJumpDriveRange((s) => s.originId !== null);
  const lit = useJumpDriveRange((s) => s.lit.has(id));
  const full = useJumpDriveRange((s) => s.hops.length >= MAX_STOPS);
  const jumpTo = useJumpDriveRange((s) => s.jumpTo);
  const isStart = fromId === id;
  const isStop = stops.includes(id);

  const stop: SystemAction = isStop
    ? {
        label: t('travel.starMap.panel.removeStop'),
        name: t('travel.starMap.panel.removeStopName', { system: name }),
        icon: <Icon.Decrease />,
        tone: 'primary',
        pressed: false,
        disabled: false,
        onClick: () => setStops(stopRefs.filter((s) => s.systemId !== id)),
      }
    : {
        label: t('travel.starMap.panel.addStop'),
        name: t('travel.starMap.panel.addStopName', { system: name }),
        icon: <Icon.AddToPlan />,
        tone: 'primary',
        pressed: false,
        disabled: isStart || stops.length >= MAX_STOPS,
        onClick: () => setStops([...stopRefs, { systemId: id, stationId: null }]),
      };
  const start: SystemAction = {
    label: t('travel.starMap.panel.setStart'),
    name: t('travel.starMap.panel.setStartName', { system: name }),
    icon: <Icon.Milestone />,
    tone: 'neutral',
    pressed: false,
    disabled: isStart,
    onClick: () => setStart(id),
  };
  const avoid: SystemAction = {
    label: t(isAvoided ? 'travel.starMap.panel.avoided' : 'travel.starMap.panel.avoid'),
    name: t('travel.starMap.panel.avoidName', { system: name }),
    icon: <Icon.Blocked />,
    tone: isAvoided ? 'danger' : 'neutral',
    pressed: isAvoided,
    disabled: !isAvoided && (isStart || isStop),
    onClick: toggleAvoid,
  };
  const reason = full
    ? t('travel.starMap.jumpDrive.jumpHereFull', { count: MAX_STOPS })
    : lit
      ? null
      : t('travel.starMap.jumpDrive.jumpHereUnlit');
  const jump = rangeOn
    ? {
        label: t('travel.starMap.jumpDrive.jumpHere'),
        name: t('travel.starMap.jumpDrive.jumpHereName', { system: name }),
        icon: <Icon.GoTo />,
        tone: 'neutral' as const,
        pressed: false,
        disabled: reason !== null,
        reason,
        onClick: () => jumpTo(id),
      }
    : null;
  return { stop, start, avoid, jump };
}
