import { useId, useRef, useState, useSyncExternalStore, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import {
  Button,
  DisabledMenuItem,
  MenuCheckboxItem,
  MenuItem,
  MenuLabel,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuSub,
  MenuSubContent,
  MenuSubTrigger,
  Modal,
  OpenInNewTabMenuItem,
  RowActionsMenu,
  TextInput,
  useOpenAfterMenu,
} from '@/components/ui';
import { kindSumsAcrossCharacters } from './data/models';
import { useAccountCorporations } from '@/features/corp/accountCorporationsContext';
import { boardKey, readScope, useWidgetBoard } from './board';
import { useOverviewEdit } from './editContext';
import { getKind, rangeAppliesTo, showOf, widgetKeys } from './kinds';
import { LAYER_IDS, toggleHidden } from '@/engine/netWorth/series';
import { LAYER_LABEL_KEYS } from '@/features/netWorth/layerMeta';
import { CHARACTER_BOARD_ITEM_KINDS } from '@/engine/character/board';
import { kindHasFilterRow, toggleHiddenKind } from '@/features/character/calendarKindFilter';
import { KindGlyph } from '@/features/character/CalendarKindFilterMenu';
import { KIND_LABEL } from '@/features/character/calendarKindLabels';
import { useFeedStore } from './data/feedStoreContext';
import { TrendHubsMenuGroup, TrendItemsDialog } from './TrendPicks';
import { DEFAULT_PLEX_PER_30_DAYS } from '@/engine/omegaCoverage';
import {
  isPlexPlan,
  MAX_PLEX_PLAN,
  MAX_WIDGETS,
  CALENDAR_EVENTS_CHOICES,
  DEFAULT_RAIDS_RADIUS,
  RAIDS_RADII,
  RAIDS_WHERES,
  type RaidsWhere,
  corpScope,
  LEGACY_PROFIT_SOURCE,
  PROFIT_SOURCES,
  type ProfitSource,
  CAMPAIGN_FACTIONS,
  type CampaignFaction,
  rangesOf,
  type CalendarEventsChoice,
  type Widget,
  type WidgetScope,
} from './layout';
import type { WidgetShow, WidgetView } from './kinds';
import type { MenuTable } from './Widget';
import { COLUMN_BUDGET, shownPick, togglePick } from './tableModel';
import { DialogFooter } from '@/components/ui/DialogFooter';

function RenameDialog({
  widget,
  fallbackTitle,
  open,
  onClose,
}: {
  widget: Widget;
  fallbackTitle: string;
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { rename } = useOverviewEdit();
  const [draft, setDraft] = useState(widget.title ?? '');
  const inputRef = useRef<HTMLInputElement>(null);
  const hintId = useId();
  const labelId = useId();
  const currentTitle = widget.title ?? fallbackTitle;
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('overview.menu.renameTitle', { title: currentTitle })}
      initialFocusRef={inputRef}
    >
      <form
        className="grid gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          rename(widget.id, draft);
          onClose();
        }}
      >
        <label id={labelId} htmlFor={`${labelId}-field`} className="grid gap-1 text-xs">
          <span className="font-semibold">{t('overview.menu.renameLabel')}</span>
          <TextInput
            id={`${labelId}-field`}
            ref={inputRef}
            value={draft}
            maxLength={60}
            placeholder={fallbackTitle}
            aria-describedby={hintId}
            onChange={(event) => setDraft(event.target.value)}
          />
        </label>
        <p id={hintId} className="text-xs text-text-dim">
          {t('overview.menu.renameHint', { title: fallbackTitle })}
        </p>
        <DialogFooter>
          <Button type="button" onClick={onClose}>
            {t('overview.menu.renameCancel')}
          </Button>
          <Button type="submit" variant="primary">
            {t('overview.menu.renameSave')}
          </Button>
        </DialogFooter>
      </form>
    </Modal>
  );
}

function PlexPlanDialog({
  widget,
  title,
  open,
  onClose,
}: {
  widget: Widget;
  title: string;
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { setPlexPer30Days } = useOverviewEdit();
  const [draft, setDraft] = useState(String(widget.plexPer30Days ?? DEFAULT_PLEX_PER_30_DAYS));
  const inputRef = useRef<HTMLInputElement>(null);
  const hintId = useId();
  const fieldId = useId();
  const value = Number(draft);
  const valid = draft.trim() !== '' && isPlexPlan(value);
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('overview.menu.plexPlanTitle', { title })}
      initialFocusRef={inputRef}
    >
      <form
        className="grid gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (!valid) return;
          setPlexPer30Days(widget.id, value);
          onClose();
        }}
      >
        <label htmlFor={fieldId} className="grid gap-1 text-xs">
          <span className="font-semibold">{t('overview.menu.plexPlanLabel')}</span>
          <TextInput
            id={fieldId}
            ref={inputRef}
            type="number"
            inputMode="numeric"
            min={1}
            max={MAX_PLEX_PLAN}
            step={1}
            value={draft}
            aria-describedby={hintId}
            aria-invalid={!valid}
            onChange={(event) => setDraft(event.target.value)}
          />
        </label>
        <p id={hintId} className="text-xs text-text-dim">
          {t('overview.menu.plexPlanHint')}
        </p>
        <DialogFooter>
          <Button type="button" onClick={onClose}>
            {t('overview.menu.plexPlanCancel')}
          </Button>
          <Button
            type="submit"
            variant="primary"
            aria-disabled={!valid || undefined}
            aria-describedby={hintId}
          >
            {t('overview.menu.plexPlanSave')}
          </Button>
        </DialogFooter>
      </form>
    </Modal>
  );
}

function ColumnsSub({ widget, table }: { widget: Widget; table: MenuTable }) {
  const { t } = useTranslation();
  const edit = useOverviewEdit();
  const { columns, size } = table;
  const ticked = shownPick(columns, size, widget.columns);
  const budget = COLUMN_BUDGET[size];
  return (
    <MenuSub>
      <MenuSubTrigger>{t('overview.menu.columns')}</MenuSubTrigger>
      <MenuSubContent className="min-w-56">
        <MenuLabel>{columns[0]?.label || t('overview.menu.columnsFirst')}</MenuLabel>
        {columns.slice(1).map((column) => (
          <MenuCheckboxItem
            key={column.key}
            checked={ticked.includes(column.key)}
            disabled={ticked.length === 1 && ticked[0] === column.key}
            onSelect={(event) => event.preventDefault()}
            onCheckedChange={() =>
              edit.setColumns(widget.id, togglePick(columns, size, widget.columns, column.key))
            }
          >
            {column.label}
          </MenuCheckboxItem>
        ))}
        {Number.isFinite(budget) && (
          <p className="px-2 pb-1 text-xs text-text-dim">
            {t('overview.menu.columnsBudget', { count: budget - 1 })}
          </p>
        )}
        <MenuSeparator />
        {(widget.columns ?? []).length === 0 ? (
          <DisabledMenuItem reason={t('overview.menu.columnsAlreadyDefault')}>
            {t('overview.menu.columnsDefault')}
          </DisabledMenuItem>
        ) : (
          <MenuItem
            onSelect={(event) => {
              event.preventDefault();
              edit.setColumns(widget.id, []);
            }}
          >
            {t('overview.menu.columnsDefault')}
          </MenuItem>
        )}
      </MenuSubContent>
    </MenuSub>
  );
}

function RangeGroup({ widget }: { widget: Widget }) {
  const { t } = useTranslation();
  const edit = useOverviewEdit();
  const ranges = rangesOf(widget.kind);
  return (
    <>
      <MenuLabel>{t('overview.menu.range')}</MenuLabel>
      <MenuRadioGroup
        value={String(widget.range ?? getKind(widget.kind)?.defaultRange)}
        onValueChange={(next) => {
          const range = ranges.find((option) => String(option) === next);
          if (range !== undefined) edit.setRange(widget.id, range);
        }}
      >
        {ranges.map((range) => (
          <MenuRadioItem key={range} value={String(range)}>
            {range === 'all'
              ? t('overview.menu.rangeAll')
              : range === 365
                ? t('overview.menu.rangeYear')
                : t('overview.menu.rangeDays', { days: range })}
          </MenuRadioItem>
        ))}
      </MenuRadioGroup>
    </>
  );
}

function CalendarTypesSub({ widget }: { widget: Widget }) {
  const { t } = useTranslation();
  const edit = useOverviewEdit();
  const store = useFeedStore();
  const data = useSyncExternalStore(store.subscribe, () => store.get().calendar)?.data;
  const hidden = widget.hiddenKinds ?? [];
  const state = {
    hidden: new Set(hidden),
    readable: new Set(data?.readableKinds ?? []),
    reauth: new Set(data?.reauthKinds ?? []),
  };
  return (
    <MenuSub>
      <MenuSubTrigger>
        {hidden.length === 0
          ? t('overview.menu.types')
          : t('overview.menu.typesHidden', { count: hidden.length })}
      </MenuSubTrigger>
      <MenuSubContent className="min-w-56">
        {CHARACTER_BOARD_ITEM_KINDS.filter((kind) => kindHasFilterRow(kind, state)).map((kind) => (
          <MenuCheckboxItem
            key={kind}
            checked={!state.hidden.has(kind)}
            onSelect={(event) => event.preventDefault()}
            onCheckedChange={() => edit.setHiddenKinds(widget.id, toggleHiddenKind(hidden, kind))}
          >
            <KindGlyph kind={kind} />
            <span className="flex-1">{t(KIND_LABEL[kind])}</span>
          </MenuCheckboxItem>
        ))}
        <MenuSeparator />
        {hidden.length === 0 ? (
          <DisabledMenuItem reason={t('overview.menu.showAllNothingHidden')}>
            {t('calendar.filter.showAll')}
          </DisabledMenuItem>
        ) : (
          <MenuItem
            onSelect={(event) => {
              event.preventDefault();
              edit.setHiddenKinds(widget.id, []);
            }}
          >
            {t('calendar.filter.showAll')}
          </MenuItem>
        )}
      </MenuSubContent>
    </MenuSub>
  );
}

export function WidgetMenu({
  widget,
  to = null,
  table = null,
  inert = false,
  children,
}: {
  widget: Widget;
  to?: string | null;
  table?: MenuTable | null;
  inert?: boolean;
  children: ReactElement;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const edit = useOverviewEdit();
  const board = useWidgetBoard();
  const corporations = useAccountCorporations();
  const { run, onCloseAutoFocus } = useOpenAfterMenu();
  const [renaming, setRenaming] = useState(false);
  const [planning, setPlanning] = useState(false);
  const [picking, setPicking] = useState(false);
  const kind = getKind(widget.kind);
  if (!kind) return children;

  const fallbackTitle = t(widgetKeys(kind, widget.show).titleKey);
  const title = widget.title ?? fallbackTitle;
  const hasRange = rangeAppliesTo(kind, widget.show);
  const canSum = kindSumsAcrossCharacters(widget.kind, widget);
  const offersScope =
    board.characterScope === 'always' || (canSum && board.allScopeOffered(widget.kind));
  const scopeKey = board.id === 'corp' ? 'corp.grid.menu' : 'overview.menu';
  const onAll = offersScope && canSum && readScope(board, widget) !== 'header';
  const showSums = (show: WidgetShow) =>
    !onAll || kindSumsAcrossCharacters(widget.kind, { ...widget, show });
  const someShowsOff = kind.shows.some((show) => !showSums(show));
  const index = edit.layout.widgets.findIndex((w) => w.id === widget.id);
  const last = edit.layout.widgets.length - 1;

  const items = (
    <>
      {to !== null && !inert && (
        <>
          <MenuItem onSelect={() => navigate(to)}>
            {t('overview.menu.openPage', { title })}
          </MenuItem>
          <OpenInNewTabMenuItem href={to} />
          <MenuSeparator />
        </>
      )}
      {kind.shows.length > 1 && (
        <>
          <MenuLabel>{t('overview.menu.show')}</MenuLabel>
          <MenuRadioGroup
            value={showOf(kind, widget.show)}
            onValueChange={(next) => edit.setShow(widget.id, next as WidgetShow)}
          >
            {kind.shows.map((show) => (
              <MenuRadioItem key={show} value={show} disabled={!showSums(show)}>
                {t(`overview.menu.showChoice.${show}`)}
              </MenuRadioItem>
            ))}
          </MenuRadioGroup>
          {someShowsOff && (
            <p className="px-2 pb-1 text-xs text-text-dim">{t(`${scopeKey}.showsOnOne`)}</p>
          )}
          <MenuSeparator />
        </>
      )}
      {kind.views.length > 1 && (
        <>
          <MenuLabel>{t('overview.menu.view')}</MenuLabel>
          <MenuRadioGroup
            value={widget.view}
            onValueChange={(next) => edit.setView(widget.id, next as WidgetView)}
          >
            {kind.views.map((view) => (
              <MenuRadioItem key={view} value={view}>
                {t(`overview.menu.views.${view}`)}
              </MenuRadioItem>
            ))}
          </MenuRadioGroup>
          <MenuSeparator />
        </>
      )}
      {table && table.columns.length > 2 && (
        <>
          <ColumnsSub widget={widget} table={table} />
          <MenuSeparator />
        </>
      )}
      {offersScope && (
        <>
          <MenuLabel>{t(`${scopeKey}.character`)}</MenuLabel>
          <MenuRadioGroup
            value={widget.scope}
            onValueChange={(next) => edit.setScope(widget.id, next as WidgetScope)}
          >
            <MenuRadioItem value="header">{t(`${scopeKey}.header`)}</MenuRadioItem>
            <MenuRadioItem value="all" disabled={!canSum}>
              {t(`${scopeKey}.all`)}
            </MenuRadioItem>
            {board.id === 'corp' &&
              corporations.map((corporation) => (
                <MenuRadioItem key={corporation.id} value={corpScope(corporation.id)}>
                  {corporation.label.name}
                </MenuRadioItem>
              ))}
          </MenuRadioGroup>
          {!canSum && (
            <p className="px-2 pb-1 text-xs text-text-dim">{t('overview.menu.nameOnly')}</p>
          )}
        </>
      )}
      {hasRange && !kind.hasCalendarEvents && (
        <>
          {offersScope && <MenuSeparator />}
          <RangeGroup widget={widget} />
        </>
      )}
      {kind.hasCalendarEvents && (
        <>
          <MenuSeparator />
          <CalendarTypesSub widget={widget} />
          <MenuLabel>{t('overview.menu.events')}</MenuLabel>
          <MenuRadioGroup
            value={widget.calendarEvents ?? 'committed'}
            onValueChange={(next) =>
              edit.setCalendarEvents(widget.id, next as CalendarEventsChoice)
            }
          >
            {CALENDAR_EVENTS_CHOICES.map((choice) => (
              <MenuRadioItem key={choice} value={choice}>
                {t(`overview.menu.eventsChoice.${choice}`)}
              </MenuRadioItem>
            ))}
          </MenuRadioGroup>
          {hasRange && (
            <>
              <MenuSeparator />
              <RangeGroup widget={widget} />
            </>
          )}
        </>
      )}
      {kind.hasRaidsWhere && (
        <>
          <MenuSeparator />
          <MenuLabel>{t('overview.menu.where')}</MenuLabel>
          <MenuRadioGroup
            value={widget.raidsWhere ?? 'alliance'}
            onValueChange={(next) => edit.setRaidsWhere(widget.id, next as RaidsWhere)}
          >
            {RAIDS_WHERES.map((where) => (
              <MenuRadioItem key={where} value={where}>
                {t(`overview.menu.whereChoice.${where}`)}
              </MenuRadioItem>
            ))}
          </MenuRadioGroup>
          {widget.raidsWhere === 'near' && (
            <>
              <MenuLabel>{t('overview.menu.radius')}</MenuLabel>
              <MenuRadioGroup
                value={String(widget.raidsRadius ?? DEFAULT_RAIDS_RADIUS)}
                onValueChange={(next) => edit.setRaidsRadius(widget.id, Number(next))}
              >
                {RAIDS_RADII.map((jumps) => (
                  <MenuRadioItem key={jumps} value={String(jumps)}>
                    {t('overview.menu.radiusJumps', { count: jumps })}
                  </MenuRadioItem>
                ))}
              </MenuRadioGroup>
            </>
          )}
        </>
      )}
      {kind.hasProfitSource && (
        <>
          <MenuSeparator />
          <MenuLabel>{t('overview.menu.profitSource')}</MenuLabel>
          <MenuRadioGroup
            value={widget.profitSource ?? LEGACY_PROFIT_SOURCE}
            onValueChange={(next) => edit.setProfitSource(widget.id, next as ProfitSource)}
          >
            {PROFIT_SOURCES.map((source) => (
              <MenuRadioItem key={source} value={source}>
                {t(`overview.menu.profitSourceChoice.${source}`)}
              </MenuRadioItem>
            ))}
          </MenuRadioGroup>
        </>
      )}
      {kind.hasCampaignFaction && (
        <>
          <MenuSeparator />
          <MenuSub>
            <MenuSubTrigger>
              {t('overview.menu.factionCurrent', {
                faction: t(`overview.menu.factionChoice.${widget.campaignFaction ?? 'all'}`),
              })}
            </MenuSubTrigger>
            <MenuSubContent>
              <MenuRadioGroup
                value={widget.campaignFaction ?? 'all'}
                onValueChange={(next) =>
                  edit.setCampaignFaction(widget.id, next as CampaignFaction)
                }
              >
                {CAMPAIGN_FACTIONS.map((faction) => (
                  <MenuRadioItem key={faction} value={faction}>
                    {t(`overview.menu.factionChoice.${faction}`)}
                  </MenuRadioItem>
                ))}
              </MenuRadioGroup>
            </MenuSubContent>
          </MenuSub>
        </>
      )}
      {kind.hasLayerPicker && (
        <>
          <MenuSeparator />
          <MenuLabel>{t('overview.menu.layers')}</MenuLabel>
          {LAYER_IDS.map((id) => {
            const hidden = widget.hiddenLayers ?? [];
            const on = !hidden.includes(id);
            return (
              <MenuCheckboxItem
                key={id}
                checked={on}
                disabled={on && toggleHidden(hidden, id, LAYER_IDS) === hidden}
                onSelect={(event) => event.preventDefault()}
                onCheckedChange={(next) =>
                  next === on
                    ? undefined
                    : edit.setHiddenLayers(widget.id, [...toggleHidden(hidden, id, LAYER_IDS)])
                }
              >
                {t(LAYER_LABEL_KEYS[id])}
              </MenuCheckboxItem>
            );
          })}
        </>
      )}
      {kind.hasTrendSources && (
        <>
          <MenuSeparator />
          <TrendHubsMenuGroup widget={widget} />
          <MenuSeparator />
          <MenuItem onSelect={() => run(() => (inert ? undefined : setPicking(true)))}>
            {t('overview.menu.trendItems')}
          </MenuItem>
        </>
      )}
      {kind.hasPlexPlan && (
        <>
          <MenuSeparator />
          <MenuItem onSelect={() => run(() => (inert ? undefined : setPlanning(true)))}>
            {t('overview.menu.plexPlan')}
          </MenuItem>
        </>
      )}
      {(offersScope ||
        hasRange ||
        kind.hasCalendarEvents ||
        kind.hasRaidsWhere ||
        kind.hasProfitSource ||
        kind.hasCampaignFaction ||
        kind.hasLayerPicker ||
        kind.hasTrendSources ||
        kind.hasPlexPlan) && <MenuSeparator />}
      <MenuItem onSelect={() => run(() => (inert ? undefined : setRenaming(true)))}>
        {t('overview.menu.rename')}
      </MenuItem>
      {edit.layout.widgets.length >= MAX_WIDGETS ? (
        <DisabledMenuItem reason={t('overview.menu.duplicateAtLimit')}>
          {t('overview.menu.duplicate')}
        </DisabledMenuItem>
      ) : (
        <MenuItem onSelect={() => edit.duplicate(widget.id)}>
          {t('overview.menu.duplicate')}
        </MenuItem>
      )}
      {index <= 0 ? (
        <DisabledMenuItem reason={t('overview.menu.alreadyTop')}>
          {t('overview.menu.top')}
        </DisabledMenuItem>
      ) : (
        <MenuItem onSelect={() => edit.moveEdge(widget.id, 'top')}>
          {t('overview.menu.top')}
        </MenuItem>
      )}
      {index < 0 || index >= last ? (
        <DisabledMenuItem reason={t('overview.menu.alreadyBottom')}>
          {t('overview.menu.bottom')}
        </DisabledMenuItem>
      ) : (
        <MenuItem onSelect={() => edit.moveEdge(widget.id, 'bottom')}>
          {t('overview.menu.bottom')}
        </MenuItem>
      )}
      <MenuCheckboxItem
        checked={widget.showOnPhone}
        onCheckedChange={(next) => edit.setShowOnPhone(widget.id, next === true)}
      >
        {t('overview.menu.phone')}
      </MenuCheckboxItem>
      <MenuSeparator />
      <MenuItem className="text-danger" onSelect={() => edit.remove(widget.id)}>
        {t(boardKey(board, 'menu.remove'))}
      </MenuItem>
    </>
  );

  return (
    <>
      <RowActionsMenu
        name={title}
        items={items}
        onCloseAutoFocus={onCloseAutoFocus}
        modal={!inert}
        linksKeepBrowserMenu
      >
        {children}
      </RowActionsMenu>
      {picking && (
        <TrendItemsDialog
          key={(widget.trendItems ?? []).join(',')}
          widget={widget}
          title={title}
          open
          onClose={() => setPicking(false)}
        />
      )}
      {planning && (
        <PlexPlanDialog widget={widget} title={title} open onClose={() => setPlanning(false)} />
      )}
      {renaming && (
        <RenameDialog
          key={widget.title ?? ''}
          widget={widget}
          fallbackTitle={fallbackTitle}
          open
          onClose={() => setRenaming(false)}
        />
      )}
    </>
  );
}
