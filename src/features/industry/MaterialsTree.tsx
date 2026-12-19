import { useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { DataTable, IskAmount, type DataTableColumn } from '@/components/ui';
import { CaretToggle } from '@/components/ui/Disclosure';
import * as Icon from '@/components/ui/icons';
import { TableScroll } from '@/components/ui/TableScroll';
import { cx } from '@/lib/cx';
import { formatCount } from '@/lib/formatCount';
import { ItemInfoLink } from '@/features/entities';
import { BuildJobMeta } from './BuildJobMeta';
import { treeEntries, type TreeEntry } from './materialsGraph';
import type { MaterialsLayoutKit } from './materialsLayoutKit';
import { BUILD_GLYPH } from './makeOrBuyText';
import type { MaterialTableRow } from './subBuildPlan';
import { NotApplicable } from './NotApplicable';
import { SkillGateMarker } from './SkillGateMarker';
import { SwapButton } from './SwapButton';
import { TraceBadge } from './TraceBadge';

type TreeRow = { key: string; kind: 'root' } | { key: string; kind: 'entry'; entry: TreeEntry };

function Guides({ depth }: { depth: number }) {
  if (depth <= 0) return null;
  return (
    <span aria-hidden="true" className="-my-1 flex self-stretch md:-mr-3">
      {Array.from({ length: depth }, (_, level) => (
        <span key={level} className="w-3 shrink-0 border-l border-line md:w-5" />
      ))}
    </span>
  );
}

function unitCostOf(entry: TreeEntry): number | null {
  return entry.recipe?.unitCost ?? null;
}

export function MaterialsTree({ kit }: { kit: MaterialsLayoutKit }) {
  const { t } = useTranslation();
  const [traced, setTraced] = useState<number | null>(null);
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const { graph, root } = kit;
  const entries = useMemo(() => treeEntries(graph), [graph]);

  const rows = useMemo<TreeRow[]>(() => {
    const list: TreeRow[] = [{ key: 'root', kind: 'root' }];
    let hiddenUnder: string | null = null;
    for (const entry of entries) {
      if (hiddenUnder !== null && entry.key.startsWith(hiddenUnder)) continue;
      hiddenUnder = collapsed.has(entry.key) ? `${entry.key}/` : null;
      list.push({ key: entry.key, kind: 'entry', entry });
    }
    return list;
  }, [entries, collapsed]);

  function trace(typeID: number) {
    setTraced((current) => (current === typeID ? null : typeID));
  }

  function fold(key: string) {
    setCollapsed((current) => {
      const next = new Set(current);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  }

  function swap(row: MaterialTableRow) {
    setCollapsed((current) => {
      const next = new Set([...current].filter((key) => !key.endsWith(`/${row.typeID}`)));
      return next.size === current.size ? current : next;
    });
    kit.toggle(row);
  }

  function badge(entry: TreeEntry, name: string): ReactNode {
    if (entry.usedIn < 2) return null;
    return (
      <TraceBadge
        pressed={traced === entry.typeID}
        label={t('industry.layout.traceFor', { material: name })}
        onClick={() => trace(entry.typeID)}
      >
        {t('industry.layout.usedIn', { count: entry.usedIn })}
      </TraceBadge>
    );
  }

  function renderItem(entry: TreeEntry): ReactNode {
    const { typeID } = entry;
    const name = kit.nameFor(typeID);
    const flat = kit.rowFor(typeID);
    const blueprint = entry.line.acquisitionTier !== undefined;
    const built = entry.kind === 'built';
    const swappable = flat !== undefined && kit.canToggle(typeID) && !blueprint;
    const lockedBuy = !built && !blueprint && kit.locked(typeID);
    const method = kit.methodFor(typeID) ?? 'manufacturing';
    const Glyph = blueprint
      ? Icon.Blueprint
      : built
        ? BUILD_GLYPH[method]
        : swappable
          ? Icon.Buy
          : null;
    const open = !collapsed.has(entry.key);
    const gate = kit.skillGate(typeID);
    return (
      <span className="flex items-start">
        <Guides depth={entry.depth - 1} />
        {built ? (
          <span className="flex md:-mx-1.5 touch:mx-0">
            <CaretToggle
              expanded={open}
              label={t(open ? 'industry.layout.collapseFor' : 'industry.layout.expandFor', {
                material: name,
              })}
              onClick={() => fold(entry.key)}
              dense
            />
          </span>
        ) : (
          <span aria-hidden="true" className="w-9 shrink-0 max-md:hidden md:w-3 touch:w-9" />
        )}
        <span className="ml-1.5 flex min-w-0 flex-col gap-0.5 py-0.5">
          <span className="flex min-w-0 items-start gap-1.5">
            {Glyph && (
              <Glyph
                size={Icon.ICON_SIZE.sm}
                aria-hidden="true"
                className={cx(
                  'mt-0.5 shrink-0',
                  blueprint ? 'text-blueprint-copy' : built ? 'text-text-dim' : 'text-text-faint'
                )}
              />
            )}
            <span className="min-w-0">
              <ItemInfoLink typeId={typeID}>{name}</ItemInfoLink> {badge(entry, name)}
              {built && gate && <SkillGateMarker {...gate} lockOnly />}
            </span>
          </span>
          {entry.recipe && (
            <BuildJobMeta
              recipe={entry.recipe}
              advice={kit.advice(typeID)}
              action={
                swappable && (
                  <SwapButton
                    material={flat}
                    name={name}
                    kind="buy"
                    advice={kit.advice(typeID)}
                    onClick={() => swap(flat)}
                  />
                )
              }
            />
          )}
          {!built && !blueprint && (lockedBuy || swappable) && (
            <span className="flex flex-wrap items-center gap-x-2">
              {lockedBuy ? (
                <span className="text-[0.6875rem] text-text-dim">
                  {t('industry.layout.reactionsOff')}
                </span>
              ) : (
                swappable && (
                  <>
                    <SwapButton
                      material={flat}
                      name={name}
                      kind="build"
                      advice={kit.advice(typeID)}
                      skillGate={gate?.verdict}
                      nameForCharacter={gate?.nameForCharacter}
                      nameForSkill={gate?.nameForSkill}
                      onClick={() => swap(flat)}
                    />
                  </>
                )
              )}
            </span>
          )}
          {blueprint && flat && kit.action(flat)}
        </span>
      </span>
    );
  }

  function renderRoot(): ReactNode {
    const Glyph = BUILD_GLYPH[root.method];
    return (
      <span className="flex items-center gap-1.5 font-semibold">
        <Glyph size={Icon.ICON_SIZE.sm} aria-hidden="true" className="shrink-0 text-text-dim" />
        <ItemInfoLink typeId={root.typeID}>{root.name}</ItemInfoLink>
        <span className="text-[0.6875rem] font-normal text-text-dim">
          {t('industry.layout.runs', { count: root.runs, formatted: formatCount(root.runs) })}
        </span>
      </span>
    );
  }

  const dash = <NotApplicable />;
  const total = (entry: TreeEntry) =>
    entry.line.unpriced && entry.line.lineCost === 0 ? (
      <span className="text-warning">{t('industry.unpriced')}</span>
    ) : (
      <IskAmount value={entry.line.lineCost} decimals={0} />
    );

  const columns: DataTableColumn<TreeRow>[] = [
    {
      id: 'item',
      header: t('industry.layout.item'),
      stickyStart: true,
      stickyStartOnPanel: true,
      className: 'pl-0',
      headerClassName: 'pl-0',
      headerCellClassName: 'min-w-56',
      render: (row) =>
        row.kind === 'root' ? renderRoot() : row.kind === 'entry' ? renderItem(row.entry) : null,
    },
    {
      id: 'need',
      header: t('industry.errands.need'),
      align: 'right',
      className: 'tabular-nums',
      headerCellClassName: 'w-20',
      render: (row) =>
        row.kind === 'root' ? (
          <span>{formatCount(root.runs)}</span>
        ) : row.kind === 'entry' ? (
          <span>{formatCount(row.entry.line.quantity)}</span>
        ) : null,
    },
    {
      id: 'have',
      header: t('industry.errands.haveColumn'),
      align: 'right',
      headerCellClassName: 'w-24',
      render: (row) => {
        if (row.kind === 'root') return dash;
        if (row.kind !== 'entry') return null;
        const flat = kit.rowFor(row.entry.typeID);
        return flat ? kit.haveCell(flat) : dash;
      },
    },
    {
      id: 'buy',
      header: t('industry.errands.buyColumn'),
      align: 'right',
      className: 'tabular-nums',
      headerCellClassName: 'w-20',
      render: (row) =>
        row.kind === 'entry' &&
        row.entry.kind === 'bought' &&
        row.entry.line.remainingQuantity > 0 ? (
          <span>{formatCount(row.entry.line.remainingQuantity)}</span>
        ) : (
          dash
        ),
    },
    {
      id: 'price',
      header: t('industry.layout.priceUnit'),
      align: 'right',
      className: 'tabular-nums',
      headerCellClassName: 'w-28',
      render: (row) => {
        if (row.kind !== 'entry') return row.kind === 'root' ? dash : null;
        if (row.entry.kind === 'bought') {
          const flat = kit.rowFor(row.entry.typeID);
          return flat ? kit.priceCell(flat) : dash;
        }
        const unit = unitCostOf(row.entry);
        return unit === null ? (
          dash
        ) : (
          <span className="text-text-dim">
            <IskAmount value={unit} decimals={0} />
          </span>
        );
      },
    },
    {
      id: 'total',
      header: t('industry.errands.total'),
      align: 'right',
      className: 'tabular-nums',
      headerCellClassName: 'w-24',
      render: (row) =>
        row.kind === 'root' ? (
          <span className="font-semibold">
            <IskAmount value={root.total} decimals={0} />
          </span>
        ) : row.kind === 'entry' ? (
          <span className={cx(row.entry.kind === 'built' && 'font-semibold')}>
            {total(row.entry)}
          </span>
        ) : null,
    },
  ];

  return (
    <section aria-label={t('industry.layout.treeTitle')} className="flex flex-col gap-2">
      <p className="px-2 text-[0.6875rem] text-text-dim">
        <span className="mr-2 font-semibold tracking-widest uppercase">
          {t('industry.layout.treeTitle')}
        </span>
        {t('industry.layout.treeHint')}
      </p>
      <TableScroll>
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(row) => row.key}
          label={t('industry.layout.treeTitle')}
          density="compact"
          responsive="table"
          className="min-w-[44rem]"
          rowClassName={(row) =>
            row.kind === 'root'
              ? 'bg-panel-2 [&>*:first-child]:bg-panel-2'
              : row.kind === 'entry' && traced !== null && row.entry.typeID === traced
                ? 'bg-accent/10 [&>*:first-child]:bg-[color-mix(in_oklab,var(--color-accent)_10%,var(--color-panel))]'
                : undefined
          }
        />
      </TableScroll>
      <p className="border-t border-line px-2 pt-2 text-[0.6875rem] text-text-dim">
        {t('industry.layout.treeNote', { name: root.name })}
      </p>
    </section>
  );
}
