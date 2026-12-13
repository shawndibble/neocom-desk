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
  withEvery = true,
}: {
  locationId: number;
  placeName: string;
  mode?: 'set' | 'add';
  withViewRoute?: boolean;
  withEvery?: boolean;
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
    everyGrantGroups,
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
  const single = (
    <MenuItem aria-disabled={sending || undefined} onSelect={choice(send)}>
      {content}
    </MenuItem>
  );
  if (add) return single;
  if (!withEvery) {
    return (
      <>
        {single}
        {showViewRoute && <ViewRouteMenuItem locationId={locationId} />}
      </>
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
            <>
              <DisabledMenuItem reason={everyBlockedReason}>
                {t('travel.waypoints.everyItem')}
              </DisabledMenuItem>
              {everyGrantGroups.length > 0 && <GrantMissingMenuItem groups={everyGrantGroups} />}
            </>
          )}
        </MenuSubContent>
      </MenuSub>
      {showViewRoute && <ViewRouteMenuItem locationId={locationId} />}
    </>
  );
}
