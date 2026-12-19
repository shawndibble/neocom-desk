import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Button, DataTable, IskAmount, Panel, SegmentedControl } from '@/components/ui';
import type { DataTableColumn } from '@/components/ui';
import { inlineLinkClassName } from '@/components/ui/controlStyles';
import { Pill } from '@/components/ui/Pill';
import { TableScroll } from '@/components/ui/TableScroll';
import { useIsNarrow } from '@/lib/useIsNarrow';
import { formatIsk } from '@/lib/isk';
import { cheaperWay, type GroupPlanFigures } from './groupPlanFigures';
import { onPlanLinkClick, planHref } from './planLinkClick';

const PHONE_ROWS = 5;

interface GroupPlansPanelProps {
  figures: readonly GroupPlanFigures[];
  onOpenPlan: (planId: string) => void;
  onBoughtChange: (planId: string, bought: boolean) => void;
}

export function GroupPlansPanel({ figures, onOpenPlan, onBoughtChange }: GroupPlansPanelProps) {
  const { t } = useTranslation();
  const narrow = useIsNarrow();
  const [showAll, setShowAll] = useState(false);
  const rows = narrow && !showAll ? figures.slice(0, PHONE_ROWS) : figures;
  const hidden = figures.length - rows.length;

  function cost(row: GroupPlanFigures, way: 'build' | 'buy') {
    const value = way === 'build' ? row.buildCost : row.buyCost;
    if (value === null) return <span className="text-text-dim">—</span>;
    const figure = (
      <>
        {way === 'build' && row.buildIsFloor && '≥ '}
        <IskAmount value={value} decimals={0} />
      </>
    );
    if (cheaperWay(row) !== way) return <span className="text-text-dim">{figure}</span>;
    return (
      <Pill tone="success">
        {figure}
        <span className="sr-only">, {t('industry.groupPlanCheaper')}</span>
      </Pill>
    );
  }

  function blueprint({ blueprint: line }: GroupPlanFigures) {
    if (!line) return t('industry.groupBlueprintOwned');
    if (line.unpriced) {
      return <span className="text-warning">{t('industry.groupBlueprintNoSource')}</span>;
    }
    if (line.lineCost === 0) return t('industry.groupBlueprintOwned');
    return t(
      line.acquisitionTier?.invented
        ? 'industry.groupBlueprintInvent'
        : 'industry.groupBlueprintCopy',
      { amount: formatIsk(line.lineCost) }
    );
  }

  function choice(row: GroupPlanFigures) {
    return (
      <SegmentedControl
        label={t('industry.groupPlanChoice', { name: row.name })}
        size={narrow ? 'md' : 'sm'}
        fill={narrow}
        uppercase={false}
        value={row.bought ? 'buy' : 'build'}
        onChange={(value) => onBoughtChange(row.planId, value === 'buy')}
        options={[
          { value: 'build', label: t('industry.groupPlanBuild') },
          {
            value: 'buy',
            label: t('industry.groupPlanBuy'),
            disabled: row.buyCost === null && !row.bought,
            disabledReason: t('industry.groupPlanNoPrice'),
          },
        ]}
      />
    );
  }

  function name(row: GroupPlanFigures) {
    return (
      <Link
        to={planHref(row.planId)}
        onClick={onPlanLinkClick(() => onOpenPlan(row.planId))}
        className={inlineLinkClassName}
      >
        {row.name}
      </Link>
    );
  }

  const columns: DataTableColumn<GroupPlanFigures>[] = [
    {
      id: 'product',
      header: t('industry.groupPlanProduct'),
      primary: true,
      sortValue: (row) => row.name,
      render: name,
    },
    {
      id: 'runs',
      header: t('industry.groupPlanRuns'),
      align: 'right',
      className: 'tabular-nums text-text-dim',
      sortValue: (row) => row.runs,
      render: (row) => row.runs,
    },
    {
      id: 'blueprint',
      header: t('industry.groupPlanBlueprint'),
      className: 'text-text-dim',
      render: blueprint,
    },
    {
      id: 'build',
      header: t('industry.groupPlanBuildIt'),
      align: 'right',
      className: 'tabular-nums',
      sortValue: (row) => row.buildCost ?? undefined,
      render: (row) => cost(row, 'build'),
    },
    {
      id: 'buy',
      header: t('industry.groupPlanBuyIt'),
      align: 'right',
      className: 'tabular-nums',
      sortValue: (row) => row.buyCost ?? undefined,
      render: (row) => cost(row, 'buy'),
    },
    { id: 'choice', header: '', align: 'right', render: choice },
  ];

  return (
    <Panel title={t('industry.groupPlansTitle')} padded={false}>
      {narrow ? (
        <ul className="divide-y divide-line text-xs">
          {rows.map((row) => (
            <li key={row.planId} className="space-y-1.5 px-2.5 py-2">
              <div className="flex items-baseline justify-between gap-2">
                {name(row)}
                <span className="shrink-0 text-text-dim">
                  {t('industry.groupPlanRunsCount', { count: row.runs })} · {blueprint(row)}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 tabular-nums">
                <span>
                  {t('industry.groupPlanBuildIt')} {cost(row, 'build')}
                </span>
                <span>
                  {t('industry.groupPlanBuyIt')} {cost(row, 'buy')}
                </span>
              </div>
              {choice(row)}
            </li>
          ))}
        </ul>
      ) : (
        <TableScroll>
          <DataTable
            columns={columns}
            rows={rows}
            rowKey={(row) => row.planId}
            label={t('industry.groupPlansTitle')}
            density="compact"
          />
        </TableScroll>
      )}
      {hidden > 0 && (
        <div className="px-2.5 py-2">
          <Button size="sm" onClick={() => setShowAll(true)}>
            {t('industry.groupPlansMore', { count: hidden })}
          </Button>
        </div>
      )}
      <p className="px-2.5 py-1.5 text-xs text-text-dim">{t('industry.groupPlansHint')}</p>
    </Panel>
  );
}
