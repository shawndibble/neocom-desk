import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { OutcomeNote } from '@/components/OutcomeNote';
import { ActionTile } from '@/components/ui/ActionTile';
import * as Icon from '@/components/ui/icons';
import { MAX_STOPS } from '@/engine/route/tripPlan';
import {
  addAvoidedSystem,
  removeAvoidedSystem,
  useAvoidedSystems,
} from '@/features/route/avoidedSystems';
import { useAvoidedSystemsEnabled } from '@/features/route/routeRules';
import { useSetDestination } from '../../useSetDestination';
import { useTripParams } from '../../useTripRoute';
import type { PanelSectionProps } from './types';

export const order = 10;

function Actions({ system }: PanelSectionProps) {
  const { t } = useTranslation();
  const { setParams, fromId, stopRefs, stops } = useTripParams();
  const avoided = useAvoidedSystems((s) => s.value);
  const setAvoided = useAvoidedSystems((s) => s.setValue);
  const avoidOn = useAvoidedSystemsEnabled((s) => s.value);
  const setAvoidOn = useAvoidedSystemsEnabled((s) => s.setValue);
  const waypoint = useSetDestination(system.id, system.name);
  const reasonId = useId();
  const id = system.id;
  const name = system.name;
  const isStart = fromId === id;
  const isStop = stops.includes(id);
  const isAvoided = avoidOn && avoided.includes(id);
  const withoutThis = stopRefs.filter((stop) => stop.systemId !== id);
  const setStops = (next: typeof stopRefs) =>
    setParams({ stops: next, to: null, ...(stops.length > 0 ? { pin: [] } : {}) }, { push: true });

  const toggleAvoid = () => {
    if (isAvoided) {
      void setAvoided(removeAvoidedSystem(avoided, id));
      return;
    }
    void setAvoided(addAvoidedSystem(avoided, id));
    if (!avoidOn) void setAvoidOn(true);
  };

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-4 gap-2">
        {isStop ? (
          <ActionTile
            tone="primary"
            icon={<Icon.Decrease />}
            label={t('travel.starMap.panel.removeStop')}
            name={t('travel.starMap.panel.removeStopName', { system: name })}
            onClick={() => setStops(withoutThis)}
          />
        ) : (
          <ActionTile
            tone="primary"
            icon={<Icon.AddToPlan />}
            label={t('travel.starMap.panel.addStop')}
            name={t('travel.starMap.panel.addStopName', { system: name })}
            disabled={isStart || stops.length >= MAX_STOPS}
            onClick={() => setStops([...stopRefs, { systemId: id, stationId: null }])}
          />
        )}
        <ActionTile
          icon={<Icon.Milestone />}
          label={t('travel.starMap.panel.setStart')}
          name={t('travel.starMap.panel.setStartName', { system: name })}
          disabled={isStart}
          onClick={() =>
            setParams(
              { from: id, pin: [], ...(isStop ? { stops: withoutThis, to: null } : {}) },
              { push: true }
            )
          }
        />
        <ActionTile
          icon={<Icon.Location />}
          label={t('travel.starMap.panel.waypoint')}
          name={t('travel.starMap.panel.waypointName', { system: name })}
          disabled={waypoint.blockedReason !== null || waypoint.sending}
          describedBy={waypoint.blockedReason !== null ? reasonId : undefined}
          onClick={waypoint.send}
        />
        <ActionTile
          tone={isAvoided ? 'danger' : 'neutral'}
          icon={<Icon.Blocked />}
          label={t(isAvoided ? 'travel.starMap.panel.avoided' : 'travel.starMap.panel.avoid')}
          name={t('travel.starMap.panel.avoidName', { system: name })}
          pressed={isAvoided}
          disabled={!isAvoided && (isStart || isStop)}
          onClick={toggleAvoid}
        />
      </div>
      {waypoint.blockedReason !== null && (
        <p id={reasonId} className="text-xs text-text-dim">
          {waypoint.blockedReason}
        </p>
      )}
      <OutcomeNote outcome={waypoint.outcome} as="p" />
    </div>
  );
}

export default function ActionsSection(props: PanelSectionProps) {
  return <Actions key={props.system.id} {...props} />;
}
