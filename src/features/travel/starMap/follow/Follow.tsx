import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Tooltip,
} from '@/components/ui';
import { HintText } from '@/components/ui/HintText';
import { followProgress } from '@/engine/starMap/follow';
import {
  GATE_KILL_RANGE_KM,
  GATE_KILL_WINDOW_MS,
  type GateKills,
} from '@/engine/starMap/gateKills';
import type { StarMapModel } from '@/engine/starMap/model';
import type { CharacterRecord } from '@/db';
import { disabledClassName } from '@/components/ui/controlStyles';
import { formatAge, MINUTE_MS } from '@/lib/age';
import type { Translate } from '@/lib/translate';
import { cx } from '@/lib/cx';
import { useWindowedLoad } from '@/lib/useAsyncLoad';
import { ROUTE_COLOR } from '../overlays/routeDrawing';
import type { OverlayFrame } from '../overlays/types';
import { useGateKills } from '../gateKills/useGateKills';
import { useJumpDriveRange } from '../jumpDrive/jumpDriveStore';
import { liveSystemId, type LocationHolds } from '../liveLocation';
import { useMapOverlay, useStarMap } from '../starMapContext';

export const FOLLOW_POLL_MS = 5_000;
const OFF = 'off';
const RING = 14;

export interface FollowSelectProps {
  characters: readonly CharacterRecord[];
  signedIn: boolean;
  value: number | null;
  onChange: (characterId: number | null) => void;
}

export function FollowSelect({ characters, signedIn, value, onChange }: FollowSelectProps) {
  const { t } = useTranslation();
  const label = t('travel.starMap.follow.label');
  const none = characters.length === 0;
  const trigger = (
    <SelectTrigger
      aria-label={label}
      aria-disabled={none || undefined}
      className={cx('w-36 sm:w-44', disabledClassName)}
    >
      <SelectValue />
    </SelectTrigger>
  );
  return (
    <label className="flex min-w-0 items-center gap-2 text-sm text-text-dim">
      <span className="shrink-0">{label}</span>
      <Select
        value={value === null ? OFF : String(value)}
        onValueChange={(v) => onChange(v === OFF ? null : Number(v))}
        {...(none ? { open: false } : {})}
      >
        {none ? (
          <Tooltip
            openOnTap
            content={t(
              signedIn ? 'travel.starMap.follow.noScope' : 'travel.starMap.follow.signedOut'
            )}
          >
            {trigger}
          </Tooltip>
        ) : (
          trigger
        )}
        <SelectContent>
          <SelectItem value={OFF}>{t('travel.starMap.follow.off')}</SelectItem>
          {characters.map((c) => (
            <SelectItem key={c.characterId} value={String(c.characterId)}>
              {c.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </label>
  );
}

function killLine(
  t: Translate,
  system: string,
  gates: readonly GateKills[] | null | undefined
): string {
  if (gates === undefined) return system;
  if (gates === null) return t('travel.starMap.follow.killsUnknown', { system });
  if (gates.length === 0) {
    return t('travel.starMap.follow.noKills', {
      system,
      minutes: GATE_KILL_WINDOW_MS / MINUTE_MS,
    });
  }
  const [top] = gates;
  const line = t('travel.starMap.follow.kills', {
    system,
    count: top.kills,
    km: GATE_KILL_RANGE_KM,
    gate: top.destinationName,
    age: formatAge(top.newestAgeMs, t),
  });
  return gates.length > 1
    ? `${line}${t('travel.starMap.follow.moreGates', { count: gates.length - 1 })}`
    : line;
}

export interface FollowStripProps {
  character: CharacterRecord;
  model: StarMapModel;
  paused: boolean;
  onResume: () => void;
}

export function FollowStrip({ character, model, paused, onResume }: FollowStripProps) {
  const { t } = useTranslation();
  const { characterId, name } = character;
  const { trip, selectedId, flyTo } = useStarMap();
  const rangeOn = useJumpDriveRange((s) => s.originId !== null);
  const holds = useRef<LocationHolds>(new Map());
  const loader = useCallback(() => liveSystemId(characterId, holds.current), [characterId]);
  const systemId = useWindowedLoad(`follow:${characterId}`, loader, FOLLOW_POLL_MS).data ?? null;

  const inspecting = selectedId !== null;
  const follow = useEffectEvent((id: number) => flyTo(id));
  useEffect(() => {
    if (!paused && !inspecting && systemId !== null) follow(systemId);
  }, [systemId, paused, inspecting]);

  const rows = trip?.rows ?? null;
  const stopIndexes = trip?.stopIndexes ?? null;
  const [last, setLast] = useState({ rows, index: 0 });
  const after = last.rows === rows ? last.index : 0;
  const progress =
    rows && stopIndexes && systemId !== null
      ? followProgress(rows, stopIndexes, systemId, after)
      : null;
  if (progress && (last.rows !== rows || progress.index !== last.index)) {
    setLast({ rows, index: progress.index });
  }
  const nextIds = progress?.next ?? [];
  const bySystem = useGateKills(nextIds, model);

  const frame = useMemo<OverlayFrame | null>(
    () =>
      systemId === null
        ? null
        : {
            id: 'follow',
            order: 85,
            labelIds: [systemId],
            draw: ({ ctx, toScreen }) => {
              const at = toScreen(systemId);
              if (!at) return;
              ctx.strokeStyle = ROUTE_COLOR;
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.arc(at.x, at.y, RING, 0, Math.PI * 2);
              ctx.stroke();
            },
          },
    [systemId]
  );
  useMapOverlay(frame);

  if (rangeOn) return null;
  const systemName = (id: number) => model.byId.get(id)?.name ?? String(id);
  const headline =
    systemId === null
      ? t('travel.starMap.follow.following', { name })
      : !rows
        ? t('travel.starMap.follow.atSystem', { name, system: systemName(systemId) })
        : progress
          ? t('travel.starMap.follow.progress', {
              name,
              stop: progress.stop,
              stops: progress.stops,
              count: progress.jumpsLeft,
            })
          : t('travel.starMap.follow.offRoute', { name });

  return (
    <div className="absolute top-2 left-2 max-w-[calc(100%-7rem)] space-y-0.5 rounded-xs border border-line bg-panel/90 px-2.5 py-1.5 text-sm sm:max-w-md">
      <div className="flex items-center gap-2">
        <p role="status" className="min-w-0 truncate font-medium text-text">
          {headline}
        </p>
        {paused && (
          <Button size="sm" className="shrink-0" onClick={onResume}>
            {t('travel.starMap.follow.resume')}
          </Button>
        )}
      </div>
      {nextIds.length > 0 && (
        <ul aria-label={t('travel.starMap.follow.next')} className="text-text-dim">
          {nextIds.map((id) => {
            const line = killLine(t, systemName(id), bySystem === null ? null : bySystem?.get(id));
            return (
              <li key={id} className="truncate">
                <HintText content={line} onlyWhenTruncated>
                  {line}
                </HintText>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
