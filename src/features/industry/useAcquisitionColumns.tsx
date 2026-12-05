import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, type DataTableColumn } from '@/components/ui';
import { HintText } from '@/components/ui/HintText';
import { tappableRowClassName } from '@/components/ui/controlStyles';
import { Pill } from '@/components/ui/Pill';
import { LpStoreLink } from '@/features/loyalty/LpStoreLink';
import type { JumpsCellValue } from '@/features/route/currentSystem';
import { jumpsCellSortValue, renderJumpsCell } from '@/features/route/jumpsCell';
import { formatIsk } from '@/lib/isk';
import { createColumnVisibilitySetting } from '@/lib/columnVisibility';
import { useIsPhone } from '@/lib/useIsPhone';
import { useOnline } from '@/stores/network';
import type { AcquisitionRow, AcquisitionSource, PlanRuns } from './blueprintAcquisitionRows';
import type { CommunityTierRow } from './blueprintAcquisitionSources';
import { AskToCopyLink } from './AskToCopyLink';

export const ACQUISITION_OPTIONAL_COLUMNS = [
  'runs',
  'planCost',
  'perRun',
  'jumps',
  'where',
] as const;
export type AcquisitionOptionalColumn = (typeof ACQUISITION_OPTIONAL_COLUMNS)[number];

export const ACQUISITION_DEFAULT_COLUMNS: readonly AcquisitionOptionalColumn[] = [
  'runs',
  'jumps',
  'where',
];

export const useAcquisitionColumnSetting = createColumnVisibilitySetting({
  key: 'bpAcqVisibleColumns',
  ids: ACQUISITION_OPTIONAL_COLUMNS,
  defaultVisible: ACQUISITION_DEFAULT_COLUMNS,
});

const isOptional = (id: string): id is AcquisitionOptionalColumn =>
  (ACQUISITION_OPTIONAL_COLUMNS as readonly string[]).includes(id);

const PICK_TAG_CLASS = `justify-center ${tappableRowClassName}`;

type PillTone = 'neutral' | 'accent' | 'success' | 'warning';

const SOURCE_TONE: Record<AcquisitionSource, PillTone> = {
  owned: 'success',
  community: 'success',
  contract: 'neutral',
  market: 'neutral',
  lp: 'accent',
  invent: 'warning',
  inventionPlan: 'success',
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
  onPick: (row: AcquisitionRow) => void;
  onPlanInvention?: (row: AcquisitionRow) => void;
  isVisible: (id: AcquisitionOptionalColumn) => boolean;
}

export interface AcquisitionColumns {
  columns: DataTableColumn<AcquisitionRow>[];
  columnsById: Record<AcquisitionOptionalColumn, DataTableColumn<AcquisitionRow>>;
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
  onPick,
  onPlanInvention,
  isVisible,
}: AcquisitionColumnsInput): AcquisitionColumns {
  const { t } = useTranslation();
  const online = useOnline();
  const isPhone = useIsPhone();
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
      return null;
    }

    function purchases(row: AcquisitionRow): string | null {
      if (planRuns === null || !row.price || !row.planCost || row.planCost <= row.price)
        return null;
      return t('industry.bpAcqPurchasesAt', {
        count: Math.round(row.planCost / row.price),
        isk: formatIsk(row.price),
      });
    }

    const figure = (
      value: number | null,
      sub: { text: string; tone: 'dim' | 'warning' } | null
    ) => (
      <span className="flex flex-col items-end">
        <span className="font-semibold tabular-nums">{isk(value)}</span>
        {sub && (
          <span
            className={`text-[0.6875rem] ${sub.tone === 'warning' ? 'text-warning' : 'text-text-dim'}`}
          >
            {sub.text}
          </span>
        )}
      </span>
    );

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
      if (row.row.kind === 'inventionPlan') {
        return (
          <span className="flex max-w-[28ch] min-w-0 flex-col">
            <span className="truncate">{row.row.planName}</span>
            <span className="truncate text-text-dim">
              {row.row.decryptorName ?? t('industry.bpAcqInventNoDecryptor')}
            </span>
          </span>
        );
      }
      if (row.row.kind === 'invent') {
        const { decryptor } = row.row;
        return (
          <span className="flex max-w-[28ch] min-w-0 flex-col">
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
        <span className="flex max-w-[28ch] min-w-0 flex-col">
          <span className="truncate">
            {name ? (
              <HintText content={name} onlyWhenTruncated>
                {name}
              </HintText>
            ) : (
              t('market.unknownStructure')
            )}
          </span>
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
              <HintText
                className="text-text-dim"
                content={t('industry.bpAcqOfferCountLabel', { count: row.offers })}
              >
                {t('industry.bpAcqOfferCount', { count: row.offers })}
              </HintText>
            )}
            {isPhone && (row.key === usingKey || row.key === autoKey) && (
              <Pill tone="accent" outlined={row.key !== usingKey}>
                {row.key === usingKey ? t('industry.bpAcqUsingTag') : t('industry.bpAcqAutoTag')}
              </Pill>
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
        stackAffix: { before: `${t('industry.bpAcqTierAffix')} ` },
      },
      {
        id: 'runs',
        header: t('industry.bpAcqColRuns'),
        align: 'right',
        render: (row) => (row.original ? '∞' : (row.runs ?? '—')),
        sortValue: (row) => (row.original ? Infinity : (row.runs ?? undefined)),
        stackAffix: { after: ` ${t('industry.bpAcqRunsAffix')}` },
      },
      {
        id: 'price',
        header: t('industry.bpAcqColPrice'),
        align: 'right',
        cardCorner: true,
        render: (row) => figure(row.price, note(row)),
        sortValue: (row) => (row.source === 'owned' ? 0 : (row.price ?? undefined)),
      },
      {
        id: 'planCost',
        header:
          planRuns === null
            ? t('industry.bpAcqColCost')
            : t('industry.bpAcqColPlanCost', { count: planRuns.neededRuns }),
        align: 'right',
        render: (row) => {
          const sub = purchases(row);
          return figure(row.planCost, sub === null ? null : { text: sub, tone: 'dim' });
        },
        sortValue: (row) => row.planCost ?? undefined,
      },
      {
        id: 'perRun',
        header: t('industry.bpAcqColPerRun'),
        align: 'right',
        render: (row) => <span className="tabular-nums">{isk(row.perRun)}</span>,
        sortValue: (row) => row.perRun ?? undefined,
        stackAffix: { after: ` ${t('industry.bpAcqPerRunAffix')}` },
      },
      {
        id: 'jumps',
        header: t('industry.bpAcqColJumps'),
        align: 'right',
        render: (row) =>
          row.source === 'owned' || row.source === 'invent' || row.source === 'inventionPlan'
            ? '—'
            : renderJumpsCell(jumpsOf(row), t, 'industry.bpAcqJumpsUnknown', systemOf(row)),
        sortValue: (row) => jumpsCellSortValue(jumpsOf(row)),
        stackAffix: { after: ` ${t('industry.bpAcqJumpsAffix')}` },
      },
      {
        id: 'where',
        header: t('industry.bpAcqColWhere'),
        minWidth: '12rem',
        render: place,
        stackEdge: 'below',
      },
      {
        id: 'pick',
        header: t('industry.bpAcqColPick'),
        align: 'right',
        render: (row) =>
          row.key === usingKey ? (
            <Pill tone="accent" className={PICK_TAG_CLASS}>
              {t('industry.bpAcqUsingTag')}
            </Pill>
          ) : (
            <span className="inline-flex items-center justify-end gap-1.5">
              {onPlanInvention && row.source === 'invent' && (
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={t('industry.inventionLinks.planItLabel', {
                    tier: t('industry.blueprintAcquisitionTier', { me: row.me, te: row.te }),
                  })}
                  onClick={() => onPlanInvention(row)}
                >
                  {t('industry.inventionLinks.planIt')}
                </Button>
              )}
              {row.key === autoKey && (
                <Pill tone="accent" outlined className={PICK_TAG_CLASS}>
                  {t('industry.bpAcqAutoTag')}
                </Pill>
              )}
              {row.pickable && row.key !== autoKey && (
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={t('industry.bpAcqUseLabel', {
                    source: t(`industry.bpAcqSource.${row.source}`),
                    tier: t('industry.blueprintAcquisitionTier', { me: row.me, te: row.te }),
                    cost: isk(row.price),
                  })}
                  onClick={() => onPick(row)}
                >
                  {t('industry.bpAcqUse')}
                </Button>
              )}
            </span>
          ),
      },
    ];
    const columnsById = Object.fromEntries(
      columns.filter((column) => isOptional(column.id)).map((column) => [column.id, column])
    ) as Record<AcquisitionOptionalColumn, DataTableColumn<AcquisitionRow>>;
    return {
      columns: columns.filter(
        (column) =>
          (isPhone ? column.id !== 'pick' : true) &&
          (!isOptional(column.id) || isVisible(column.id))
      ),
      columnsById,
    };
  }, [
    isVisible,
    isPhone,
    t,
    planRuns,
    placeOf,
    jumpsOf,
    systemOf,
    usingKey,
    autoKey,
    inventFrom,
    online,
    onAskToCopy,
    onPick,
    onPlanInvention,
  ]);
}
