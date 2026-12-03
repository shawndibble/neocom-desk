import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { OutcomeNote } from '@/components/OutcomeNote';
import { ActionTile } from '@/components/ui/ActionTile';
import * as Icon from '@/components/ui/icons';
import { useSetDestination } from '../../useSetDestination';
import { useSystemActions, type SystemAction } from './systemActions';
import type { PanelSectionProps } from './types';

export const order = 10;

function Tile({ action }: { action: SystemAction }) {
  return (
    <ActionTile
      tone={action.tone}
      icon={action.icon}
      label={action.label}
      name={action.name}
      pressed={action.pressed}
      disabled={action.disabled}
      onClick={action.run}
    />
  );
}

function Actions({ system, trip }: PanelSectionProps) {
  const { t } = useTranslation();
  const { stop, start, avoid } = useSystemActions(system, trip);
  const waypoint = useSetDestination(system.id, system.name);
  const reasonId = useId();

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-4 gap-2">
        <Tile action={stop} />
        <Tile action={start} />
        <ActionTile
          icon={<Icon.Location />}
          label={t('travel.starMap.panel.waypoint')}
          name={t('travel.starMap.panel.waypointName', { system: system.name })}
          disabled={waypoint.blockedReason !== null || waypoint.sending}
          describedBy={waypoint.blockedReason !== null ? reasonId : undefined}
          onClick={waypoint.send}
        />
        <Tile action={avoid} />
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
