import { useVisitorMode } from '@/app/visitorMode';
import { VisitorSignInCard } from '@/app/VisitorSignInCard';
import { useCharacters } from '@/features/character/useCharacters';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { OutcomeNote, type Outcome } from '@/components/OutcomeNote';
import { useNavigate } from 'react-router-dom';
import { GrantMissingLink } from '@/app/GrantMissingLink';
import { grantMissingPath } from '@/app/grantMissingPath';
import { beginGrant } from '@/app/grantAction';
import { useCharacterIdsWithScopes, useCharacterLacksEndpoints } from '@/app/useGrantedScopes';
import {
  Button,
  NeedsConnection,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Tooltip,
} from '@/components/ui';
import {
  permissionsForEndpoints,
  requiredScopesForEndpoints,
  type EsiEndpointId,
} from '@/esi/registry';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { waypointParts, waypointSequence } from '@/engine/route/waypoints';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { useOnline } from '@/stores/network';
import { MESSAGE_MS } from '@/components/ui/useTimedToast';
import { useWaypointsDismissed } from './waypointsDismissed';
import { sendNextPart, type PendingParts } from './waypointStepper';
import { waypointFailureText } from './waypointFailureText';
import type { RouteSafetyLeg } from './useRouteSafety';
import { WaypointSplitButton } from './WaypointSplitButton';

const ENDPOINTS: readonly EsiEndpointId[] = ['postAutopilotWaypoint'];

export function SetWaypoints({
  legs,
  nameOf,
  children,
}: {
  legs: readonly RouteSafetyLeg[];
  nameOf: (systemId: number) => string;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const characters = useCharacters();
  const visitor = useVisitorMode();
  const activeId = useActiveCharacter((s) => (s.hydrated ? s.activeCharacterId : null));
  const [chosenId, setChosenId] = useState<number | null>(null);
  const characterId =
    chosenId !== null && characters.some((c) => c.characterId === chosenId) ? chosenId : activeId;
  const characterName = characters.find((c) => c.characterId === characterId)?.name;
  const lacksScope = useCharacterLacksEndpoints(characterId, ENDPOINTS);
  const online = useOnline();
  const dismissed = useWaypointsDismissed((state) => state.value);
  const setDismissed = useWaypointsDismissed((state) => state.setValue);
  useHydratedStore(useWaypointsDismissed);
  const holders = useCharacterIdsWithScopes(requiredScopesForEndpoints(ENDPOINTS));
  const hidden =
    dismissed &&
    characters.length > 0 &&
    (holders === undefined || holders.size === 0 || lacksScope);
  const [sending, setSending] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [progress, setProgress] = useState<PendingParts | null>(null);
  const { waypoints, cutOff } = waypointSequence(legs);
  const parts = waypointParts(waypoints);
  const key = `${characterId}:${waypoints.join(',')}`;
  const next = progress?.key === key ? progress.next : 0;

  const blockedReason =
    characterId === null
      ? t('travel.waypoints.needCharacter')
      : lacksScope
        ? t('permissions.grantMissing')
        : !online
          ? t('common.needsConnection')
          : null;

  async function send(id: number, everySystem = false) {
    const sequence = everySystem ? waypointSequence(legs, { everySystem }) : { waypoints, cutOff };
    const sendKey = `${id}:${sequence.waypoints.join(',')}`;
    setSending(true);
    setOutcome(null);
    try {
      const { cutOff } = sequence;
      const cutOffText = (group: 'nothing' | 'cutOff' | 'everyCutOff') =>
        cutOff &&
        t(`travel.waypoints.${group}.${cutOff.kind}`, {
          entrance: nameOf(cutOff.entrance),
          exit: nameOf(cutOff.exit),
        });
      if (sequence.waypoints.length === 0) {
        setOutcome({
          tone: 'status',
          text: cutOffText('nothing') ?? t('travel.waypoints.nothingToSet'),
        });
        return;
      }
      const sent = await sendNextPart(
        id,
        progress?.key === sendKey
          ? progress
          : {
              key: sendKey,
              parts: waypointParts(sequence.waypoints),
              next: 0,
              cutOff: sequence.cutOff,
            }
      );
      const { result, part } = sent;
      setProgress(sent.pending);
      if (!result.ok) {
        setOutcome({
          tone: 'alert',
          text: waypointFailureText(t, result, part.length) ?? (
            <GrantMissingLink groups={permissionsForEndpoints(ENDPOINTS)} />
          ),
        });
        return;
      }
      const last = sent.pending === null;
      setOutcome({
        tone: 'status',
        text: last
          ? (cutOffText(everySystem ? 'everyCutOff' : 'cutOff') ??
            t(everySystem ? 'travel.waypoints.everyDone' : 'travel.waypoints.done'))
          : t(everySystem ? 'travel.waypoints.everyPartSet' : 'travel.waypoints.partSet', {
              system: nameOf(part[part.length - 1]),
            }),
      });
    } finally {
      setSending(false);
    }
  }

  const label = sending
    ? t('travel.waypoints.sending')
    : parts.length > 1
      ? t('travel.waypoints.actionPart', { part: next + 1, total: parts.length })
      : t('travel.waypoints.action');
  const sendButton = (
    <WaypointSplitButton
      className="max-sm:flex-1"
      aria-disabled={blockedReason !== null || undefined}
      loading={sending}
      onClick={() => {
        if (blockedReason === null && characterId !== null) void send(characterId);
      }}
      everyReason={blockedReason}
      tooltip={lacksScope ? null : blockedReason}
      onEvery={() => {
        if (characterId !== null) void send(characterId, true);
      }}
    >
      {label}
    </WaypointSplitButton>
  );
  if (visitor) {
    return (
      <div className="space-y-2">
        {children}
        <VisitorSignInCard>{t('travel.waypoints.visitorSignIn')}</VisitorSignInCard>
      </div>
    );
  }
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        {children}
        {!hidden && (
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            {characters.length > 1 && characterId !== null && (
              <Select
                value={String(characterId)}
                onValueChange={(value) => {
                  setChosenId(Number(value));
                  setOutcome(null);
                }}
              >
                <SelectTrigger
                  size="sm"
                  aria-label={t('travel.waypoints.character')}
                  className="w-40"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {characters.map((character) => (
                    <SelectItem key={character.characterId} value={String(character.characterId)}>
                      {character.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            {sendButton}
          </div>
        )}
      </div>
      {blockedReason !== null && !lacksScope && !hidden && (
        <p className="text-text-dim sm:text-right">{blockedReason}</p>
      )}
      {lacksScope && characterId !== null && !hidden && (
        <div className="space-y-2 py-2">
          <p className="text-xs font-semibold tracking-widest text-warning uppercase">
            {t('travel.waypoints.grantTitle', { character: characterName ?? '' })}
          </p>
          <p className="text-xs text-text-dim">{t('travel.waypoints.grantHint')}</p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <NeedsConnection>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => void beginGrant(characterId, ENDPOINTS)}
              >
                {t('travel.waypoints.grantAction')}
              </Button>
            </NeedsConnection>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                void useActiveCharacter.getState().setActiveCharacter(characterId);
                navigate(grantMissingPath(permissionsForEndpoints(ENDPOINTS)));
              }}
            >
              {t('travel.waypoints.manageAction')}
            </Button>
            <Tooltip content={t('travel.waypoints.dismissHint')}>
              <Button variant="ghost" size="sm" onClick={() => void setDismissed(true)}>
                {t('travel.waypoints.dismissAction')}
              </Button>
            </Tooltip>
          </div>
        </div>
      )}
      <OutcomeNote outcome={outcome} durationMs={MESSAGE_MS} as="p" />
    </div>
  );
}
