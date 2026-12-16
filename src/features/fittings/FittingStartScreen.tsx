import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import { VisitorSignInCard } from './VisitorSignInCard';
import { LiveNote } from '@/components/ui/LiveStatus';
import {
  focusRingInsetClassName,
  rowInteractiveClassName,
  selectedRowClassName,
} from '@/components/ui/controlStyles';
import { cx } from '@/lib/cx';
import {
  Fragment,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
  type Ref,
  type ReactNode,
} from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Button,
  DataAgeBadge,
  EmptyState,
  IconButton,
  InfoTooltip,
  PageHeader,
  RowActionsMenu,
  RowMoreActions,
  SearchInput,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Spinner,
  TabPanel,
  Tooltip,
} from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { GrantBanner } from '@/app/GrantNote';
import type { FittingRecord } from '@/db';
import { esiFittingToFitting } from '@/engine/fittings/esiFittingMapper';
import {
  effectiveSource,
  filterBySource,
  filterMyFittings,
  groupByHull,
  LIBRARY_SOURCES,
  librarySources,
  type LibrarySource,
  type LibrarySourcePick,
} from '@/engine/fittings/myFittings';
import { useIsPhone } from '@/lib/useIsPhone';
import { useIsDesktop } from '@/lib/useIsDesktop';
import { NO_HOVER_QUERY, useMediaQuery } from '@/lib/useMediaQuery';
import { formatTimestamp } from '@/lib/timestamp';
import { useTimeZone } from '@/lib/timeFormat';
import { enumParam, textParam } from '@/lib/urlState';
import { useUrlParam } from '@/lib/useUrlState';
import { warmDogmaEngine } from './dogmaFittingEngine';
import { FittingPreview } from './FittingPreview';
import { ImportFittingCard, ImportFittingDialog } from './FittingStartDialogs';
import { NewHullPreview } from './NewHullPreview';
import { useHullCatalogue } from './useHullCatalogue';
import { FittingLibraryEmpty } from './FittingLibraryEmpty';
import type { LoadedFitting } from '@/engine/fittings/load';
import { searchHulls, type HullEntry, type StartHull } from '@/engine/fittings/hullCatalogue';
import { setFittingNotes } from './myFittings';
import { FittingExportNotice } from './FittingExportMenu';
import { DeleteFittingModal, RenameFittingModal } from './SavedFittingModals';
import { useLibraryRowActions } from './useLibraryRowActions';
import { fittingCompareHref } from './fittingRoutes';
import type { FittingCatalogue } from './useFittingCatalogue';
import type { FittingLibrarySource } from './useFittingPicker';
import {
  inGameRows,
  savedRows,
  useActiveFitting,
  useCommunityFittings,
  useInGameFittings,
  useSavedFittings,
  type LibraryRow,
} from './useLibraryFittings';
import { useCorpDoctrineFittings } from './corpDoctrineFittings';

interface FittingStartScreenProps {
  workspace: FittingLibrarySource;
  catalogue: FittingCatalogue | null;
  characterId: number | null;
  inGameKey: number;
  variant?: 'page' | 'dialog';
  preview?: boolean;
  onStartHull?: (hull: StartHull) => void;
  importInline?: boolean;
  rowMenus?: boolean;
  onOpened?: () => void;
  pageTitle?: string;
  pageTabs?: ReactNode;
  pageTabsPanel?: { tabsId: string; tabId: string };
  searchRef?: Ref<HTMLInputElement>;
}

export const LIST_PREVIEW_DELAY_MS = 275;

const MAX_NEW_HULLS = 8;
const hullRowId = (hull: HullEntry) => `hull:${hull.typeId}`;

type Selection =
  { kind: 'row'; id: string; row: LibraryRow } | { kind: 'hull'; id: string; hull: HullEntry };

function pickSelection(
  rows: readonly LibraryRow[],
  hulls: readonly HullEntry[],
  selectedId: string | null
): Selection | null {
  const hull = hulls.find((candidate) => hullRowId(candidate) === selectedId);
  if (hull) return { kind: 'hull', id: hullRowId(hull), hull };
  const row = rows.find((candidate) => candidate.id === selectedId) ?? rows[0];
  if (row) return { kind: 'row', id: row.id, row };
  return hulls[0] ? { kind: 'hull', id: hullRowId(hulls[0]), hull: hulls[0] } : null;
}
const QUERY_KEY = 'q';
const QUERY_PARAM = textParam();
const SOURCE_KEY = 'source';
const SOURCE_PARAM = enumParam(['all', ...LIBRARY_SOURCES] as const, 'all');
const SOURCE_LABEL: Record<LibrarySourcePick, string> = {
  all: 'fittings.start.allSources',
  saved: 'fittings.start.sourceSaved',
  inGame: 'fittings.start.sourceInGame',
  shared: 'fittings.start.sourceShared',
  doctrine: 'fittings.start.sourceDoctrine',
};

function MaybeTabPanel({
  panel,
  children,
}: {
  panel?: { tabsId: string; tabId: string };
  children: ReactNode;
}) {
  if (!panel) return <>{children}</>;
  return (
    <TabPanel {...panel} className="space-y-3">
      {children}
    </TabPanel>
  );
}

export function FittingStartScreen({
  workspace,
  catalogue,
  characterId,
  inGameKey,
  variant = 'page',
  preview = variant === 'page',
  onStartHull,
  importInline = false,
  rowMenus = true,
  onOpened,
  pageTitle,
  pageTabs,
  pageTabsPanel,
  searchRef,
}: FittingStartScreenProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const isPhone = useIsPhone();
  const page = variant === 'page';
  const noHover = useMediaQuery(NO_HOVER_QUERY);
  const lgUp = useIsDesktop();
  const previewing = preview && !isPhone && !noHover && lgUp;
  const [urlQuery, setUrlQuery] = useUrlParam(QUERY_KEY, QUERY_PARAM);
  const [dialogQuery, setDialogQuery] = useState('');
  const query = page ? urlQuery : dialogQuery;
  const setQuery = page ? setUrlQuery : setDialogQuery;
  const [urlSource, setUrlSource] = useUrlParam(SOURCE_KEY, SOURCE_PARAM);
  const [dialogSource, setDialogSource] = useState<LibrarySourcePick>('all');
  const pickedSource = page ? urlSource : dialogSource;
  const setSource = page ? setUrlSource : setDialogSource;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const hover = useRef<{ rowId: string; timer: ReturnType<typeof setTimeout> } | null>(null);
  const cancelHover = () => {
    clearTimeout(hover.current?.timer);
    hover.current = null;
  };
  useEffect(() => () => clearTimeout(hover.current?.timer), []);
  const [importOpen, setImportOpen] = useState(page && workspace.shareError !== null);
  const [renaming, setRenaming] = useState<FittingRecord | null>(null);
  const [deleting, setDeleting] = useState<FittingRecord | null>(null);

  const [seenShareError, setSeenShareError] = useState(workspace.shareError);
  if (workspace.shareError !== seenShareError) {
    setSeenShareError(workspace.shareError);
    if (page && workspace.shareError !== null) setImportOpen(true);
  }

  useEffect(() => {
    warmDogmaEngine();
  }, []);

  const saved = useSavedFittings(characterId);
  const inGame = useInGameFittings(characterId);
  const community = useCommunityFittings(characterId);
  const active = useActiveFitting(characterId);
  const doctrine = useCorpDoctrineFittings(characterId);
  const timeZone = useTimeZone();
  const hasCharacter = characterId !== null;
  const { refresh: refreshInGame } = inGame;
  useEffect(() => {
    if (inGameKey > 0 && hasCharacter) void refreshInGame();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refresh() is recreated every render; the key is the trigger
  }, [inGameKey]);

  const rows = useMemo<LibraryRow[]>(
    () => [
      ...savedRows(saved.records, saved.hulls),
      ...(hasCharacter
        ? inGameRows(inGame.result?.data ?? [], inGame.hullNames, (id) =>
            t('common.unknownType', { id })
          )
        : []),
      ...(hasCharacter ? community.rows : []),
      ...(hasCharacter ? doctrine.rows : []),
    ],
    [
      saved.records,
      saved.hulls,
      inGame.result,
      inGame.hullNames,
      community.rows,
      doctrine.rows,
      hasCharacter,
      t,
    ]
  );
  const sources = useMemo<LibrarySource[]>(
    () => librarySources(active.row ? [...rows, active.row] : rows),
    [rows, active.row]
  );
  const source = effectiveSource(pickedSource, sources);
  const groups = useMemo(
    () => groupByHull(filterMyFittings(filterBySource(rows, source), query)),
    [rows, source, query]
  );
  const activeShown = useMemo(
    () => (active.row ? filterMyFittings(filterBySource([active.row], source), query) : []),
    [active.row, source, query]
  );
  const visible = useMemo(
    () => [...activeShown, ...groups.flatMap((group) => group.rows)],
    [activeShown, groups]
  );
  const hasRows = rows.length > 0 || active.row !== null;
  const searching = query.trim() !== '';
  const showNew = onStartHull !== undefined;
  const hulls = useHullCatalogue(catalogue);
  const hullMatches = useMemo(
    () =>
      showNew && searching && source === 'all'
        ? searchHulls(hulls, query).flatMap((hullClass) => hullClass.hulls)
        : [],
    [showNew, searching, source, hulls, query]
  );
  const hullRows = hullMatches.slice(0, MAX_NEW_HULLS);
  const selection = pickSelection(visible, hullRows, selectedId);
  const selected = selection?.kind === 'row' ? selection.row : null;
  const previewHull = selection?.kind === 'hull' ? selection.hull : null;
  const [openedHull, setOpenedHull] = useState<HullEntry | null>(null);
  const navigableIds = [...visible.map((row) => row.id), ...hullRows.map(hullRowId)];

  function open(row: LibraryRow) {
    if (row.source === 'saved') workspace.openSaved(row.record);
    else if (row.source === 'shared') workspace.openCode({ name: row.name, code: row.shared.code });
    else if (row.source === 'doctrine') workspace.openCode({ name: row.name, code: row.code });
    else if (row.source === 'active')
      void workspace.openLoaded({
        kind: 'fitting',
        source: 'in-game',
        fitting: row.fitting,
        unresolved: [],
      });
    else void workspace.openLoaded(esiFittingToFitting(row.inGame));
    onOpened?.();
  }

  const rowActions = useLibraryRowActions({
    characterId,
    sharing: {
      communities: community.communities,
      mine: community.mine,
      onChanged: () => void community.refresh(),
    },
    onOpen: open,
    onRename: (row) => setRenaming(row.record),
    onDelete: (row) => setDeleting(row.record),
    onSavedToEve: () => void refreshInGame(),
  });

  const inGameStatus =
    hasCharacter && inGame.granted === false ? (
      <GrantBanner characterId={characterId} endpoints={['getCharacterFittings']} />
    ) : hasCharacter && inGame.error ? (
      <p className="text-xs text-warning">{t('common.loadFailedHint')}</p>
    ) : null;

  const savedPending =
    hasCharacter && (saved.records === undefined || saved.hulls.size < saved.records.length);
  const loading =
    savedPending ||
    (hasCharacter && (inGame.granted === undefined || (inGame.loading && !inGame.result)));
  const sourcesSettled =
    !loading && !active.pending && (!hasCharacter || (community.settled && doctrine.settled));
  const urlSourceDead = page && sourcesSettled && urlSource !== 'all' && urlSource !== source;
  useEffect(() => {
    if (urlSourceDead) setUrlSource('all');
  }, [urlSourceDead, setUrlSource]);

  const refreshInGameButton =
    hasCharacter && inGame.granted === true ? (
      <IconButton
        size="md"
        icon={<Icon.Refresh />}
        label={t('fittings.inGame.refresh')}
        onClick={() => {
          void inGame.refresh();
          void active.refresh();
          void doctrine.refresh();
        }}
        busy={inGame.loading}
      />
    ) : null;

  const startHull = (hull: StartHull) => {
    onStartHull?.(hull);
    onOpened?.();
  };
  const openPopular = async (loaded: LoadedFitting) => {
    await workspace.openLoaded(loaded);
    onOpened?.();
  };

  if (openedHull && !previewing) {
    return (
      <div className="space-y-3">
        <Button onClick={() => setOpenedHull(null)}>
          <Icon.Back aria-hidden />
          {t('fittings.start.backToList')}
        </Button>
        <NewHullPreview
          hull={openedHull}
          characterId={characterId}
          onStart={() => startHull(openedHull)}
          onOpenPopular={openPopular}
        />
      </div>
    );
  }

  if (importInline && importOpen) {
    return (
      <div className="space-y-3">
        <Button onClick={() => setImportOpen(false)}>
          <Icon.Back aria-hidden />
          {t('fittings.start.backToList')}
        </Button>
        <ImportFittingCard workspace={workspace} onOpened={onOpened} />
      </div>
    );
  }

  const rowButtonProps = (id: string, isSelected: boolean) => ({
    'data-row-id': id,
    'data-inline-height': 'exempt',
    'aria-current': isSelected || undefined,
    onFocus: previewing
      ? () => {
          cancelHover();
          setSelectedId(id);
        }
      : undefined,
    onPointerMove: previewing
      ? (event: PointerEvent<HTMLButtonElement>) => {
          if (event.pointerType === 'touch' || isSelected) return;
          if (hover.current?.rowId === id) return;
          cancelHover();
          hover.current = {
            rowId: id,
            timer: setTimeout(() => setSelectedId(id), LIST_PREVIEW_DELAY_MS),
          };
        }
      : undefined,
    onPointerLeave: previewing ? cancelHover : undefined,
    className: cx(
      'group flex min-h-9 min-w-0 flex-1 items-center gap-2 px-3 text-left text-sm',
      rowInteractiveClassName,
      focusRingInsetClassName,
      isSelected ? `${selectedRowClassName} text-accent` : 'border-l-2 border-l-transparent'
    ),
  });

  const renderHullRow = (hull: HullEntry) => {
    const id = hullRowId(hull);
    return (
      <li key={id} className="flex items-center">
        <button
          type="button"
          onClick={() => (previewing ? startHull(hull) : setOpenedHull(hull))}
          {...rowButtonProps(id, previewing && selection?.id === id)}
        >
          <span className="min-w-0 flex-1 py-1">
            <span className="block truncate">{hull.name}</span>
            <span className="block truncate text-xs text-text-dim">{hull.group}</span>
          </span>
          <span className="shrink-0 text-[0.6875rem] tracking-widest text-text-dim uppercase">
            {t('fittings.start.sourceNew')}
          </span>
          {!previewing && (
            <Icon.Descend
              aria-hidden
              className="shrink-0 text-text-faint group-hover:text-accent"
            />
          )}
        </button>
        {rowMenus && <span aria-hidden className="w-8 shrink-0" />}
      </li>
    );
  };

  const renderRow = (row: LibraryRow) => {
    const isSelected = previewing && selection?.id === row.id;
    const item = (
      <li className="flex items-center">
        <button type="button" onClick={() => open(row)} {...rowButtonProps(row.id, isSelected)}>
          <span className="min-w-0 flex-1 py-1">
            <span className="block truncate">{row.name}</span>
            {row.source === 'shared' && (
              <span className="block truncate text-xs text-text-dim">
                {[row.sharer ?? t('fittings.share.unknownSharer'), row.communityNames.join(', ')]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            )}
            {row.source === 'doctrine' && row.legacy && !previewing && (
              <span className="block text-xs text-text-dim">
                {t('fittings.start.doctrineLegacy')}
              </span>
            )}
            {row.source === 'active' && row.hull !== row.name && (
              <span className="block truncate text-xs text-text-dim">{row.hull}</span>
            )}
          </span>
          {row.source === 'shared' ? (
            <Tooltip
              content={t(
                row.shared.source === 'game'
                  ? 'fittings.share.tooltipAsOf'
                  : 'fittings.share.tooltipUpdated',
                {
                  name: row.sharer ?? t('fittings.share.unknownSharer'),
                  communities: row.communityNames.join(', '),
                  when: formatTimestamp(new Date(row.shared.updatedAt), timeZone),
                }
              )}
            >
              <span tabIndex={0} className="shrink-0 text-text-dim">
                <Icon.NavCommunities aria-label={t('fittings.share.sourceLabel')} role="img" />
              </span>
            </Tooltip>
          ) : row.source === 'active' ? null : (
            <span className="shrink-0 text-[0.6875rem] tracking-widest text-text-dim uppercase">
              {row.source === 'saved'
                ? t('fittings.start.sourceSaved')
                : row.source === 'doctrine'
                  ? t('fittings.start.sourceDoctrine')
                  : t('fittings.start.sourceInGame')}
            </span>
          )}
          {!previewing && !rowMenus && (
            <Icon.Descend
              aria-hidden
              className="shrink-0 text-text-faint group-hover:text-accent"
            />
          )}
        </button>
        {rowMenus && <RowMoreActions className="shrink-0" />}
      </li>
    );
    return rowMenus ? (
      <RowActionsMenu key={row.id} name={row.name} items={rowActions.itemsFor(row)}>
        {item}
      </RowActionsMenu>
    ) : (
      <Fragment key={row.id}>{item}</Fragment>
    );
  };

  const listHeight = !previewing
    ? ''
    : page
      ? 'max-h-72 lg:h-[calc(100dvh-11rem)] lg:max-h-none'
      : 'max-h-72 lg:h-[calc(90dvh-8rem)] lg:max-h-none';
  const showImport = page || importInline;

  return (
    <div className={cx('space-y-3', pageTitle && 'mx-auto max-w-page')}>
      {pageTitle && (
        <PageHeader
          title={pageTitle}
          meta={
            hasCharacter && inGame.granted === true && inGame.result ? (
              <DataAgeBadge date={inGame.result.fetchedAt} expiresAt={inGame.result.expiresAt} />
            ) : undefined
          }
          actions={refreshInGameButton ?? undefined}
        />
      )}
      {pageTabs}
      <MaybeTabPanel panel={pageTabsPanel}>
        {!hasCharacter && <VisitorSignInCard>{t('fittings.start.visitorSaved')}</VisitorSignInCard>}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex min-w-64 flex-1 gap-2">
            <div className="min-w-0 flex-1">
              <SearchInput
                ref={searchRef}
                aria-label={t('fittings.start.searchFittings')}
                placeholder={t('fittings.start.searchFittingsPlaceholder')}
                value={query}
                onChange={(event) => {
                  setSelectedId(null);
                  setQuery(event.target.value);
                }}
                pageSearch={page}
              />
            </div>
            {sources.length > 1 && (
              <Select
                value={source}
                onValueChange={(value) => {
                  setSelectedId(null);
                  setSource(value as LibrarySourcePick);
                }}
              >
                <SelectTrigger
                  active={source !== 'all'}
                  aria-label={t('fittings.start.sourceFilter')}
                  className="w-32 shrink-0"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(['all', ...sources] as const).map((option) => (
                    <SelectItem key={option} value={option}>
                      {t(SOURCE_LABEL[option])}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            {showImport && (
              <IconButton
                size="md"
                icon={<Icon.ImportClipboard />}
                label={t('fittings.start.importAction')}
                onClick={() => setImportOpen(true)}
              />
            )}
          </div>
          {!pageTitle && refreshInGameButton}
        </div>

        {inGameStatus}
        <FittingExportNotice notice={rowActions.notice} />
        {importInline && workspace.tooLargeToShare && (
          <LiveNote className="text-xs text-warning">{t('fittings.load.tooLargeToShare')}</LiveNote>
        )}

        {active.pending || (loading && !hasRows) ? (
          <Spinner block="panel" label={t('common.loading')} />
        ) : !hasRows && hullRows.length === 0 ? (
          showNew ? (
            <FittingLibraryEmpty onStartHull={startHull} />
          ) : (
            <EmptyState
              title={t('fittings.start.emptyTitle')}
              hint={t('fittings.start.emptyHintList')}
            />
          )
        ) : (
          <div
            className={`grid grid-cols-1 items-start gap-3 ${previewing ? 'lg:grid-cols-[minmax(18rem,22rem)_minmax(0,1fr)]' : ''}`}
          >
            <nav
              aria-label={t('fittings.start.listLabel')}
              className={`overflow-y-auto border border-line bg-panel ${listHeight}`}
              onKeyDown={(event) => {
                if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
                const focusedId = document.activeElement
                  ?.closest('li')
                  ?.querySelector<HTMLElement>('[data-row-id]')?.dataset.rowId;
                const from = navigableIds.findIndex((id) => id === focusedId);
                const next = navigableIds[from + (event.key === 'ArrowDown' ? 1 : -1)];
                if (!next) return;
                event.preventDefault();
                event.currentTarget
                  .querySelector<HTMLElement>(`[data-row-id="${CSS.escape(next)}"]`)
                  ?.focus();
              }}
            >
              {searching && (
                <LiveNote className="border-b border-line px-3 py-2 text-xs text-text-dim">
                  {t('fittings.start.matches', { count: visible.length + hullMatches.length })}
                </LiveNote>
              )}
              {visible.length === 0 &&
                hullRows.length === 0 &&
                (source === 'all' ? (
                  <EmptyState title={t('fittings.start.noMatches')} />
                ) : (
                  <EmptyState
                    title={t('fittings.start.noMatchesInSource', {
                      source: t(SOURCE_LABEL[source]),
                    })}
                    action={
                      <Button size="sm" onClick={() => setSource('all')}>
                        {t('fittings.start.showAllSources')}
                      </Button>
                    }
                  />
                ))}
              {activeShown.length > 0 && (
                <section className="pb-1">
                  <div className="flex items-center gap-1.5 px-3 pt-3 pb-1">
                    <h3 className={eyebrowClassName}>{t('fittings.start.activeHeading')}</h3>
                    <InfoTooltip
                      label={t('fittings.start.activeLagLabel')}
                      content={t('fittings.start.activeLag')}
                    />
                  </div>
                  <ul>{activeShown.map(renderRow)}</ul>
                </section>
              )}
              {groups.map((group) => (
                <section key={group.hull ?? ''} className="pb-1">
                  <h3 className={cx(eyebrowClassName, 'px-3 pt-3 pb-1')}>
                    {group.hull ?? t('fittings.myFittings.unknownHull')}
                  </h3>
                  <ul>{group.rows.map(renderRow)}</ul>
                </section>
              ))}
              {hullRows.length > 0 && (
                <section
                  className={cx('pb-1', visible.length > 0 && 'mt-2 border-t border-line-bright')}
                >
                  <h3 className={cx(eyebrowClassName, 'px-3 pt-3 pb-1')}>
                    {t('fittings.start.newHullsHeading')}
                  </h3>
                  <ul>{hullRows.map(renderHullRow)}</ul>
                  {hullMatches.length > hullRows.length && (
                    <p className="px-3 py-2 text-xs text-text-dim">
                      {t('fittings.start.moreHulls', {
                        count: hullMatches.length - hullRows.length,
                      })}
                    </p>
                  )}
                </section>
              )}
            </nav>
            {previewing &&
              (previewHull ? (
                <NewHullPreview
                  hull={previewHull}
                  characterId={characterId}
                  onStart={() => startHull(previewHull)}
                  onOpenPopular={openPopular}
                />
              ) : selected ? (
                <FittingPreview
                  row={selected}
                  catalogue={catalogue}
                  characterId={characterId}
                  onOpen={() => open(selected)}
                  onCompare={(code) =>
                    void navigate(fittingCompareHref(`f=${encodeURIComponent(code)}`))
                  }
                  onRename={() => selected.source === 'saved' && setRenaming(selected.record)}
                  onDelete={() => selected.source === 'saved' && setDeleting(selected.record)}
                  onSaveNotes={(notes) =>
                    selected.source === 'saved' && void setFittingNotes(selected.record, notes)
                  }
                />
              ) : (
                <p className="text-sm text-text-dim">{t('fittings.start.pickToPreview')}</p>
              ))}
          </div>
        )}
      </MaybeTabPanel>

      {page && (
        <ImportFittingDialog
          open={importOpen}
          onClose={() => setImportOpen(false)}
          workspace={workspace}
          onOpened={() => {
            setImportOpen(false);
            onOpened?.();
          }}
        />
      )}
      <RenameFittingModal record={renaming} onClose={() => setRenaming(null)} />
      <DeleteFittingModal record={deleting} onClose={() => setDeleting(null)} />
      {rowActions.dialog}
    </div>
  );
}
