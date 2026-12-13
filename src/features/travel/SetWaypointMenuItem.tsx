import { useTranslation } from 'react-i18next';
import { GrantMissingMenuItem } from '@/app/GrantMissingLink';
import {
  DisabledMenuItem,
  MenuItem,
  MenuSub,
  MenuSubContent,
  MenuSubTrigger,
} from '@/components/ui';
import { useSetDestination } from './useSetDestination';
import { ViewRouteMenuItem } from './ViewRouteMenuItem';

export function SetWaypointMenuItem({
  locationId,
  placeName,
  mode = 'set',
  withViewRoute = true,
}: {
  locationId: number;
  placeName: string;
  mode?: 'set' | 'add';
  withViewRoute?: boolean;
}) {
  const { t } = useTranslation();
  const {
    blockedReason,
    offline,
    missingGroups,
    sending,
    outcome,
    hasDestination,
    send,
    sendEvery,
    everyBlockedReason,
  } = useSetDestination(locationId, placeName, mode === 'set');
  const add = mode === 'add';
  const showViewRoute = !add && withViewRoute;
  const labelKey = add
    ? 'travel.waypoints.addMenuItem'
    : hasDestination
      ? 'travel.waypoints.replaceMenuItem'
      : 'travel.waypoints.menuItem';
  const label = t(labelKey);
  const content = sending ? (
    t(add ? 'travel.waypoints.addMenuSending' : 'travel.waypoints.menuSending')
  ) : outcome ? (
    <span role={outcome.tone} className={outcome.tone === 'alert' ? 'text-danger' : 'text-success'}>
      {outcome.text}
    </span>
  ) : (
    label
  );

  if (add && !hasDestination) return null;
  if (blockedReason !== null) {
    return (
      <>
        <DisabledMenuItem
          reason={
            missingGroups.length > 0
              ? t('permissions.grantMissing')
              : offline
                ? t('common.needsConnection')
                : t('travel.waypoints.needCharacter')
          }
        >
          {offline ? content : label}
        </DisabledMenuItem>
        {showViewRoute && <ViewRouteMenuItem locationId={locationId} />}
        {missingGroups.length > 0 && <GrantMissingMenuItem groups={missingGroups} />}
      </>
    );
  }
  const choice = (run: () => void) => (event: Event) => {
    event.preventDefault();
    if (!sending) run();
  };
  if (add) {
    return (
      <MenuItem aria-disabled={sending || undefined} onSelect={choice(send)}>
        {content}
      </MenuItem>
    );
  }
  return (
    <>
      <MenuSub>
        <MenuSubTrigger>{content}</MenuSubTrigger>
        <MenuSubContent>
          <MenuItem aria-disabled={sending || undefined} onSelect={choice(send)}>
            {t('travel.waypoints.destinationItem')}
          </MenuItem>
          {everyBlockedReason === null ? (
            <MenuItem aria-disabled={sending || undefined} onSelect={choice(sendEvery)}>
              {t('travel.waypoints.everyItem')}
            </MenuItem>
          ) : (
            <DisabledMenuItem reason={t('permissions.grantMissing')}>
              {t('travel.waypoints.everyItem')}
            </DisabledMenuItem>
          )}
        </MenuSubContent>
      </MenuSub>
      {showViewRoute && <ViewRouteMenuItem locationId={locationId} />}
    </>
  );
}
