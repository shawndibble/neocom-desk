import { useTranslation } from 'react-i18next';
import { focusRingClassName } from '@/components/ui/controlStyles';
import { CharacterAvatar, Popover, PopoverContent, PopoverTrigger, Tooltip } from '@/components/ui';
import type { HolderCount } from '@/engine/stockTargets/onHand';
import { formatNumber } from '@/lib/numberLocale';

function HolderPortrait({ characterId }: { characterId: number }) {
  return (
    <span className="inline-flex shrink-0 align-middle [&>img]:size-4">
      <CharacterAvatar characterId={characterId} size="sm" loading="lazy" />
    </span>
  );
}

export function StockHolders({
  total,
  holders,
  heading,
  nameOf,
}: {
  total: number;
  holders: readonly HolderCount[];
  heading: string;
  nameOf: (characterId: number) => string;
}) {
  const { t } = useTranslation();
  if (holders.length === 0) return <>{formatNumber(total)}</>;
  return (
    <span className="inline-flex items-center justify-end gap-1.5 whitespace-nowrap">
      {formatNumber(total)}
      {holders.length === 1 ? (
        <Tooltip content={nameOf(holders[0].characterId)}>
          <span
            tabIndex={0}
            className={`inline-flex rounded-xs ${focusRingClassName}`}
            onClick={(e) => e.stopPropagation()}
          >
            <HolderPortrait characterId={holders[0].characterId} />
            <span className="sr-only">{nameOf(holders[0].characterId)}</span>
          </span>
        </Tooltip>
      ) : (
        <Popover>
          <PopoverTrigger asChild>
            <button
              type="button"
              className={`inline-flex min-h-6 items-center rounded-xs ${focusRingClassName}`}
              onClick={(e) => e.stopPropagation()}
            >
              <span className="inline-flex -space-x-1.5">
                {holders.map((holder) => (
                  <HolderPortrait key={holder.characterId} characterId={holder.characterId} />
                ))}
              </span>
              <span className="sr-only">
                {t('stockTargets.holders.characters', { count: holders.length })}
              </span>
            </button>
          </PopoverTrigger>
          <PopoverContent align="end" aria-label={heading}>
            <div
              className="flex min-w-48 flex-col gap-1 text-xs"
              onClick={(e) => e.stopPropagation()}
            >
              <span className="text-text-dim">{heading}</span>
              {holders.map((holder) => (
                <span key={holder.characterId} className="flex items-center gap-2">
                  <HolderPortrait characterId={holder.characterId} />
                  <span className="flex-1">{nameOf(holder.characterId)}</span>
                  <span className="tabular-nums">{formatNumber(holder.quantity)}</span>
                </span>
              ))}
            </div>
          </PopoverContent>
        </Popover>
      )}
    </span>
  );
}

export function ListingHereLine({
  characterIds,
  nameOf,
}: {
  characterIds: readonly number[];
  nameOf: (characterId: number) => string;
}) {
  const { t } = useTranslation();
  if (characterIds.length === 0) return null;
  return (
    <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-text-dim">
      <span>{t('stockTargets.holders.listingHere')}</span>
      {characterIds.map((id, i) => (
        <span key={id} className="inline-flex items-center gap-1">
          <HolderPortrait characterId={id} />
          {nameOf(id)}
          {i < characterIds.length - 1 && ','}
        </span>
      ))}
    </p>
  );
}
