import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { ActionTileTone } from '@/components/ui/ActionTile';
import * as Icon from '@/components/ui/icons';
import { MAX_STOPS } from '@/engine/route/tripPlan';
import type { MapSystem } from '@/engine/starMap/model';
import {
  addAvoidedSystem,
  removeAvoidedSystem,
  useAvoidedSystems,
} from '@/features/route/avoidedSystems';
import { useAvoidedSystemsEnabled } from '@/features/route/routeRules';
import type { MapTrip } from '../starMapContext';

export interface SystemAction {
  label: string;
  name: string;
  menuLabel: string;
  icon: ReactNode;
  tone: ActionTileTone;
  pressed?: boolean;
  disabled: boolean;
  run: () => void;
}

export function useSystemActions(
  system: Pick<MapSystem, 'id' | 'name'>,
  trip: MapTrip
): { stop: SystemAction; start: SystemAction; avoid: SystemAction } {
  const { t } = useTranslation();
  const { setStops, setStart, fromId, stopRefs, stops } = trip;
  const avoided = useAvoidedSystems((s) => s.value);
  const setAvoided = useAvoidedSystems((s) => s.setValue);
  const avoidOn = useAvoidedSystemsEnabled((s) => s.value);
  const setAvoidOn = useAvoidedSystemsEnabled((s) => s.setValue);
  const { id, name } = system;
  const isStart = fromId === id;
  const isStop = stops.includes(id);
  const isAvoided = avoidOn && avoided.includes(id);

  const stop: SystemAction = isStop
    ? {
        label: t('travel.starMap.panel.removeStop'),
        name: t('travel.starMap.panel.removeStopName', { system: name }),
        menuLabel: t('travel.starMap.panel.removeStopName', { system: name }),
        icon: <Icon.Decrease />,
        tone: 'primary',
        disabled: false,
        run: () => setStops(stopRefs.filter((s) => s.systemId !== id)),
      }
    : {
        label: t('travel.starMap.panel.addStop'),
        name: t('travel.starMap.panel.addStopName', { system: name }),
        menuLabel: t('travel.starMap.panel.addStopName', { system: name }),
        icon: <Icon.AddToPlan />,
        tone: 'primary',
        disabled: isStart || stops.length >= MAX_STOPS,
        run: () => setStops([...stopRefs, { systemId: id, stationId: null }]),
      };
  const start: SystemAction = {
    label: t('travel.starMap.panel.setStart'),
    name: t('travel.starMap.panel.setStartName', { system: name }),
    menuLabel: t('travel.starMap.panel.setStartName', { system: name }),
    icon: <Icon.Milestone />,
    tone: 'neutral',
    disabled: isStart,
    run: () => setStart(id),
  };
  const avoid: SystemAction = {
    label: t(isAvoided ? 'travel.starMap.panel.avoided' : 'travel.starMap.panel.avoid'),
    name: t('travel.starMap.panel.avoidName', { system: name }),
    menuLabel: t(
      isAvoided ? 'travel.starMap.panel.stopAvoidingName' : 'travel.starMap.panel.avoidName',
      { system: name }
    ),
    icon: <Icon.Blocked />,
    tone: isAvoided ? 'danger' : 'neutral',
    pressed: isAvoided,
    disabled: !isAvoided && (isStart || isStop),
    run: () => {
      if (isAvoided) {
        void setAvoided(removeAvoidedSystem(avoided, id));
        return;
      }
      void setAvoided(addAvoidedSystem(avoided, id));
      if (!avoidOn) void setAvoidOn(true);
    },
  };
  return { stop, start, avoid };
}
