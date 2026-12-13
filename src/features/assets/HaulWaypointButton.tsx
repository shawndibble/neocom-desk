import { useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { GrantMissingLink } from '@/app/GrantMissingLink';
import { useCharacterLacksEndpoints } from '@/app/useGrantedScopes';
import { Tooltip } from '@/components/ui';
import { permissionsForEndpoints, type EsiEndpointId } from '@/esi/registry';
import { LOCATION_ENDPOINTS, sendEveryStep, type PendingParts } from '@/features/travel/everyStep';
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
  const lacksLocation = useCharacterLacksEndpoints(characterId, LOCATION_ENDPOINTS);
  const online = useOnline();
  const pending = useRef<PendingParts | null>(null);
  const [everyNote, setEveryNote] = useState<ReactNode>(null);
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);
  const [alert, setAlert] = useState<ReactNode>(null);

  const blockedReason =
    ids.length === 0
      ? t('travel.waypoints.nothingToSet')
      : lacksScope
        ? t('permissions.grantMissing')
        : !online
          ? t('common.needsConnection')
          : null;

  const everyReason = blockedReason ?? (lacksLocation ? t('permissions.grantMissing') : null);

  async function sendEvery() {
    setSending(true);
    setAlert(null);
    setEveryNote(null);
    try {
      const sent = await sendEveryStep(
        characterId,
        ids,
        pending.current,
        t,
        (result, total) =>
          waypointFailureText(t, result, total) ?? (
            <GrantMissingLink groups={permissionsForEndpoints(ENDPOINTS)} />
          )
      );
      pending.current = sent.pending;
      if (sent.tone === 'alert') setAlert(sent.text);
      else setEveryNote(sent.text);
    } finally {
      setSending(false);
    }
  }

  async function send() {
    setSending(true);
    setAlert(null);
    setEveryNote(null);
    try {
      const result = await setWaypointsInGame(characterId, ids);
      setDone(result.ok);
      if (result.ok) return;
      const text = waypointFailureText(t, result, ids.length);
      setAlert(text ?? <GrantMissingLink groups={permissionsForEndpoints(ENDPOINTS)} />);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <Tooltip content={blockedReason}>
        <WaypointSplitButton
          everyReason={everyReason}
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
      </Tooltip>
      {everyNote && (
        <p role="status" className="m-0 text-xs text-success">
          {everyNote}
        </p>
      )}
      {alert && (
        <p role="alert" className="m-0 text-xs text-danger">
          {alert}
        </p>
      )}
    </div>
  );
}
