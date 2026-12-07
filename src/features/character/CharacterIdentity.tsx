import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { cx } from '@/lib/cx';
import { CharacterAvatar, PageHeaderTitleSlot, Tooltip } from '@/components/ui';
import { focusRingClassName } from '@/components/ui/controlStyles';
import { entityInfoNavigation } from '@/lib/entityInfo';
import type { useCharacterIdentity } from './useCharacterIdentity';

function useShowInfoNavigation(characterId: number) {
  const location = useLocation();
  return entityInfoNavigation(location, { kind: 'character', id: characterId });
}

export function CharacterPortrait({ characterId, name }: { characterId: number; name?: string }) {
  const { t } = useTranslation();
  const navigation = useShowInfoNavigation(characterId);
  return (
    <Link
      {...navigation}
      tabIndex={-1}
      aria-hidden="true"
      className={cx('shrink-0 rounded-xs', focusRingClassName)}
    >
      <CharacterAvatar
        characterId={characterId}
        size="lg"
        priority
        alt={t('characters.portraitAlt', { name: name ?? '' })}
      />
    </Link>
  );
}

interface CharacterIdentityProps {
  characterId: number;
  identity: ReturnType<typeof useCharacterIdentity>;
  aside?: ReactNode;
}

export function CharacterIdentity({ characterId, identity, aside }: CharacterIdentityProps) {
  const { t } = useTranslation();
  const { name, publicInfo } = identity;
  const navigation = useShowInfoNavigation(characterId);

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-3 has-[button]:mb-1">
        <h1
          tabIndex={-1}
          className="max-w-full min-w-0 text-lg leading-7 font-semibold tracking-wider uppercase focus:outline-none md:text-xl md:tracking-widest"
        >
          <Tooltip content={t('characters.showInfo')}>
            <Link
              {...navigation}
              className={cx(
                'block truncate rounded-xs underline decoration-transparent underline-offset-2 hover:decoration-current',
                focusRingClassName
              )}
            >
              {name ?? t('common.unknown')}
            </Link>
          </Tooltip>
        </h1>
        <PageHeaderTitleSlot />
        {aside}
      </div>
      <p className="truncate text-xs leading-[18px] text-text-dim">
        {publicInfo?.corporationName ?? t('common.unknown')}
      </p>
      {publicInfo?.allianceName && (
        <p className="truncate text-xs leading-[18px] text-text-dim">{publicInfo.allianceName}</p>
      )}
    </>
  );
}
