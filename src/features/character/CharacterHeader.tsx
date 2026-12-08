import type { ReactNode } from 'react';
import { AlertsBell } from '@/components/ui';
import { CharacterIdentity, CharacterPortrait } from './CharacterIdentity';
import { useCharacterIdentity } from './useCharacterIdentity';

interface CharacterHeaderProps {
  characterId: number;
  overview?: boolean;
  aside?: ReactNode;
  actions?: ReactNode;
}

export function CharacterHeader({
  characterId,
  overview = false,
  aside,
  actions,
}: CharacterHeaderProps) {
  const identity = useCharacterIdentity(characterId);

  return (
    <header className="flex flex-wrap items-start gap-x-3 gap-y-2">
      <div className="flex min-w-0 flex-1 basis-0 items-start gap-3">
        <CharacterPortrait characterId={characterId} name={identity.name} />
        <div className="min-w-0 flex-1">
          <CharacterIdentity characterId={characterId} identity={identity} aside={aside} />
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1 md:gap-2">
        {actions}
        <AlertsBell showWhenEmpty={overview ? true : undefined} />
      </div>
    </header>
  );
}
