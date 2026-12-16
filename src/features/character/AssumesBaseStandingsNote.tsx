import { useTranslation } from 'react-i18next';
import { GrantNote } from '@/app/GrantNote';
import { useVisitorMode } from '@/app/visitorMode';
import type { EsiEndpointId } from '@/esi/registry';

const STANDINGS_ENDPOINTS: readonly EsiEndpointId[] = ['getCharacterStandings'];

interface AssumesBaseStandingsNoteProps {
  hint: string;
  characterId?: number;
  characterName?: string;
  className?: string;
}

export function AssumesBaseStandingsNote(props: AssumesBaseStandingsNoteProps) {
  const { t } = useTranslation();
  const visitor = useVisitorMode();
  if (visitor) {
    return (
      <p className={props.className ?? 'text-xs text-text-dim'}>
        {t('industry.visitorAssumptions')}
      </p>
    );
  }
  return (
    <GrantNote
      {...props}
      endpoints={STANDINGS_ENDPOINTS}
      title={t('reauth.standingsAssumedTitle')}
    />
  );
}
