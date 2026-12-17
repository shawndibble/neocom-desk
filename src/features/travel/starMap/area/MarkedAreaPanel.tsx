import { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { SecurityStatus } from '@/components/SecurityStatus';
import {
  Button,
  DataTable,
  LoadFailedState,
  Panel,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  type DataTableColumn,
} from '@/components/ui';
import { STALE_AFTER } from '@/esi/cache';
import { AREA_RADII, areaActivity, quietestFirst, type AreaRow } from '@/engine/starMap/markedArea';
import type { StarMapModel } from '@/engine/starMap/model';
import { useJumpBasis } from '@/features/route/jumpBasis';
import { localJumpDistances } from '@/features/route/localRoute';
import { loadSystemActivity } from '@/features/route/routeSafetyData';
import { fixed0 } from '@/lib/fixedFormat';
import { useKeyedLoad, useWindowedLoad } from '@/lib/useAsyncLoad';
import { useAreaParams, useMarkedArea } from './useMarkedArea';

interface MarkedAreaPanelProps {
  model: StarMapModel;
  currentId: number | null;
  selectedId: number | null;
  onPick: (systemId: number) => void;
}

const count = (n: number | null) => (n === null ? '—' : fixed0(n));
const sortable = (n: number | null) => n ?? undefined;

export function MarkedAreaPanel({ model, currentId, selectedId, onPick }: MarkedAreaPanelProps) {
  const { t } = useTranslation();
  const area = useMarkedArea(model);
  const { setRadius, clear } = useAreaParams();
  const activity = useWindowedLoad(
    area ? 'starMap.areaActivity' : null,
    loadSystemActivity,
    STALE_AFTER.default
  );
  const basis = useJumpBasis();
  const { rules, network } = basis;
  const fromYouLoader = useCallback(
    () => localJumpDistances(currentId ?? 0, rules, network),
    [currentId, rules, network]
  );
  const fromYou = useKeyedLoad(
    area && currentId !== null && basis.hydrated ? `${currentId}|${basis.key}` : null,
    fromYouLoader
  );

  const rows = useMemo(() => {
    if (!area) return [];
    const feed = activity.status === 'ready' ? activity.data : null;
    const distances =
      fromYou.status === 'ready' && fromYou.data.kind === 'known' ? fromYou.data.jumps : null;
    return quietestFirst(
      areaActivity(area.systems, {
        kills: feed?.kills ?? null,
        jumps: feed?.jumps ?? null,
        fromYou: distances,
      })
    );
  }, [area, activity.status, activity.data, fromYou.status, fromYou.data]);

  const columns = useMemo((): DataTableColumn<AreaRow>[] => {
    const name = (row: AreaRow) => model.byId.get(row.systemId)?.name ?? `#${row.systemId}`;
    return [
      {
        id: 'system',
        header: t('travel.starMap.area.col.system'),
        primary: true,
        render: (row) => (
          <span className="whitespace-nowrap">
            <span className="text-accent">{name(row)}</span>{' '}
            <SecurityStatus security={model.byId.get(row.systemId)?.security ?? 0} />
          </span>
        ),
        sortValue: name,
      },
      {
        id: 'region',
        header: t('travel.starMap.area.col.region'),
        phoneHidden: true,
        render: (row) => {
          const s = model.byId.get(row.systemId);
          return s ? model.regionName(s.regionId) : '';
        },
        sortValue: (row) => {
          const s = model.byId.get(row.systemId);
          return s ? model.regionName(s.regionId) : '';
        },
      },
      {
        id: 'fromCentre',
        header: t('travel.starMap.area.col.fromCentre'),
        stackAffix: { after: t('travel.starMap.area.affix.fromCentre') },
        align: 'right',
        render: (row) => fixed0(row.fromCentre),
        sortValue: (row) => row.fromCentre,
      },
      {
        id: 'npcKills',
        header: t('travel.starMap.area.col.npcKills'),
        stackAffix: { after: t('travel.starMap.area.affix.npcKills') },
        headerTooltip: t('travel.starMap.area.lastHourHint'),
        align: 'right',
        render: (row) => count(row.npcKills),
        sortValue: (row) => sortable(row.npcKills),
      },
      {
        id: 'shipKills',
        header: t('travel.starMap.area.col.shipKills'),
        stackAffix: { after: t('travel.starMap.area.affix.shipKills') },
        headerTooltip: t('travel.starMap.area.lastHourHint'),
        align: 'right',
        render: (row) => count(row.shipKills),
        sortValue: (row) => sortable(row.shipKills),
      },
      {
        id: 'jumps',
        header: t('travel.starMap.area.col.jumps'),
        stackAffix: { after: t('travel.starMap.area.affix.jumps') },
        headerTooltip: t('travel.starMap.area.lastHourHint'),
        align: 'right',
        render: (row) => count(row.jumps),
        sortValue: (row) => sortable(row.jumps),
      },
      {
        id: 'fromYou',
        header: t('travel.starMap.area.col.fromYou'),
        stackAffix: { after: t('travel.starMap.area.affix.fromYou') },
        align: 'right',
        render: (row) => count(row.fromYou),
        sortValue: (row) => sortable(row.fromYou),
      },
    ];
  }, [model, t]);

  if (!area) return null;
  return (
    <Panel
      title={t('travel.starMap.area.title', { system: area.centre.name })}
      meta={t('travel.starMap.area.systems', { count: area.systems.size })}
      actions={
        <div className="flex items-center gap-2">
          <Select value={String(area.radius)} onValueChange={(v) => setRadius(Number(v))}>
            <SelectTrigger aria-label={t('travel.starMap.area.radius')} size="sm" className="w-28">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {AREA_RADII.map((r) => (
                <SelectItem key={r} value={String(r)}>
                  {t('travel.starMap.area.radiusValue', { count: r })}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button size="sm" onClick={clear}>
            {t('travel.starMap.area.clear')}
          </Button>
        </div>
      }
    >
      <p className="mb-2 text-xs text-text-dim">{t('travel.starMap.area.hint')}</p>
      {activity.status === 'failed' && (
        <LoadFailedState title={t('travel.starMap.area.activityFailed')} onRetry={activity.retry} />
      )}
      <DataTable
        label={t('travel.starMap.area.tableLabel', { system: area.centre.name })}
        columns={columns}
        rows={rows}
        rowKey={(row) => row.systemId}
        selectedRowKey={selectedId}
        onRowClick={(row) => onPick(row.systemId)}
        density="compact"
        stackLayout="dense"
        mobileSort
      />
    </Panel>
  );
}
