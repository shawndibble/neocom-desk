import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Button, DataTable, IskAmount, Panel, SegmentedControl } from '@/components/ui';
import type { DataTableColumn } from '@/components/ui';
import { inlineLinkClassName } from '@/components/ui/controlStyles';
import { Pill } from '@/components/ui/Pill';
import { TableScroll } from '@/components/ui/TableScroll';
import { useIsPhone } from '@/lib/useIsPhone';
import { formatIskCompact } from '@/lib/isk';
import { linkClassName } from './materialsTableStyle';
import { cheaperWay, type GroupPlanFigures } from './groupPlanFigures';
import { onPlanLinkClick, planHref } from './planLinkClick';

const PHONE_ROWS = 5;

interface GroupPlansPanelProps {
  figures: readonly GroupPlanFigures[];
  onOpenPlan: (planId: string) => void;
  onBoughtChange: (planId: string, bought: boolean) => void;
  onChangeTier: (planId: string) => void;
}

export function GroupPlansPanel({
  figures,
  onOpenPlan,
  onBoughtChange,
  onChangeTier,
}: GroupPlansPanelProps) {
  const { t } = useTranslation();
  const phone = useIsPhone();
  const [showAll, setShowAll] = useState(false);
  const rows = phone && !showAll ? figures.slice(0, PHONE_ROWS) : figures;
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
    if (cheaperWay(row) !== way) return <span className="px-2 text-text-dim">{figure}</span>;
    return (
      <Pill tone="success">
        {figure}
        <span className="sr-only">, {t('industry.groupPlanCheaper')}</span>
      </Pill>
    );
  }

  function changeTier(row: GroupPlanFigures) {
    if (!row.settled || row.bought) return null;
    return (
      <button
        type="button"
        aria-label={t('industry.errands.changeTierFor', { material: row.name })}
        className={linkClassName('blueprint')}
        onClick={() => onChangeTier(row.planId)}
      >
        {t('industry.errands.changeTier')}
      </button>
    );
  }

  function blueprint(row: GroupPlanFigures) {
    if (!row.settled) return '—';
    return (
      <span className="inline-flex flex-wrap items-baseline gap-x-2">
        {blueprintSource(row)}
        {!phone && changeTier(row)}
      </span>
    );
  }

  function blueprintSource({ blueprint: line }: GroupPlanFigures) {
    if (!line) return t('industry.groupBlueprintOwned');
    if (line.unpriced) {
      return <span className="text-warning">{t('industry.groupBlueprintNoSource')}</span>;
    }
    if (line.lineCost === 0) return t('industry.groupBlueprintOwned');
    return t(
      line.acquisitionTier?.invented
        ? 'industry.groupBlueprintInvent'
        : 'industry.groupBlueprintCopy',
      { amount: formatIskCompact(line.lineCost) }
    );
  }

  function choice(row: GroupPlanFigures) {
    return (
      <SegmentedControl
        label={t('industry.groupPlanChoice', { name: row.name })}
        size={phone ? 'md' : 'sm'}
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
      render: (row) => (phone ? t('industry.groupPlanRunsCount', { count: row.runs }) : row.runs),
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
      stackAffix: { before: `${t('industry.groupPlanBuildIt')} ` },
      align: 'right',
      className: 'tabular-nums',
      sortValue: (row) => row.buildCost ?? undefined,
      render: (row) => cost(row, 'build'),
    },
    {
      id: 'buy',
      header: t('industry.groupPlanBuyIt'),
      stackAffix: { before: `${t('industry.groupPlanBuyIt')} ` },
      align: 'right',
      className: 'tabular-nums',
      sortValue: (row) => row.buyCost ?? undefined,
      render: (row) => cost(row, 'buy'),
    },
    {
      id: 'choice',
      header: '',
      align: 'right',
      cardActions: true,
      render: (row) =>
        phone ? (
          <span className="inline-flex items-center gap-3">
            {changeTier(row)}
            {choice(row)}
          </span>
        ) : (
          choice(row)
        ),
    },
  ];

  return (
    <Panel title={t('industry.groupPlansTitle')} padded={false}>
      <TableScroll>
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(row) => row.planId}
          label={t('industry.groupPlansTitle')}
          density="compact"
          responsive="stack"
          stackLayout="dense"
        />
      </TableScroll>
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
