import { useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { DataTable, IskAmount, type DataTableColumn } from '@/components/ui';
import { CaretToggle } from '@/components/ui/Disclosure';
import * as Icon from '@/components/ui/icons';
import { TableScroll } from '@/components/ui/TableScroll';
import { cx } from '@/lib/cx';
import { formatCount } from '@/lib/formatCount';
import { ItemInfoLink } from '@/features/entities';
import { BuildJobMeta, AdviceText, YourChoice } from './BuildJobMeta';
import { treeSections, type TreeEntry } from './materialsGraph';
import type { MaterialsLayoutKit } from './materialsLayoutKit';
import { BUILD_GLYPH } from './makeOrBuyText';
import { NotApplicable } from './NotApplicable';
import { badgeClassName } from './materialsTableStyle';
import { TraceBadge } from './TraceBadge';

type TreeRow =
  | { key: string; kind: 'root' }
  | { key: string; kind: 'heading'; count: number }
  | { key: string; kind: 'entry'; entry: TreeEntry };

function Guides({ depth }: { depth: number }) {
  return (
    <span aria-hidden="true" className="-my-1 flex self-stretch">
      {Array.from({ length: depth }, (_, level) => (
        <span key={level} className="w-3 shrink-0 border-l border-line md:w-5" />
      ))}
    </span>
  );
}

function unitCostOf(entry: TreeEntry): number | null {
  return entry.node?.recipe.unitCost ?? null;
}

export function MaterialsTree({ kit }: { kit: MaterialsLayoutKit }) {
  const { t } = useTranslation();
  const [traced, setTraced] = useState<number | null>(null);
  const { graph, root } = kit;
  const sections = useMemo(() => treeSections(graph), [graph]);

  const rows = useMemo<TreeRow[]>(() => {
    const list: TreeRow[] = [{ key: 'root', kind: 'root' }];
    for (const entry of sections.plan) list.push({ key: entry.key, kind: 'entry', entry });
    if (sections.shared.length > 0) {
      const count = sections.shared.filter((entry) => entry.depth === 0).length;
      list.push({ key: 'shared-heading', kind: 'heading', count });
      for (const entry of sections.shared) list.push({ key: entry.key, kind: 'entry', entry });
    }
    return list;
  }, [sections]);

  function trace(typeID: number) {
    setTraced((current) => (current === typeID ? null : typeID));
  }

  function badges(entry: TreeEntry, name: string): ReactNode {
    if (entry.kind === 'pointer') {
      return (
        <span className={cx(badgeClassName, 'border-accent/60 text-accent')}>
          {t('industry.layout.builtBelow')}
        </span>
      );
    }
    const count = entry.kind === 'built' ? (entry.depth === 0 ? entry.feeds : 0) : entry.usedIn;
    if (count < 2) return null;
    const pressed = traced === entry.typeID;
    return (
      <TraceBadge
        pressed={pressed}
        label={t('industry.layout.traceFor', { material: name })}
        onClick={() => trace(entry.typeID)}
      >
        {t(entry.kind === 'built' ? 'industry.layout.feeds' : 'industry.layout.usedIn', { count })}
      </TraceBadge>
    );
  }

  function renderItem(entry: TreeEntry): ReactNode {
    const { typeID } = entry;
    const name = kit.nameFor(typeID);
    const flat = kit.rowFor(typeID);
    const blueprint = entry.line.acquisitionTier !== undefined;
    const buildable = kit.canToggle(typeID) && !blueprint;
    const lockedBuy = entry.kind === 'bought' && !blueprint && kit.locked(typeID);
    const open = entry.kind !== 'bought';
    const method = kit.methodFor(typeID) ?? 'manufacturing';
    const Glyph = blueprint
      ? Icon.Blueprint
      : open
        ? BUILD_GLYPH[method]
        : buildable
          ? Icon.Buy
          : null;
    const recipe = entry.node && entry.kind === 'built' ? entry.node.recipe : null;
    return (
      <span className="flex items-start gap-1">
        <Guides depth={entry.depth} />
        {(open || buildable) && flat ? (
          <CaretToggle
            expanded={open}
            label={t(open ? 'industry.buyInsteadFor' : 'industry.buildHereFor', { material: name })}
            onClick={() => kit.toggle(flat)}
          />
        ) : (
          <span aria-hidden="true" className="w-9 shrink-0 max-md:hidden" />
        )}
        <span className="flex min-w-0 flex-col gap-0.5 py-0.5">
          <span className="flex min-w-0 flex-wrap items-center gap-1.5">
            {entry.kind === 'pointer' && (
              <span aria-hidden="true" className="text-text-faint">
                ↳
              </span>
            )}
            {Glyph && (
              <Glyph
                size={Icon.ICON_SIZE.sm}
                aria-hidden="true"
                className={cx(
                  'shrink-0',
                  blueprint ? 'text-blueprint-copy' : open ? 'text-text-dim' : 'text-text-faint'
                )}
              />
            )}
            <ItemInfoLink typeId={typeID}>{name}</ItemInfoLink>
            {badges(entry, name)}
          </span>
          {recipe && (
            <BuildJobMeta
              recipe={recipe}
              advice={kit.advice(typeID)}
              chosen={kit.chosen(typeID)}
              name={name}
              onShowRecipe={kit.showRecipe ? () => kit.showRecipe?.(typeID) : undefined}
            />
          )}
          {entry.kind === 'bought' && !blueprint && (
            <span className="flex flex-wrap items-center gap-x-2">
              {lockedBuy ? (
                <span className="text-[0.6875rem] text-text-dim">
                  {t('industry.layout.reactionsOff')}
                </span>
              ) : (
                buildable && <AdviceText advice={kit.advice(typeID)} built={false} />
              )}
              {buildable && kit.chosen(typeID) && <YourChoice />}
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
        if (row.kind !== 'entry' || row.entry.kind === 'pointer')
          return row.kind === 'entry' ? dash : null;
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
        ) : row.kind === 'heading' ? null : (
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
          fullWidthRow={(row) =>
            row.kind === 'heading' ? (
              <span className="text-[0.6875rem] font-semibold tracking-widest uppercase">
                {t('industry.layout.sharedBuilds', { count: row.count })}
              </span>
            ) : null
          }
        />
      </TableScroll>
      <p className="border-t border-line px-2 pt-2 text-[0.6875rem] text-text-dim">
        {t('industry.layout.treeNote', { name: root.name })}
      </p>
    </section>
  );
}
