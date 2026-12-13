import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { OutcomeNote } from '@/components/OutcomeNote';
import { useSetDestination } from '@/features/travel/useSetDestination';
import { WaypointSplitButton } from '@/features/travel/WaypointSplitButton';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { blockedButtonClassName, blockedReasonClassName } from './blockedActionStyles';

export function SurveyWaypointButton({ location }: { location: { id: number; name: string } }) {
  const { t } = useTranslation();
  const hintId = useId();
  const loggedOut = useActiveCharacter((s) => (s.hydrated ? s.activeCharacterId : null)) === null;
  const destination = useSetDestination(location.id, location.name);
  const { sending, outcome, send, sendEvery } = destination;
  const everyReason = loggedOut ? t('survey.info.needLogin') : destination.everyBlockedReason;
  const blockedReason = loggedOut ? t('survey.info.needLogin') : destination.blockedReason;
  return (
    <>
      <div className={blockedButtonClassName}>
        <WaypointSplitButton
          everyReason={everyReason}
          grantGroups={destination.everyGrantGroups}
          onEvery={sendEvery}
          aria-disabled={blockedReason !== null || undefined}
          aria-describedby={blockedReason !== null ? hintId : undefined}
          loading={sending}
          aria-label={t('survey.info.setWaypointTo', { placeName: location.name })}
          onClick={send}
        >
          {t('survey.info.setWaypoint')}
        </WaypointSplitButton>
        {blockedReason !== null && (
          <span id={hintId} className={blockedReasonClassName}>
            {blockedReason}
          </span>
        )}
      </div>
      <OutcomeNote outcome={outcome} className="w-full" />
    </>
  );
}
