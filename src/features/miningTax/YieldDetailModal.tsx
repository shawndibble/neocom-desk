import { fixed1 } from '@/lib/fixedFormat';
import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import { OreIcon, OreLink } from './OreIcon';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { cx } from '@/lib/cx';
import {
  DataTable,
  InfoTooltip,
  Modal,
  StatChip,
  StatChips,
  IskAmount,
  IskDelta,
  type DataTableColumn,
} from '@/components/ui';
import { TableActionsMenu } from '@/components/ui/TableExport';
import { useTableExport } from '@/components/ui/useTableExport';
import { CharacterLink, SystemLink } from '@/features/entities';
import { SecurityValue } from '@/features/assets/assetBrowserRows';
import type { OreLineValuation } from '@/engine/miningTax/yieldValuation';
import type { MiningYieldViewRow } from './overviewView';
import { basisPriceHint, valueOnWord } from './basisLabel';
import type { ValueBasis } from './overviewView';
import { textActionClassName } from '@/components/ui/textActionClassName';
import { sumVolume } from './volume';
import { UnpricedIsk } from './UnpricedIsk';
import { VolumeDisplay } from './volumeDisplay';
import {
  yieldOreCsvColumns,
  yieldRefinesCsvColumns,
  type YieldRefinedRow as RefinedRow,
} from './yieldCsv';
import { formatCount } from '@/lib/formatCount';
import { formatPercent } from '@/features/refining/formatPercent';
import { useRefiningSetup } from '@/features/refining/useRefiningSetup';
import { TableScroll } from '@/components/ui/TableScroll';

interface YieldDetailModalProps {
  open: boolean;
  onClose: () => void;
  row: MiningYieldViewRow;
  systemName: string;
  systemSecurity: number | null | undefined;
  typeNames: ReadonlyMap<number, string>;
  typeVolumes: ReadonlyMap<number, number>;
  showRefining: boolean;
  valueBasis: ValueBasis;
  onOpenRefine?: () => void;
  today: string;
}

const CARD = 'min-w-0 rounded-xs border bg-panel-2 p-2 sm:p-2.5';
const CARD_SUGGESTED = 'border-accent-dim bg-accent/5';
const CARD_LABEL =
  'min-h-8 text-[0.6875rem] leading-4 font-semibold tracking-wider uppercase sm:min-h-0 sm:tracking-widest';
const CARD_FIGURE = 'mt-1 text-base font-semibold tabular-nums sm:text-xl';
const CARD_HINT = 'mt-0.5 break-words text-[0.6875rem] text-text-dim';
const TABLE_TITLE =
  'flex items-center justify-between gap-2 border-b border-line bg-panel-2 py-1.5 pr-1 pl-2.5';
const TABLE_TITLE_TEXT = eyebrowClassName;
const TABLE_TITLE_MENU = '-my-1.5 flex';

function lineWinner(line: OreLineValuation): 'raw' | 'refined' | null {
  if (line.rawValue <= 0 && line.refineValue <= 0) return null;
  if (line.refineValue > line.rawValue) return 'refined';
  if (line.rawValue > line.refineValue) return 'raw';
  return null;
}

export function YieldDetailModal({
  open,
  onClose,
  row,
  systemName,
  systemSecurity,
  typeNames,
  typeVolumes,
  showRefining,
  valueBasis,
  onOpenRefine,
  today,
}: YieldDetailModalProps) {
  const { t } = useTranslation();
  const sideWord = valueOnWord(t, valueBasis.valueOn);
  const { setup: refiningSetup } = useRefiningSetup();
  const { valuation, entry } = row;

  const typeName = (typeId: number) => typeNames.get(typeId) ?? `#${typeId}`;

  const typeNameCell = (typeId: number, wrapOnPhone = false) => (
    <span className="flex items-center gap-1.5">
      <OreIcon typeId={typeId} size={32} className="h-5 w-5 shrink-0" />
      <span className={wrapOnPhone ? 'min-w-0 break-words sm:truncate' : 'truncate'}>
        <OreLink typeId={typeId}>{typeName(typeId)}</OreLink>
      </span>
    </span>
  );

  const totals = useMemo(() => {
    let units = 0;
    let unitsLeftOver = 0;
    for (const line of valuation.lines) {
      units += line.quantity;
      unitsLeftOver += line.unitsLeftOver;
    }
    const volume = sumVolume(
      valuation.lines,
      (line) => line.typeId,
      (line) => line.quantity,
      typeVolumes
    );
    const delta = valuation.refineValue - valuation.rawValue;
    return {
      units,
      volume,
      unitsLeftOver,
      delta,
      deltaPercent: valuation.rawValue > 0 ? (delta / valuation.rawValue) * 100 : null,
    };
  }, [valuation, typeVolumes]);

  const refinedRows: RefinedRow[] = useMemo(() => {
    const byType = new Map<number, number>();
    for (const line of valuation.lines) {
      for (const output of line.refineOutputs) {
        byType.set(output.typeId, (byType.get(output.typeId) ?? 0) + output.quantity);
      }
    }
    return [...byType.entries()]
      .map(([typeId, quantity]): RefinedRow => {
        const price = row.materialUnitPrices.get(typeId);
        return { typeId, quantity, value: price === undefined ? null : price * quantity };
      })
      .sort((a, b) => (b.value ?? 0) - (a.value ?? 0) || b.quantity - a.quantity);
  }, [valuation, row.materialUnitPrices]);

  const refinable = valuation.lines.some((line) => line.refineDetail);
  const refineSum = useMemo(() => {
    if (!refinable) return null;
    const minerals = refinedRows.reduce((sum, material) => sum + (material.value ?? 0), 0);
    const leftover = valuation.lines.reduce((sum, line) => sum + line.leftoverValue, 0);
    return { minerals, leftover, tax: Math.max(0, minerals + leftover - valuation.refineValue) };
  }, [valuation, refinedRows, refinable]);

  const oreCsvColumns = useMemo(
    () => yieldOreCsvColumns(t, typeNames, typeVolumes, showRefining, sideWord),
    [t, typeNames, typeVolumes, showRefining, sideWord]
  );
  const oreExport = useTableExport({
    surface: 'mining-yield-ores',
    rows: valuation.lines,
    columns: oreCsvColumns,
    qualifier: entry.date,
  });
  const refinesCsvColumns = useMemo(() => yieldRefinesCsvColumns(t, typeNames), [t, typeNames]);
  const refinesExport = useTableExport({
    surface: 'mining-yield-refines',
    rows: refinedRows,
    columns: refinesCsvColumns,
    qualifier: entry.date,
  });

  const oreColumns: DataTableColumn<OreLineValuation>[] = [
    {
      id: 'type',
      header: t('miningTax.oreColumn'),
      stickyStart: true,
      render: (line) => typeNameCell(line.typeId, true),
      sortValue: (line) => typeName(line.typeId),
    },
    {
      id: 'units',
      header: t('miningTax.overview.detail.unitsColumn'),
      align: 'right',
      className: 'whitespace-nowrap tabular-nums',
      render: (line) => formatCount(line.quantity),
      sortValue: (line) => line.quantity,
    },
    {
      id: 'volume',
      header: t('miningTax.overview.detail.m3Column'),
      phoneHidden: true,
      align: 'right',
      className: 'whitespace-nowrap text-text-dim tabular-nums',
      render: (line) => {
        const volume = sumVolume(
          [line],
          (l) => l.typeId,
          (l) => l.quantity,
          typeVolumes
        );
        return <VolumeDisplay volume={volume} typeNames={typeNames} t={t} />;
      },
      sortValue: (line) => {
        const unit = typeVolumes.get(line.typeId);
        return unit === undefined ? 0 : unit * line.quantity;
      },
    },
    {
      id: 'raw',
      header: t('miningTax.overview.oreValue', { side: sideWord }),
      align: 'right',
      className: 'whitespace-nowrap',
      render: (line) =>
        line.rawValue > 0 ? (
          <IskAmount
            value={line.rawValue}
            decimals={0}
            className={lineWinner(line) === 'raw' ? 'text-isk-pos' : undefined}
          />
        ) : (
          '—'
        ),
      sortValue: (line) => line.rawValue,
    },
    ...(showRefining
      ? [
          {
            id: 'refined',
            header: t('miningTax.overview.refineValue'),
            align: 'right',
            className: 'whitespace-nowrap',
            render: (line) =>
              line.refineValue > 0 ? (
                <IskAmount
                  value={line.refineValue}
                  decimals={0}
                  className={lineWinner(line) === 'refined' ? 'text-isk-pos' : undefined}
                />
              ) : (
                '—'
              ),
            sortValue: (line) => line.refineValue,
          } satisfies DataTableColumn<OreLineValuation>,
        ]
      : []),
  ];

  const refinedColumns: DataTableColumn<RefinedRow>[] = [
    {
      id: 'material',
      header: t('miningTax.overview.detail.materialColumn'),
      stickyStart: true,
      render: (material) => typeNameCell(material.typeId),
      sortValue: (material) => typeName(material.typeId),
    },
    {
      id: 'quantity',
      header: t('miningTax.overview.detail.unitsColumn'),
      align: 'right',
      className: 'whitespace-nowrap tabular-nums',
      render: (material) => formatCount(material.quantity),
      sortValue: (material) => material.quantity,
    },
    {
      id: 'value',
      header: t('miningTax.overview.detail.valueColumn'),
      align: 'right',
      className: 'whitespace-nowrap text-text-dim',
      render: (material) =>
        material.value === null ? '—' : <IskAmount value={material.value} decimals={0} />,
      sortValue: (material) => material.value ?? undefined,
    },
  ];

  const anyValue = valuation.rawValue > 0 || valuation.refineValue > 0;
  const suggested: 'raw' | 'refined' | null = !anyValue
    ? null
    : totals.delta > 0
      ? 'refined'
      : totals.delta < 0
        ? 'raw'
        : null;
  const deltaTone =
    !anyValue || totals.delta === 0
      ? 'text-text'
      : totals.delta > 0
        ? 'text-isk-pos'
        : 'text-isk-neg';

  return (
    <Modal
      open={open}
      onClose={onClose}
      placement="wide"
      title={
        <span className="flex items-center gap-1.5">
          {t('miningTax.overview.detail.title', { date: entry.date, system: systemName })}
          <SecurityValue security={systemSecurity} />
          <InfoTooltip
            label={t('common.aboutLabel', { label: t('miningTax.dateColumn') })}
            content={t('miningTax.dateEveHint')}
          />
        </span>
      }
    >
      <div className="space-y-3 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <span className="text-text-dim">
            <CharacterLink id={row.characterId}>{row.characterName}</CharacterLink>
            {' · '}
            <SystemLink systemId={entry.solarSystemId}>{systemName}</SystemLink>
          </span>
          <StatChips>
            <StatChip
              label={t('miningTax.overview.volumeStat')}
              value={
                <VolumeDisplay volume={totals.volume} typeNames={typeNames} t={t} suffix=" m³" />
              }
            />
            <StatChip
              label={t('miningTax.overview.detail.unitsColumn')}
              value={formatCount(totals.units)}
            />
            <StatChip
              label={t('miningTax.overview.detail.oreTypesStat')}
              value={formatCount(valuation.lines.length)}
            />
          </StatChips>
        </div>

        <div className={cx('grid gap-2 sm:gap-3', showRefining && 'grid-cols-3')}>
          <div
            className={cx(
              CARD,
              showRefining && suggested === 'raw' ? CARD_SUGGESTED : 'border-line'
            )}
          >
            <p
              className={cx(
                CARD_LABEL,
                showRefining && suggested === 'raw' ? 'text-accent' : 'text-text-dim'
              )}
            >
              {t('miningTax.overview.detail.sellRawCard')}
            </p>
            <p className={CARD_FIGURE}>
              <UnpricedIsk valuation={valuation} value={valuation.rawValue} />
            </p>
            <p className={CARD_HINT}>{t('miningTax.overview.detail.sellRawCardHint')}</p>
          </div>
          {showRefining && (
            <>
              <div className={cx(CARD, suggested === 'refined' ? CARD_SUGGESTED : 'border-line')}>
                <p
                  className={cx(
                    CARD_LABEL,
                    suggested === 'refined' ? 'text-accent' : 'text-text-dim'
                  )}
                >
                  {t('miningTax.overview.detail.refineCard')}
                </p>
                <p className={CARD_FIGURE}>
                  <UnpricedIsk valuation={valuation} value={valuation.refineValue} />
                </p>
                <p className={CARD_HINT}>
                  {t('miningTax.overview.detail.refineCardHint', {
                    efficiency: fixed1(valuation.efficiency * 100),
                    tax: formatPercent(refiningSetup.taxRate, false),
                  })}
                </p>
              </div>
              <div className={cx(CARD, 'border-line')}>
                <p className={cx(CARD_LABEL, 'text-text-dim')}>
                  {!anyValue
                    ? t('miningTax.overview.detail.refineUnknownCard')
                    : totals.delta > 0
                      ? t('miningTax.overview.detail.refineGainCard')
                      : totals.delta < 0
                        ? t('miningTax.overview.detail.refineLossCard')
                        : t('miningTax.overview.detail.refineEvenCard')}
                </p>
                <p className={cx(CARD_FIGURE, deltaTone)}>
                  {!anyValue ? (
                    '—'
                  ) : (
                    <>
                      {totals.delta !== 0 && (totals.delta > 0 ? '+' : '-')}
                      <IskAmount value={Math.abs(totals.delta)} decimals={0} />
                    </>
                  )}
                </p>
                {totals.deltaPercent !== null && totals.deltaPercent !== 0 && (
                  <p className={cx(CARD_HINT, 'tabular-nums')}>
                    {t(
                      totals.deltaPercent > 0
                        ? 'miningTax.overview.detail.deltaPercentGain'
                        : 'miningTax.overview.detail.deltaPercentLoss',
                      { percent: fixed1(Math.abs(totals.deltaPercent)) }
                    )}
                  </p>
                )}
              </div>
            </>
          )}
        </div>

        <div className="grid gap-3 lg:grid-cols-[1.4fr_1fr]">
          <div className="overflow-hidden rounded-xs border border-line">
            <div className={TABLE_TITLE}>
              <p className={TABLE_TITLE_TEXT}>{t('miningTax.overview.detail.oreMinedTitle')}</p>
              <span className={TABLE_TITLE_MENU}>
                <TableActionsMenu
                  name={t('miningTax.overview.detail.oreMinedTitle')}
                  tableExport={oreExport}
                />
              </span>
            </div>
            <TableScroll>
              <DataTable
                {...oreExport.tableProps}
                columns={oreColumns}
                rows={valuation.lines}
                rowKey={(line) => line.typeId}
                label={t('miningTax.overview.detail.oreMinedTitle')}
                defaultSort={{ columnId: 'raw', direction: 'desc' }}
                responsive="table"
              />
            </TableScroll>
          </div>

          <div className="space-y-3">
            {showRefining && (
              <div className="overflow-hidden rounded-xs border border-line">
                <div className={TABLE_TITLE}>
                  <p className={TABLE_TITLE_TEXT}>
                    {t('miningTax.overview.detail.refinesIntoTitle')}
                  </p>
                  {refinedRows.length > 0 && (
                    <span className={TABLE_TITLE_MENU}>
                      <TableActionsMenu
                        name={t('miningTax.overview.detail.refinesIntoTitle')}
                        tableExport={refinesExport}
                      />
                    </span>
                  )}
                </div>
                {refinedRows.length === 0 ? (
                  <p className="px-2.5 py-2 text-xs text-text-dim">
                    {t('miningTax.overview.detail.refinesIntoNone')}
                  </p>
                ) : (
                  <TableScroll>
                    <DataTable
                      {...refinesExport.tableProps}
                      columns={refinedColumns}
                      rows={refinedRows}
                      rowKey={(material) => material.typeId}
                      label={t('miningTax.overview.detail.refinesIntoTitle')}
                      responsive="table"
                    />
                  </TableScroll>
                )}
                {refineSum && (
                  <dl className="space-y-0.5 border-t border-line px-2.5 py-1.5 text-[0.6875rem] text-text-dim">
                    <div className="flex justify-between gap-3">
                      <dt>{t('miningTax.overview.detail.mineralsSum')}</dt>
                      <dd className="tabular-nums">
                        <IskAmount value={refineSum.minerals} decimals={0} />
                      </dd>
                    </div>
                    {refineSum.tax > 0 && (
                      <div className="flex justify-between gap-3">
                        <dt>
                          {t('miningTax.overview.detail.reprocessingTaxSum', {
                            tax: formatPercent(refiningSetup.taxRate, false),
                          })}
                        </dt>
                        <dd className="tabular-nums">
                          <IskDelta amount={-refineSum.tax} decimals={0} />
                        </dd>
                      </div>
                    )}
                    {totals.unitsLeftOver > 0 && (
                      <div className="flex justify-between gap-3">
                        <dt>
                          {t('miningTax.overview.detail.leftOverSum', {
                            units: formatCount(totals.unitsLeftOver),
                          })}
                        </dt>
                        <dd className="tabular-nums">
                          <IskAmount value={refineSum.leftover} decimals={0} />
                        </dd>
                      </div>
                    )}
                    <div className="flex justify-between gap-3 font-semibold text-text">
                      <dt>{t('miningTax.overview.refineValue')}</dt>
                      <dd className="tabular-nums">
                        <IskAmount value={valuation.refineValue} decimals={0} />
                      </dd>
                    </div>
                  </dl>
                )}
                {onOpenRefine && refinable && (
                  <div className="border-t border-line px-2.5 py-1.5">
                    <button
                      type="button"
                      className={textActionClassName('text-xs')}
                      onClick={onOpenRefine}
                    >
                      {t('miningTax.overview.refineBreakdownAction')}
                    </button>
                  </div>
                )}
              </div>
            )}

            <div className="overflow-hidden rounded-xs border border-line">
              <p className={cx(eyebrowClassName, 'border-b border-line bg-panel-2 px-2.5 py-1.5')}>
                {t('miningTax.overview.detail.pricingTitle')}
              </p>
              <div className="space-y-1.5 px-2.5 py-2 text-[0.6875rem] leading-relaxed text-text-dim">
                <p>{basisPriceHint(t, valueBasis, entry.date, today)}</p>
                {showRefining && (
                  <p>
                    {t('miningTax.overview.detail.refineBasisHint', {
                      character: row.characterName,
                      rate: formatPercent(refiningSetup.stationRate, false),
                      tax: formatPercent(refiningSetup.taxRate, false),
                      efficiency: fixed1(valuation.efficiency * 100),
                    })}
                  </p>
                )}
                {showRefining && valuation.implantBonusPct > 0 && (
                  <p>
                    {t('miningTax.overview.detail.refineImplantHint', {
                      pct: valuation.implantBonusPct,
                    })}
                  </p>
                )}
                {!valuation.pricedAll && (
                  <p className="text-warning">
                    {t('miningTax.overview.detail.partialPricingHint')}
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
}
