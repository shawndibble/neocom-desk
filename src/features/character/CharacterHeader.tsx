import { formatCount } from '@/lib/formatCount';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertsBell, StatChip, StatChips } from '@/components/ui';
import { CharacterIdentity, CharacterPortrait } from './CharacterIdentity';
import { useCharacterIdentity } from './useCharacterIdentity';

interface CharacterHeaderProps {
  characterId: number;
  totalSp?: number | null;
  unallocatedSp?: number | null;
  overview?: boolean;
  aside?: ReactNode;
  actions?: ReactNode;
}

export function CharacterHeader({
  characterId,
  totalSp,
  unallocatedSp,
  overview = false,
  aside,
  actions,
}: CharacterHeaderProps) {
  const { t } = useTranslation();
  const identity = useCharacterIdentity(characterId);

  const sp = (value: number | null | undefined): string =>
    value == null ? t('common.unknown') : formatCount(value);
  const showSp = totalSp !== undefined || unallocatedSp !== undefined;

  return (
    <header className="flex flex-wrap items-start gap-x-3 gap-y-2">
      <div className="order-1 flex min-w-0 flex-1 basis-0 items-start gap-3">
        <CharacterPortrait characterId={characterId} name={identity.name} />
        <div className="min-w-0 flex-1">
          <CharacterIdentity characterId={characterId} identity={identity} aside={aside} />
        </div>
      </div>
      <div className="order-2 flex shrink-0 items-center gap-1 md:order-3 md:gap-2">
        {actions}
        <AlertsBell showWhenEmpty={overview ? true : undefined} />
      </div>
      {showSp && (
        <div className="order-3 max-md:basis-full md:order-2">
          <StatChips>
            <StatChip label={t('skills.totalSp')} value={sp(totalSp)} />
            <StatChip label={t('skills.unallocatedSp')} value={sp(unallocatedSp)} />
          </StatChips>
        </div>
      )}
    </header>
  );
}
