import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { CharacterLink } from '@/features/entities/EntityLink';
import { useCharacterNames } from '@/features/character/useCharacters';
import { MINUTE_MS } from '@/lib/age';
import { countdownLead } from '@/lib/duration';
import { useTicker } from '@/lib/ticker';
import type { NearestPilotLine } from './nearestPilotData';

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

export function NearestPilotRow({ best }: { best: NearestPilotLine }) {
  const { t } = useTranslation();
  const names = useCharacterNames();
  const now = useTicker(MINUTE_MS);
  return (
    <p className="text-sm">
      <span className="text-text-dim">{t('travel.starMap.panel.nearestPilot')}</span>{' '}
      <CharacterLink id={best.characterId}>{names.get(best.characterId) ?? '—'}</CharacterLink>
      {' · '}
      {detail(best, now, t)}
    </p>
  );
}
