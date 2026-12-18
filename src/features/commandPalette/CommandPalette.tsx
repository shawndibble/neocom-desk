import { formatCount } from '@/lib/formatCount';
import { marketItemUrl } from '@/engine/market/urlState';
import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type KeyboardEvent,
  type RefObject,
} from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { useCharacters, useCharactersOrLoading } from '@/features/character/useCharacters';
import { EmptyState, LiveStatus, Modal, SearchInput, Spinner } from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import {
  activeOptionClassName,
  focusRingClassName,
  interactiveClassName,
  rowInteractiveClassName,
} from '@/components/ui/controlStyles';
import { COARSE_POINTER_QUERY, MD_UP_QUERY, useMediaQuery } from '@/lib/useMediaQuery';
import { cx } from '@/lib/cx';
import { moveHighlight, type ComboboxNavKey } from '@/lib/comboboxNav';
import { useEndpointsGranted } from '@/app/useGrantedScopes';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { beginAddCharacterLogin } from '@/app/loginFlow';
import { routePaste } from '@/app/pasteRouting';
import { SETTINGS_SEARCH_KEYS } from '@/app/settingsSearchKeys';
import { listNavDestinations, NAV_LOCK_PATHS, type NavDestination } from '@/app/navDestinations';
import { recentNavFor, viewPathFor } from '@/app/navRail';
import { useRecentNav } from '@/app/navPreferences';
import { useLockedRoutes } from '@/app/useGrantedScopes';
import { useCorpViewCapabilities } from '@/features/corp/useCorpViewCapabilities';
import { useHiddenTabPaths } from '@/app/useHiddenTabPaths';
import { useCorpNavVisible } from '@/features/corp/useCorpNavVisible';
import { useSrpNavVisible } from '@/features/corp/srp/useSrpNavVisible';
import { openPublicInfoModal } from '@/stores/publicInfoModal';
import { CONTACT_TYPE_KEY } from '@/features/character/contactsFilter';
import {
  createContactsProvider,
  loadPaletteContacts,
  type PaletteContact,
} from './contactsProvider';
import { createAssetsProvider, loadPaletteAssets, type PaletteAsset } from './assetsProvider';
import { CharacterScopeReadout } from '@/features/character/CharacterScopeReadout';
import { createMarketItemsProvider, marketItemCatalogue } from './marketItems';
import { loadLpCorporations, loadSolarSystems } from '@/sde/loadMarketSde';
import { loadShipTree } from '@/sde/loadSde';
import { createShipsProvider } from './shipsProvider';
import { createPlacesProvider } from './placesProvider';
import { createPilotsProvider } from './pilotsProvider';
import { PaletteLoginPrompt } from './PaletteLoginPrompt';
import { PILOT_SEARCH_ENDPOINTS, searchPilots } from '@/features/travel/pilotLookup';
import { GrantMissingLink } from '@/app/GrantMissingLink';
import { useCharacterLacksEndpoints } from '@/app/useGrantedScopes';
import { useOnline } from '@/stores/network';
import { setWaypointsInGame } from '@/features/travel/sendWaypoints';
import {
  WAYPOINT_ENDPOINTS,
  WAYPOINT_GROUPS,
  waypointOutcome,
} from '@/features/travel/waypointOutcome';
import { routeToHref } from '@/features/route/routeSafetyLink';
import { searchKnownPlaces } from '@/features/places/placeSearch';
import { resolvePlace } from '@/features/places';
import { usePlaceNicknames } from '@/features/assets/placeNicknames';
import { fixed1 } from '@/lib/fixedFormat';
import { shownSecurity } from '@/engine/securityStatus';
import { readCachedLoyaltyBalances } from '@/features/character/loyalty';
import { createCharactersProvider, createCommandsProvider, createPagesProvider } from './providers';
import { createLpStoresProvider, NO_BALANCES } from './lpStoresProvider';
import { createFleetOpsProvider } from './fleetOpsProvider';
import { useFleetOps } from '@/features/fleets/fleetStore';
import { useFleetCommand } from '@/features/fleets/fleetCommandStore';
import { audienceLabel } from '@/features/fleets/fleetLabels';
import { formatOpStart } from '@/features/fleets/opText';
import { useTimeZone } from '@/lib/timeFormat';
import { type PaletteAltOutcome, type PaletteProvider, type PaletteResult } from './types';
import { groupCountLabel, rankGroups, visibleRowCounts } from './rowBudget';
import { usePaletteSearch } from './usePaletteSearch';
import { isEnterCommit } from '@/lib/isEnterCommit';

const NO_CONTACTS: readonly PaletteContact[] = [];
const NO_ASSETS: readonly PaletteAsset[] = [];

function signedStanding(standing: number): string {
  return standing > 0 ? `+${standing}` : String(standing);
}

function useShippedProviders(): {
  providers: PaletteProvider[];
  destinations: NavDestination[];
} {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const shipWindowOpen =
    location.pathname === '/ships/tree' && new URLSearchParams(location.search).has('ship');
  const locked = useLockedRoutes(NAV_LOCK_PATHS);
  const corpVisible = useCorpNavVisible();
  const srpVisible = useSrpNavVisible();
  const hiddenTabPaths = useHiddenTabPaths();
  const capabilities = useCorpViewCapabilities();
  const characters = useCharacters();
  const activeCharacterId = useActiveCharacter((state) => state.activeCharacterId);
  const setActiveCharacter = useActiveCharacter((state) => state.setActiveCharacter);
  const contacts = useLiveQuery(loadPaletteContacts, [], NO_CONTACTS);
  const assetData = useLiveQuery(loadPaletteAssets, []);
  const assets = assetData?.assets ?? NO_ASSETS;
  const assetsScope = assetData?.scope;
  const fleetOps = useFleetOps();
  const zone = useTimeZone();

  const destinations = useMemo(
    () =>
      listNavDestinations({
        locked,
        corpVisible,
        corpCapabilities: capabilities,
        srpVisible,
        t,
        hiddenTabPaths,
        settingsSearchKeys: SETTINGS_SEARCH_KEYS,
      }),
    [locked, corpVisible, capabilities, srpVisible, t, hiddenTabPaths]
  );

  const lpStores = useMemo(
    () =>
      createLpStoresProvider({
        loadCorporations: loadLpCorporations,
        loadBalances: () =>
          activeCharacterId === null
            ? Promise.resolve(NO_BALANCES)
            : readCachedLoyaltyBalances(activeCharacterId),
        navigate: (path) => void navigate(path),
        balanceHint: (lp) => t('commandPalette.lpBalance', { lp: formatCount(lp) }),
      }),
    [activeCharacterId, navigate, t]
  );

  const ships = useMemo(
    () =>
      createShipsProvider({
        loadShipTree,
        onOpen: (typeID) =>
          void navigate(`/ships/tree?ship=${typeID}`, { replace: shipWindowOpen }),
      }),
    [navigate, shipWindowOpen]
  );

  const online = useOnline();
  const lacksWaypointScope = useCharacterLacksEndpoints(activeCharacterId, WAYPOINT_ENDPOINTS);
  const setWaypoint = useMemo(
    () =>
      async (locationId: number, placeName: string): Promise<PaletteAltOutcome> => {
        if (activeCharacterId === null)
          return { tone: 'alert', text: t('travel.waypoints.needCharacter') };
        if (lacksWaypointScope)
          return { tone: 'alert', text: <GrantMissingLink groups={WAYPOINT_GROUPS} /> };
        if (!online) return { tone: 'alert', text: t('common.needsConnection') };
        return waypointOutcome(
          await setWaypointsInGame(activeCharacterId, [locationId]),
          placeName,
          t
        );
      },
    [activeCharacterId, lacksWaypointScope, online, t]
  );
  const places = useMemo(
    () =>
      createPlacesProvider({
        loadSystems: loadSolarSystems,
        searchPlaces: (query, limit) => searchKnownPlaces(activeCharacterId, query, limit),
        nicknames: () => usePlaceNicknames.getState().value,
        resolvePlace: async (locationId) => {
          const place = await resolvePlace(
            { locationId, characterId: activeCharacterId },
            undefined,
            { settle: true }
          );
          return place.name !== null && place.systemId !== null
            ? { name: place.name, systemId: place.systemId }
            : null;
        },
        openRoute: (systemId, stationId) =>
          void navigate(routeToHref(systemId, null, null, stationId)),
        setWaypoint,
        waypointLabel: t('commandPalette.setWaypoint'),
        describeSystem: (system) =>
          t('commandPalette.systemSublabel', { security: fixed1(shownSecurity(system.security)) }),
        describeStation: ({ name, systemName }, nickname) =>
          [nickname === undefined ? null : name, systemName]
            .filter((part): part is string => part !== null)
            .join(' · '),
      }),
    [activeCharacterId, navigate, setWaypoint, t]
  );

  const fleets = useMemo(
    () =>
      createFleetOpsProvider({
        ops: fleetOps ?? [],
        navigate: (path) => void navigate(path),
        keywords: t('fleets.integrations.opKeywords'),
        describe: (op) =>
          [formatOpStart(op.startsAt, zone, t), audienceLabel(op.audience, t)].join(' · '),
        stateHint: (state) => t(`fleets.integrations.state.${state}`),
      }),
    [fleetOps, navigate, t, zone]
  );
  const activeName = characters.find((c) => c.characterId === activeCharacterId)?.name;

  const canSuggestPilots = useEndpointsGranted(PILOT_SEARCH_ENDPOINTS) === true;
  const suggestFor = canSuggestPilots ? activeCharacterId : null;
  const pilots = useMemo(
    () =>
      createPilotsProvider({
        search: (query, signal) => searchPilots(query, signal, suggestFor),
        open: (characterId) => void navigate(`/travel/pilot?pilot=${characterId}`),
        hint: t('commandPalette.pilotLookupHint'),
      }),
    [navigate, suggestFor, t]
  );

  const providers = useMemo(
    () => [
      createPagesProvider({ destinations, navigate: (path) => void navigate(path) }),
      createCommandsProvider({
        t,
        navigate: (path) => void navigate(path),
        addCharacter: () => void beginAddCharacterLogin(),
        newFleetOp: () => useFleetCommand.getState().run({ kind: 'new' }),
        trackFleet: () => useFleetCommand.getState().run({ kind: 'track' }),
        activeName,
      }),
      fleets,
      createCharactersProvider({
        characters,
        activeCharacterId,
        activeHint: t('commandPalette.activeCharacter'),
        onSelect: (characterId) => void setActiveCharacter(characterId),
      }),
      createContactsProvider({
        contacts,
        onOpen: openPublicInfoModal,
        describe: (contact) =>
          [
            t(CONTACT_TYPE_KEY[contact.kind]),
            ...contact.holders.map((holder) =>
              t('commandPalette.contactStanding', {
                standing: signedStanding(holder.standing),
                character: holder.characterName,
              })
            ),
          ].join(' · '),
      }),
      createAssetsProvider({
        scope: assetsScope,
        assets,
        activeCharacterId,
        navigate: (path) => void navigate(path),
        describe: (asset) =>
          asset.holders
            .map((holder) =>
              t('commandPalette.assetHolder', {
                quantity: formatCount(holder.quantity),
                character: holder.characterName,
              })
            )
            .join(' · '),
        quantityHint: (quantity) =>
          t('commandPalette.assetQuantity', { quantity: formatCount(quantity) }),
      }),
      places,
      lpStores,
      ships,
      pilots,
      createMarketItemsProvider({
        catalogue: marketItemCatalogue,
        onSelect: ({ typeId }) => void navigate(marketItemUrl(typeId, location.search)),
      }),
    ],
    [
      destinations,
      navigate,
      location.search,
      t,
      characters,
      activeCharacterId,
      setActiveCharacter,
      contacts,
      assets,
      assetsScope,
      places,
      lpStores,
      ships,
      pilots,
      fleets,
      activeName,
    ]
  );
  return { providers, destinations };
}

interface CommandPaletteBodyProps {
  onClose: () => void;
  inline?: boolean;
  autoFocus?: boolean;
  initialQuery?: string;
  searchName?: string;
  placeholder?: string;
  bare?: boolean;
  inputRef?: RefObject<HTMLInputElement | null>;
  onQueryChange?: (query: string) => void;
}

export function CommandPalette({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    inputRef.current?.focus();
  }, []);
  return (
    <Modal open onClose={onClose} title={t('commandPalette.title')} placement="top">
      <CommandPaletteBody onClose={onClose} inputRef={inputRef} autoFocus={false} />
    </Modal>
  );
}

export function CommandPaletteBody({
  onClose,
  inline = false,
  autoFocus = true,
  initialQuery = '',
  searchName,
  placeholder,
  bare = false,
  inputRef: forwardedInputRef,
  onQueryChange,
}: CommandPaletteBodyProps) {
  const { t } = useTranslation();
  const baseId = useId();
  const listboxId = `${baseId}-listbox`;
  const ownInputRef = useRef<HTMLInputElement>(null);
  const inputRef = forwardedInputRef ?? ownInputRef;
  const { providers, destinations } = useShippedProviders();
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const latestPaste = useRef(0);
  const isDesktop = useMediaQuery(MD_UP_QUERY);
  const touch = useMediaQuery(COARSE_POINTER_QUERY);
  const recent = useRecentNav((state) => state.value);
  const [query, setQuery] = useState(initialQuery);
  const loggedOut = useCharactersOrLoading()?.length === 0;
  const found = usePaletteSearch(providers, query);
  const groups = useMemo(() => rankGroups(found, query), [found, query]);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());
  const [highlightedKey, setHighlightedKey] = useState<string | null>(null);

  const allOptions = groups.flatMap((group) =>
    group.results.map((result, row) => ({
      groupId: group.provider.id,
      row,
      key: `${group.provider.id}:${result.id}`,
      result,
    }))
  );
  const highlightedGroupId = allOptions.find((option) => option.key === highlightedKey)?.groupId;
  const rowCounts = visibleRowCounts(
    groups,
    highlightedGroupId === undefined ? expanded : new Set(expanded).add(highlightedGroupId)
  );
  const options = allOptions.filter((option) => option.row < (rowCounts.get(option.groupId) ?? 0));
  const [altOutcome, setAltOutcome] = useState<PaletteAltOutcome>(null);
  const altInFlight = useRef(false);
  const [prevQuery, setPrevQuery] = useState(query);
  if (prevQuery !== query) {
    setPrevQuery(query);
    setHighlightedKey(null);
    setExpanded(new Set());
    setAltOutcome(null);
  }
  const foundIndex = options.findIndex((option) => option.key === highlightedKey);
  const highlightedIndex = foundIndex >= 0 ? foundIndex : options.length > 0 ? 0 : null;
  const optionDomId = (index: number) => `${baseId}-option-${index}`;
  const activeDescendant = highlightedIndex === null ? undefined : optionDomId(highlightedIndex);

  useEffect(() => {
    const input = inputRef.current;
    if (!autoFocus || !input) return;
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
  }, [autoFocus, inputRef]);

  useEffect(
    () => () => {
      latestPaste.current = -1;
    },
    []
  );

  useEffect(() => {
    marketItemCatalogue.load({ retry: true }).catch(() => {});
  }, []);

  useEffect(() => {
    if (activeDescendant === undefined) return;
    document.getElementById(activeDescendant)?.scrollIntoView?.({ block: 'nearest' });
  }, [activeDescendant]);

  function activateAlt(result: PaletteResult) {
    const action = result.altAction;
    if (!action) return;
    if (altInFlight.current) return;
    altInFlight.current = true;
    setAltOutcome(null);
    void Promise.resolve(action.run())
      .then(setAltOutcome, () =>
        setAltOutcome({ tone: 'alert', text: t('travel.waypoints.unknownError') })
      )
      .finally(() => {
        altInFlight.current = false;
      });
  }

  function activate(result: PaletteResult) {
    onClose();
    result.run();
  }

  function handlePaste(event: ClipboardEvent<HTMLInputElement>) {
    const text = event.clipboardData.getData('text/plain');
    const id = ++latestPaste.current;
    if (!text.trim().includes('\n')) return;
    void routePaste(text, { pathname, search }).then(({ route }) => {
      if (id !== latestPaste.current || route === null) return;
      onClose();
      void navigate(...route);
    });
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (inline && event.key === 'Tab') return;
    switch (event.key) {
      case 'Tab':
      case 'ArrowDown':
      case 'ArrowUp':
      case 'Home':
      case 'End': {
        if (allOptions.length === 0) return;
        event.preventDefault();
        const key: ComboboxNavKey =
          event.key === 'Tab'
            ? event.shiftKey
              ? 'ArrowUp'
              : 'ArrowDown'
            : (event.key as ComboboxNavKey);
        const current =
          highlightedIndex === null
            ? null
            : allOptions.findIndex((option) => option.key === options[highlightedIndex].key);
        const next = moveHighlight(key, current, allOptions.length);
        if (next === null) {
          setHighlightedKey(null);
          break;
        }
        const target = allOptions[next];
        setHighlightedKey(target.key);
        if (!expanded.has(target.groupId)) {
          setExpanded((previous) => new Set(previous).add(target.groupId));
        }
        break;
      }
      case 'Enter':
        if (highlightedIndex === null || !isEnterCommit(event)) return;
        event.preventDefault();
        if (event.shiftKey && options[highlightedIndex].result.altAction) {
          activateAlt(options[highlightedIndex].result);
          break;
        }
        activate(options[highlightedIndex].result);
        break;
      case 'Escape':
        event.preventDefault();
        onClose();
        break;
    }
  }

  let optionIndex = 0;
  const trimmed = query.trim();
  const recentViews =
    trimmed === '' && isDesktop && !inline
      ? recentNavFor(recent, viewPathFor(pathname)).flatMap((path) => {
          const destination = destinations.find((candidate) => candidate.path === path);
          return destination ? [destination] : [];
        })
      : [];
  const failedGroups = groups.filter((group) => group.status === 'error');
  const statusParts = [
    t('commandPalette.resultsCount', { count: allOptions.length }),
    ...new Set(
      failedGroups.map((group) => t(group.provider.errorKey ?? 'commandPalette.groupError'))
    ),
  ].filter((part): part is string => typeof part === 'string');
  const statusText =
    trimmed === ''
      ? ''
      : `${statusParts.map((part) => part.replace(/\.$/, '')).join('. ')}${statusParts.length > 1 ? '.' : ''}`;

  return (
    <>
      <div className="flex flex-col gap-2">
        <SearchInput
          ref={inputRef}
          data-inline-search={searchName}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            onQueryChange?.(event.target.value);
          }}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          placeholder={placeholder ?? t('commandPalette.placeholder')}
          inputClassName={
            bare ? 'border-transparent! bg-transparent! focus-visible:outline-none!' : undefined
          }
          aria-label={t('commandPalette.inputLabel')}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={groups.length > 0}
          aria-controls={groups.length > 0 ? listboxId : undefined}
          aria-activedescendant={activeDescendant}
          autoComplete="off"
          spellCheck={false}
        />
        {groups.length > 0 ? (
          <div
            id={listboxId}
            role="listbox"
            aria-label={t('commandPalette.resultsLabel')}
            className={cx(
              'flex scroll-py-2 flex-col gap-2 overflow-y-auto overscroll-contain',
              inline ? 'max-h-[min(24rem,60dvh)]' : 'max-h-[min(30rem,calc(70dvh-9rem))]'
            )}
          >
            {groups.map((group) => {
              const headingId = `${baseId}-group-${group.provider.id}`;
              return (
                <div key={group.provider.id} role="group" aria-labelledby={headingId}>
                  <div
                    role="presentation"
                    className={cx(eyebrowClassName, 'flex items-center gap-2 px-2 pb-1')}
                  >
                    <span id={headingId} className="flex items-center gap-2">
                      {t(group.provider.labelKey)}
                      {group.provider.scope && <CharacterScopeReadout {...group.provider.scope} />}
                    </span>
                    {group.status === 'ready' && group.results.length > 0 && (
                      <span aria-hidden="true" className="ml-auto tabular-nums">
                        {groupCountLabel(group.results.length)}
                      </span>
                    )}
                  </div>
                  {group.status === 'error' ? (
                    <div aria-hidden="true" className="px-2 py-1.5 text-sm text-danger">
                      {t(group.provider.errorKey ?? 'commandPalette.groupError')}
                    </div>
                  ) : group.status === 'loading' ? (
                    <div
                      aria-hidden="true"
                      className="flex items-center gap-2 px-2 py-1.5 text-text-dim"
                    >
                      <Spinner size="sm" />
                      {t('commandPalette.loadingGroup')}
                    </div>
                  ) : (
                    <>
                      {group.results
                        .slice(0, rowCounts.get(group.provider.id) ?? 0)
                        .map((result) => {
                          const index = optionIndex++;
                          const highlighted = index === highlightedIndex;
                          return (
                            <div
                              key={result.id}
                              id={optionDomId(index)}
                              role="option"
                              aria-selected={highlighted}
                              aria-keyshortcuts={result.altAction ? 'Shift+Enter' : undefined}
                              onMouseDown={(event) => event.preventDefault()}
                              onClick={() => activate(result)}
                              className={cx(
                                'flex min-h-9 cursor-pointer items-center gap-2 rounded-xs px-2 py-1.5 text-sm',
                                highlighted
                                  ? `bg-panel-2 text-text ${activeOptionClassName}`
                                  : cx('text-text-dim', rowInteractiveClassName)
                              )}
                            >
                              <span className="flex min-w-0 flex-1 flex-col">
                                <span className="truncate">{result.label}</span>
                                {result.sublabel && (
                                  <span className="truncate text-xs text-text-dim">
                                    {result.sublabel}
                                  </span>
                                )}
                              </span>
                              {highlighted && result.altAction && (
                                <button
                                  type="button"
                                  tabIndex={-1}
                                  onMouseDown={(event) => event.preventDefault()}
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    activateAlt(result);
                                  }}
                                  className={cx(
                                    'min-h-9 shrink-0 rounded-xs border border-line px-2 text-xs text-text',
                                    interactiveClassName,
                                    focusRingClassName
                                  )}
                                >
                                  {result.altAction.label}
                                  <kbd className="ml-1.5 hidden text-text-dim md:inline">⇧↵</kbd>
                                </button>
                              )}
                              {result.hint && (
                                <span className="shrink-0 text-xs text-text-dim">
                                  {result.hint}
                                </span>
                              )}
                              {result.locked && (
                                <>
                                  <span
                                    aria-hidden="true"
                                    className="size-1.5 shrink-0 rounded-full bg-warning"
                                  />
                                  <span className="sr-only">{`, ${t('reauth.navLocked')}`}</span>
                                </>
                              )}
                            </div>
                          );
                        })}
                    </>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          trimmed !== '' &&
          (loggedOut ? (
            <PaletteLoginPrompt />
          ) : (
            <p className="px-2 py-1.5 text-sm text-text-dim">{t('commandPalette.noResults')}</p>
          ))
        )}
        {trimmed === '' && !inline && (
          <EmptyState title={t('commandPalette.emptyTitle')} hint={t('commandPalette.emptyHint')} />
        )}
        {recentViews.length > 0 && (
          <section
            aria-label={t('nav.recent')}
            className="flex flex-wrap gap-1.5 border-t border-line px-2 pt-2"
          >
            {recentViews.map((view) => (
              <Link
                key={view.path}
                to={view.path}
                onClick={onClose}
                className={cx(
                  'flex min-h-9 items-center gap-1.5 rounded-xs border border-line bg-panel-2 px-2 text-xs text-text hover:border-line-bright',
                  interactiveClassName,
                  focusRingClassName
                )}
              >
                <Icon.Recent aria-hidden="true" size={Icon.ICON_SIZE.sm} />
                {view.breadcrumb}
              </Link>
            ))}
          </section>
        )}
        {altOutcome && (
          <p
            role={altOutcome.tone === 'alert' ? 'alert' : 'status'}
            className={cx(
              'px-2 text-sm',
              altOutcome.tone === 'alert' ? 'text-danger' : 'text-text-dim'
            )}
          >
            {altOutcome.text}
          </p>
        )}
        {groups.length > 0 && !touch && !inline && (
          <p className="hidden px-2 text-xs text-text-dim md:block">
            {t('commandPalette.keyHint')}
          </p>
        )}
        <LiveStatus>{statusText}</LiveStatus>
      </div>
    </>
  );
}
