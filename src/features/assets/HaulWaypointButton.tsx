import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { GrantMissingLink } from '@/app/GrantMissingLink';
import { useCharacterLacksEndpoints } from '@/app/useGrantedScopes';
import { OutcomeNote, type Outcome } from '@/components/OutcomeNote';
import { permissionsForEndpoints, type EsiEndpointId } from '@/esi/registry';
import { useEveryStep } from '@/features/travel/useEveryStep';
import { WaypointSplitButton } from '@/features/travel/WaypointSplitButton';
import { setWaypointsInGame } from '@/features/travel/sendWaypoints';
import { waypointFailureText } from '@/features/travel/waypointFailureText';
import { useOnline } from '@/stores/network';

const ENDPOINTS: readonly EsiEndpointId[] = ['postAutopilotWaypoint'];

export function HaulWaypointButton({
  characterId,
  ids,
  label,
  doneLabel,
  ariaLabel,
  optionsLabel,
  variant = 'ghost',
}: {
  characterId: number;
  ids: readonly number[];
  label: string;
  doneLabel: string;
  ariaLabel?: string;
  optionsLabel?: string;
  variant?: 'ghost' | 'primary';
}) {
  const { t } = useTranslation();
  const lacksScope = useCharacterLacksEndpoints(characterId, ENDPOINTS);
  const online = useOnline();
  const every = useEveryStep(characterId);
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  const blockedReason =
    ids.length === 0
      ? t('travel.waypoints.nothingToSet')
      : lacksScope
        ? t('permissions.grantMissing')
        : !online
          ? t('common.needsConnection')
          : null;

  const everyReason = ids.length === 0 ? t('travel.waypoints.nothingToSet') : every.reason;

  async function sendEvery() {
    setSending(true);
    setOutcome(null);
    try {
      setOutcome(await every.send(ids));
    } finally {
      setSending(false);
    }
  }

  async function send() {
    setSending(true);
    setOutcome(null);
    every.clear();
    try {
      const result = await setWaypointsInGame(characterId, ids);
      setDone(result.ok);
      if (result.ok) return;
      const text = waypointFailureText(t, result, ids.length);
      setOutcome({
        tone: 'alert',
        text: text ?? <GrantMissingLink groups={permissionsForEndpoints(ENDPOINTS)} />,
      });
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <WaypointSplitButton
        tooltip={blockedReason}
        everyReason={everyReason}
        grantGroups={every.grantGroups}
        optionsLabel={optionsLabel}
        onEvery={() => void sendEvery()}
        variant={variant}
        aria-label={ariaLabel}
        aria-disabled={blockedReason !== null || undefined}
        loading={sending}
        onClick={() => {
          if (blockedReason === null) void send();
        }}
      >
        {sending ? t('assets.movePlan.haul.waypointSending') : done ? doneLabel : label}
      </WaypointSplitButton>
      <OutcomeNote outcome={outcome} as="p" />
    </div>
  );
}
