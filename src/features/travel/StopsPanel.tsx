import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { SecurityStatus } from '@/components/SecurityStatus';
import {
  Checkbox,
  CollapsiblePanel,
  IconButton,
  LiveNote,
  MenuItem,
  RowActionsMenu,
  RowMoreActions,
} from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import {
  focusRingClassName,
  gripHitAreaClassName,
  interactiveClassName,
  tappableRowClassName,
} from '@/components/ui/controlStyles';
import { cx } from '@/lib/cx';
import type { StopRef } from '@/engine/route/stopRef';
import { MAX_STOPS, type TripOptions } from '@/engine/route/tripPlan';
import type { PickedStation } from '@/features/places/placeSearch';
import { SolarSystemPicker } from '@/features/route/SolarSystemPicker';
import { UseGameLocationButton } from '@/features/route/UseGameLocationButton';
import { SolarSystemSearchField } from '@/features/route/SolarSystemSearchField';
import { useSolarSystemIndex } from '@/features/route/useSolarSystems';
import { useIsPhone } from '@/lib/useIsPhone';
import { usePrefersReducedMotion } from '@/lib/useMediaQuery';

export type StopOrderSettings = Required<TripOptions>;

function Badge({ children }: { children: ReactNode }) {
  return (
    <span
      aria-hidden="true"
      className="inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-panel-2 text-[0.6875rem] font-semibold tabular-nums text-text-dim"
    >
      {children}
    </span>
  );
}

function StopRow({
  rowId,
  index,
  name,
  systemName,
  security,
  onRemove,
  onMove,
  count,
  reducedMotion,
}: {
  rowId: string;
  index: number;
  name: string;
  systemName: string | null;
  security: number | null;
  onRemove: (index: number) => void;
  onMove: (from: number, to: number) => void;
  count: number;
  reducedMotion: boolean;
}) {
  const { t } = useTranslation();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: rowId,
    transition: reducedMotion ? null : undefined,
  });
  const hasMenu = count > 1;
  const li = (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      aria-label={t('travel.stops.stopLabel', { number: index + 1, name })}
      className={`flex items-center gap-1.5 py-1 ${isDragging ? 'bg-panel-2' : ''}`}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        aria-label={t('travel.stops.reorder', { name })}
        className={cx(
          'cursor-grab touch-none rounded-xs px-0.5 py-1 text-text-faint hover:text-text',
          interactiveClassName,
          focusRingClassName,
          gripHitAreaClassName
        )}
      >
        <Icon.DragHandle />
      </button>
      <Badge>{index + 1}</Badge>
      <span className="min-w-0 flex-1 truncate">
        {name}
        {systemName !== null && <span className="ml-1 text-text-dim">· {systemName}</span>}
        {security !== null && <SecurityStatus security={security} className="ml-1" />}
      </span>
      {hasMenu ? (
        <RowMoreActions />
      ) : (
        <IconButton
          size="sm"
          icon={<Icon.Close />}
          label={t('travel.stops.remove', { name })}
          onClick={() => onRemove(index)}
        />
      )}
    </li>
  );
  if (!hasMenu) return li;
  return (
    <RowActionsMenu
      name={name}
      items={
        <>
          {index > 0 && (
            <MenuItem onSelect={() => onMove(index, index - 1)}>
              {t('travel.stops.moveUp')}
            </MenuItem>
          )}
          {index < count - 1 && (
            <MenuItem onSelect={() => onMove(index, index + 1)}>
              {t('travel.stops.moveDown')}
            </MenuItem>
          )}
          <MenuItem className="text-danger" onSelect={() => onRemove(index)}>
            {t('travel.stops.removeMenu')}
          </MenuItem>
        </>
      }
    >
      {li}
    </RowActionsMenu>
  );
}

function StopOrderFields({
  stopCount,
  settings,
  onSettingsChange,
  canOptimize,
  optimizeBlocked,
  orderNote,
}: {
  stopCount: number;
  settings: StopOrderSettings;
  onSettingsChange: (patch: Partial<StopOrderSettings>) => void;
  canOptimize: boolean;
  optimizeBlocked: string | null;
  orderNote: string | null;
}) {
  const { t } = useTranslation();
  const optionsOn = canOptimize && settings.optimize;
  return (
    <fieldset className="space-y-1.5">
      <legend className="sr-only">{t('travel.stops.orderLegend')}</legend>
      <label className={`flex items-center gap-2 font-semibold ${tappableRowClassName}`}>
        <Checkbox
          role="switch"
          checked={settings.optimize}
          disabled={!canOptimize}
          onChange={(event) => onSettingsChange({ optimize: event.target.checked })}
        />
        {t('travel.stops.optimize')}
      </label>
      <div className="space-y-1.5 pl-6">
        <label className={`flex items-center gap-2 ${tappableRowClassName}`}>
          <Checkbox
            checked={optionsOn && settings.returnToStart}
            disabled={!optionsOn}
            onChange={(event) => onSettingsChange({ returnToStart: event.target.checked })}
          />
          {t('travel.stops.returnToStart')}
        </label>
        <label className={`flex items-center gap-2 ${tappableRowClassName}`}>
          <Checkbox
            checked={optionsOn && settings.keepLastStopLast}
            disabled={!optionsOn}
            onChange={(event) => onSettingsChange({ keepLastStopLast: event.target.checked })}
          />
          {t('travel.stops.keepLastStopLast')}
        </label>
      </div>
      {optimizeBlocked !== null && stopCount > 1 && (
        <p className="text-text-dim">{optimizeBlocked}</p>
      )}
      {orderNote !== null && (
        <LiveNote className="rounded-xs border border-dashed border-line px-2 py-1.5">
          {orderNote}
        </LiveNote>
      )}
    </fieldset>
  );
}

export function StopsPanel({
  fromId,
  fromName,
  fromTrigger,
  onFromChange,
  onFromReset,
  stops,
  onStopsChange,
  settings,
  onSettingsChange,
  optimizeBlocked,
  orderNote,
  nameOf,
  quickPicks,
  shipField,
  shipName = null,
}: {
  fromId: number | null;
  fromName: string;
  fromTrigger: string;
  onFromChange: (systemId: number) => void;
  onFromReset?: () => void;
  stops: readonly StopRef[];
  onStopsChange: (next: StopRef[], picked?: PickedStation) => void;
  settings: StopOrderSettings;
  onSettingsChange: (patch: Partial<StopOrderSettings>) => void;
  optimizeBlocked: string | null;
  orderNote: string | null;
  nameOf: (systemId: number, stationId?: number | null) => string;
  quickPicks?: ReactNode;
  shipField?: ReactNode;
  shipName?: string | null;
}) {
  const { t } = useTranslation();
  const isPhone = useIsPhone();
  const reducedMotion = usePrefersReducedMotion();
  const [expanded, setExpanded] = useState(false);
  const systems = useSolarSystemIndex();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );
  const stopIds = useMemo(() => stops.map((stop) => stop.systemId), [stops]);
  const rowIds = useMemo(
    () =>
      stopIds.map(
        (id, index) => `${id}#${stopIds.slice(0, index).filter((other) => other === id).length}`
      ),
    [stopIds]
  );
  const indexOf = (rowId: number | string) => rowIds.indexOf(String(rowId));
  const position = (rowId: number | string) => indexOf(rowId) + 1;
  const nameAt = (rowId: number | string) => {
    const stop = stops[indexOf(rowId)];
    return stop ? nameOf(stop.systemId, stop.stationId) : '';
  };
  const announcements: Announcements = {
    onDragStart: ({ active }) => t('travel.stops.dragStart', { name: nameAt(active.id) }),
    onDragOver: ({ active, over }) =>
      over
        ? t('travel.stops.dragOver', {
            name: nameAt(active.id),
            position: position(over.id),
            total: stops.length,
          })
        : undefined,
    onDragEnd: ({ active, over }) =>
      over
        ? t('travel.stops.dragEnd', {
            name: nameAt(active.id),
            position: position(over.id),
            total: stops.length,
          })
        : undefined,
    onDragCancel: ({ active }) => t('travel.stops.dragCancel', { name: nameAt(active.id) }),
  };
  const taken = useMemo(
    () => new Set(fromId === null ? stopIds : [fromId, ...stopIds]),
    [fromId, stopIds]
  );

  const move = (from: number, to: number) => onStopsChange(arrayMove([...stops], from, to));
  const remove = (index: number) => onStopsChange(stops.filter((_, at) => at !== index));
  function handleDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    move(indexOf(active.id), indexOf(over.id));
  }

  const full = stops.length >= MAX_STOPS;
  const canOptimize = stops.length > 1 && optimizeBlocked === null;
  const summary = t('travel.stops.summary', { from: fromName, count: stops.length });

  return (
    <CollapsiblePanel
      title={t('travel.stops.title')}
      expanded={expanded}
      onToggle={() => setExpanded((open) => !open)}
      collapsible={isPhone && stops.length > 0}
      labels={{ show: t('travel.stops.edit'), hide: t('travel.stops.done') }}
      collapsedSummary={
        <p className="text-xs">
          {shipName === null ? summary : t('travel.stops.summaryShip', { summary, ship: shipName })}
        </p>
      }
    >
      <div className="space-y-3 text-xs md:grid md:grid-cols-[minmax(0,1fr)_16rem] md:items-start md:gap-x-6 md:space-y-0">
        <div className="min-w-0 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="w-5 shrink-0 max-md:hidden" aria-hidden="true" />
              <Badge>{t('travel.stops.startBadge')}</Badge>
              <SolarSystemPicker
                value={fromId}
                onChange={onFromChange}
                footer={(close) =>
                  onFromReset && <UseGameLocationButton onReset={onFromReset} close={close} />
                }
                ariaLabel={t('travel.changeFrom', { current: fromTrigger })}
                triggerLabel={fromTrigger}
              />
            </div>
            {stops.length === 0 && (
              <>
                <span aria-hidden="true" className="text-text-dim">
                  →
                </span>
                <SolarSystemSearchField
                  autoFocus
                  className="min-w-[12rem] flex-1 md:max-w-sm"
                  ariaLabel={t('travel.stops.destinationLabel')}
                  exclude={taken}
                  places
                  onChange={(systemId, station) => {
                    setExpanded(true);
                    onStopsChange(
                      [...stops, { systemId, stationId: station?.id ?? null }],
                      station
                    );
                  }}
                />
              </>
            )}
          </div>
          {stops.length === 0 && quickPicks}
          {stops.length > 0 && (
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleDragEnd}
              accessibility={{
                announcements,
                screenReaderInstructions: { draggable: t('travel.stops.dragInstructions') },
              }}
            >
              <SortableContext items={rowIds} strategy={verticalListSortingStrategy}>
                <ol
                  aria-label={t('travel.stops.listLabel')}
                  data-stops-list
                  className="focus:outline-none"
                >
                  {stops.map(({ systemId, stationId }, index) => (
                    <StopRow
                      key={rowIds[index]}
                      rowId={rowIds[index]}
                      index={index}
                      name={nameOf(systemId, stationId)}
                      systemName={
                        stationId === null ? null : (systems?.get(systemId)?.name ?? null)
                      }
                      security={systems?.get(systemId)?.security ?? null}
                      onRemove={remove}
                      onMove={move}
                      count={stops.length}
                      reducedMotion={reducedMotion}
                    />
                  ))}
                </ol>
              </SortableContext>
            </DndContext>
          )}
          {stops.length > 0 && (
            <div className="space-y-1">
              <SolarSystemPicker
                value={null}
                places
                onChange={(systemId, station) => {
                  onStopsChange([...stops, { systemId, stationId: station?.id ?? null }], station);
                }}
                ariaLabel={t('travel.stops.addLabel')}
                triggerLabel={t('travel.stops.add')}
                disabled={full}
                exclude={taken}
                showSecurity
              />
              {full && (
                <p className="text-text-dim">{t('travel.stops.full', { count: MAX_STOPS })}</p>
              )}
            </div>
          )}
        </div>
        {(stops.length > 0 || shipField) && (
          <div className="divide-y divide-line border-t border-line pt-3 md:border-t-0 md:border-l md:pl-6 md:pt-0 [&>*+*]:pt-3 [&>*:not(:last-child)]:pb-3">
            {stops.length > 0 && (
              <StopOrderFields
                stopCount={stops.length}
                settings={settings}
                onSettingsChange={onSettingsChange}
                canOptimize={canOptimize}
                optimizeBlocked={optimizeBlocked}
                orderNote={orderNote}
              />
            )}
            {shipField && <div>{shipField}</div>}
          </div>
        )}
      </div>
    </CollapsiblePanel>
  );
}
