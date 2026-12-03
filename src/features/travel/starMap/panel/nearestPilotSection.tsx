import { useCallback } from 'react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { CharacterLink } from '@/features/entities/EntityLink';
import { useCharacterNames } from '@/features/character/useCharacters';
import { useSharedJumpBasis } from '@/features/route/jumpBasis';
import { MINUTE_MS } from '@/lib/age';
import { countdownLead } from '@/lib/duration';
import { idSetKey } from '@/lib/idSetKey';
import { useTicker } from '@/lib/ticker';
import { useWindowedLoad } from '@/lib/useAsyncLoad';
import { loadNearestPilot, type NearestPilotLine } from './nearestPilotData';
import type { PanelSectionProps } from './types';

export const order = 22;

function detail(best: NearestPilotLine, now: number, t: TFunction): string {
  const jumps =
    best.jumps === 0
      ? t('travel.starMap.panel.here')
      : t('travel.starMap.nearest.jumps', { count: best.jumps });
  if (best.kind === 'character') return jumps;
  const wait = best.readyAt === null ? 0 : (best.readyAt - now) / 1000;
  return t('travel.starMap.panel.viaClone', {
    system: best.systemName ?? '—',
    jumps,
    ready:
      wait > 0
        ? t('travel.starMap.panel.cloneReadyIn', { time: countdownLead(wait) })
        : t('travel.starMap.panel.cloneReady'),
  });
}

export default function NearestPilotSection({ system }: PanelSectionProps) {
  const { t } = useTranslation();
  const names = useCharacterNames();
  const basis = useSharedJumpBasis();
  const now = useTicker(MINUTE_MS);
  const idsKey = idSetKey(names.keys());
  const { rules, network } = basis;
  const loader = useCallback(
    () => loadNearestPilot(system.id, idsKey.split(',').map(Number), { rules, network }),
    [system.id, idsKey, rules, network]
  );
  const key = basis.hydrated && idsKey !== '' ? `${system.id}|${basis.key}|${idsKey}` : null;
  const best = useWindowedLoad(key, loader, MINUTE_MS).data;
  if (!best) return null;
  return (
    <p className="text-sm">
      <span className="text-text-dim">{t('travel.starMap.panel.nearestPilot')}</span>{' '}
      <CharacterLink id={best.characterId}>{names.get(best.characterId) ?? '—'}</CharacterLink>
      {' · '}
      {detail(best, now, t)}
    </p>
  );
}
