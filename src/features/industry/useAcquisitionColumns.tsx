import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { DataTableColumn } from '@/components/ui';
import { HintText } from '@/components/ui/HintText';
import { Pill } from '@/components/ui/Pill';
import { LpStoreLink } from '@/features/loyalty/LpStoreLink';
import type { JumpsCellValue } from '@/features/route/currentSystem';
import { jumpsCellSortValue, renderJumpsCell } from '@/features/route/jumpsCell';
import { formatIsk } from '@/lib/isk';
import { useOnline } from '@/stores/network';
import type { AcquisitionRow, AcquisitionSource, PlanRuns } from './blueprintAcquisitionRows';
import type { CommunityTierRow } from './blueprintAcquisitionSources';
import { AskToCopyLink } from './AskToCopyLink';

type PillTone = 'neutral' | 'accent' | 'success' | 'warning';

const SOURCE_TONE: Record<AcquisitionSource, PillTone> = {
  owned: 'success',
  community: 'success',
  contract: 'neutral',
  market: 'neutral',
  lp: 'accent',
  invent: 'warning',
};

export interface AcquisitionColumnsInput {
  planRuns: PlanRuns | null;
  placeOf: (row: AcquisitionRow) => string | null;
  jumpsOf: (row: AcquisitionRow) => JumpsCellValue;
  systemOf: (row: AcquisitionRow) => number | null;
  usingKey: string | null;
  autoKey: string | null;
  inventFrom: string | null;
  onAskToCopy: (row: CommunityTierRow) => void;
}

export function useAcquisitionColumns({
  planRuns,
  placeOf,
  jumpsOf,
  systemOf,
  usingKey,
  autoKey,
  inventFrom,
  onAskToCopy,
}: AcquisitionColumnsInput): DataTableColumn<AcquisitionRow>[] {
  const { t } = useTranslation();
  const online = useOnline();
  return useMemo(() => {
    const isk = (value: number | null) => (value === null ? '—' : formatIsk(value));

    function note(row: AcquisitionRow): { text: string; tone: 'dim' | 'warning' } | null {
      if (row.blocked !== null)
        return { text: t(`industry.bpAcqBlocked.${row.blocked}`), tone: 'warning' };
      if (row.startingBid) return { text: t('industry.bpAcqStartingBid'), tone: 'warning' };
      if (row.source === 'owned')
        return {
          text:
            row.coveredRuns !== null && planRuns !== null
              ? t('industry.bpAcqCovers', { owned: row.coveredRuns, needed: planRuns.neededRuns })
              : row.runs === null
                ? t('industry.blueprintAcquisitionUnlimitedRuns')
                : t('industry.blueprintAcquisitionRunsOwned', { count: row.runs }),
          tone: row.coveredRuns === null ? 'dim' : 'warning',
        };
      if (row.source === 'community' && row.stale)
        return { text: t('industry.bpAcqStale'), tone: 'warning' };
      if (row.source === 'invent') return { text: t('industry.bpAcqEstimate'), tone: 'dim' };
      if (row.row.kind === 'lp') {
        const lpRow = row.row;
        const parts = [
          lpRow.quantity > 1
            ? t('industry.blueprintAcquisitionLpQuantity', { count: lpRow.quantity })
            : null,
          lpRow.requiredItemCount === 0
            ? null
            : lpRow.turnInCost === null
              ? t('industry.blueprintAcquisitionLpTurnInsUnpriced')
              : t('industry.blueprintAcquisitionLpRequiredItems', {
                  count: lpRow.requiredItemCount,
                }),
        ].filter((part): part is string => part !== null);
        if (parts.length > 0) return { text: parts.join(' · '), tone: 'dim' };
      }
      if (planRuns !== null && row.price && row.planCost && row.planCost > row.price)
        return {
          text: t('industry.bpAcqPurchases', { count: Math.round(row.planCost / row.price) }),
          tone: 'dim',
        };
      return null;
    }

    function place(row: AcquisitionRow) {
      if (row.row.kind === 'lp')
        return (
          <LpStoreLink
            corporationId={row.row.corporationId}
            offerId={row.row.offerId}
            label={row.row.corpName}
          />
        );
      if (row.source === 'owned')
        return <span className="text-text-dim">{t('industry.bpAcqOwnedPlace')}</span>;
      if (row.row.kind === 'invent') {
        const { decryptor } = row.row;
        return (
          <span className="flex min-w-0 flex-col">
            <span className="truncate">
              {decryptor === null
                ? t('industry.bpAcqInventNoDecryptor')
                : decryptor.unitPrice === null
                  ? t('industry.bpAcqInventDecryptorUnpriced', { name: decryptor.name })
                  : t('industry.bpAcqInventDecryptor', {
                      name: decryptor.name,
                      isk: formatIsk(decryptor.unitPrice),
                    })}
            </span>
            <span className="truncate text-text-dim">
              {t('industry.bpAcqInventHint', { blueprint: inventFrom ?? '' })}
            </span>
          </span>
        );
      }
      const name = placeOf(row);
      return (
        <span className="flex min-w-0 flex-col">
          <span className="truncate">{name ?? t('market.unknownStructure')}</span>
          {row.memberName !== null && (
            <span className="truncate text-text-dim">
              {t('industry.bpAcqSharedBy', { name: row.memberName })}
            </span>
          )}
          {row.row.kind === 'community' && row.row.askable && (
            <AskToCopyLink row={row.row} online={online} onAsk={onAskToCopy} />
          )}
        </span>
      );
    }

    const columns: DataTableColumn<AcquisitionRow>[] = [
      {
        id: 'source',
        header: t('industry.bpAcqColSource'),
        primary: true,
        render: (row) => (
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            {row.source === 'market' ? (
              <HintText content={t('industry.bpAcqMarketHint')}>
                <Pill tone={SOURCE_TONE[row.source]} outlined>
                  {t(`industry.bpAcqSource.${row.source}`)}
                </Pill>
              </HintText>
            ) : (
              <Pill tone={SOURCE_TONE[row.source]} outlined>
                {t(`industry.bpAcqSource.${row.source}`)}
              </Pill>
            )}
            <Pill tone={row.original ? 'warning' : 'accent'}>
              {row.original ? t('industry.bpAcqBpo') : t('industry.bpAcqBpc')}
            </Pill>
            {row.offers > 1 && (
              <span className="text-text-dim">
                {t('industry.bpAcqOfferCount', { count: row.offers })}
              </span>
            )}
          </span>
        ),
        sortValue: (row) => row.source,
      },
      {
        id: 'tier',
        header: t('industry.bpAcqColTier'),
        align: 'right',
        render: (row) => (
          <span
            className={`whitespace-nowrap tabular-nums ${row.me === 0 && row.te === 0 ? 'text-text-dim' : ''}`}
          >
            {row.me} / {row.te}
          </span>
        ),
        sortValue: (row) => row.me * 100 + row.te,
        sortFirst: 'desc',
      },
      {
        id: 'runs',
        header: t('industry.bpAcqColRuns'),
        align: 'right',
        render: (row) => (row.original ? '∞' : (row.runs ?? '—')),
        sortValue: (row) => (row.original ? Infinity : (row.runs ?? undefined)),
        phoneHidden: true,
      },
      {
        id: 'planCost',
        header:
          planRuns === null
            ? t('industry.bpAcqColCost')
            : t('industry.bpAcqColPlanCost', { count: planRuns.neededRuns }),
        align: 'right',
        cardCorner: true,
        render: (row) => {
          const line = note(row);
          return (
            <span className="flex flex-col items-end">
              <span className="font-semibold tabular-nums">{isk(row.planCost)}</span>
              {line && (
                <span
                  className={`text-[0.6875rem] ${line.tone === 'warning' ? 'text-warning' : 'text-text-dim'}`}
                >
                  {line.text}
                </span>
              )}
            </span>
          );
        },
        sortValue: (row) => row.planCost ?? undefined,
      },
      {
        id: 'perRun',
        header: t('industry.bpAcqColPerRun'),
        align: 'right',
        render: (row) => <span className="tabular-nums">{isk(row.perRun)}</span>,
        sortValue: (row) => row.perRun ?? undefined,
        phoneHidden: true,
      },
      {
        id: 'price',
        header: t('industry.bpAcqColPrice'),
        align: 'right',
        render: (row) => <span className="text-text-dim tabular-nums">{isk(row.price)}</span>,
        sortValue: (row) => row.price ?? undefined,
        phoneHidden: true,
      },
      {
        id: 'jumps',
        header: t('industry.bpAcqColJumps'),
        align: 'right',
        render: (row) =>
          row.source === 'owned' || row.source === 'invent'
            ? '—'
            : renderJumpsCell(jumpsOf(row), t, 'industry.bpAcqJumpsUnknown', systemOf(row)),
        sortValue: (row) => jumpsCellSortValue(jumpsOf(row)),
      },
      {
        id: 'where',
        header: t('industry.bpAcqColWhere'),
        minWidth: '12rem',
        render: place,
        phoneHidden: true,
      },
      {
        id: 'pick',
        header: t('industry.bpAcqColPick'),
        render: (row) =>
          row.key === usingKey ? (
            <Pill tone="accent">{t('industry.bpAcqUsingTag')}</Pill>
          ) : row.key === autoKey ? (
            <Pill tone="accent" outlined>
              {t('industry.bpAcqAutoTag')}
            </Pill>
          ) : null,
      },
    ];
    return columns;
  }, [t, planRuns, placeOf, jumpsOf, systemOf, usingKey, autoKey, inventFrom, online, onAskToCopy]);
}
