import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { OutcomeNote } from '@/components/OutcomeNote';
import { ActionTile } from '@/components/ui/ActionTile';
import * as Icon from '@/components/ui/icons';
import { useSetDestination } from '../../useSetDestination';
import { useSystemActions } from '../systemActions';
import type { PanelSectionProps } from './types';

export const order = 10;

function Actions({ system, trip }: PanelSectionProps) {
  const { t } = useTranslation();
  const { stop, start, avoid, jump } = useSystemActions(system, trip);
  const waypoint = useSetDestination(system.id, system.name);
  const reasonId = useId();
  const jumpReasonId = useId();

  return (
    <div className="space-y-2">
      <div className={jump ? 'grid grid-cols-5 gap-1.5' : 'grid grid-cols-4 gap-2'}>
        <ActionTile {...stop} />
        <ActionTile {...start} />
        <ActionTile
          icon={<Icon.Location />}
          label={t('travel.starMap.panel.waypoint')}
          name={t('travel.starMap.panel.waypointName', { system: system.name })}
          disabled={waypoint.blockedReason !== null || waypoint.sending}
          describedBy={waypoint.blockedReason !== null ? reasonId : undefined}
          onClick={waypoint.send}
        />
        <ActionTile {...avoid} />
        {jump && (
          <ActionTile {...jump} describedBy={jump.reason !== null ? jumpReasonId : undefined} />
        )}
      </div>
      {jump?.reason && (
        <p id={jumpReasonId} className="text-xs text-text-dim">
          {jump.reason}
        </p>
      )}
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
