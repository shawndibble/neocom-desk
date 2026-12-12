import { cx } from '@/lib/cx';
import { idSetKey } from '@/lib/idSetKey';
import { useAsyncLoad } from '@/lib/useAsyncLoad';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useReportSkipped } from './useReportSkipped';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import {
  Button,
  FilterChip,
  LiveStatus,
  LoadFailedState,
  Spinner,
  Toast,
  ToastStack,
  useDeferredCommits,
} from '@/components/ui';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { useUrlParams } from '@/lib/useUrlState';
import { loadSolarSystemsById, lookupSolarSystem } from '@/sde/solarSystems';
import { useLawlessSystems } from '@/features/travel/useLawlessSystems';
import { ActiveHaulView } from './ActiveHaulView';
import { buildActiveHaul, replanActiveHaul, useActiveHaul, type ActiveHaul } from './activeHaul';
import { loadHaulPrices } from './haulPrices';
import { useMaxIskPerHaul } from './maxIskPerHaul';
import { buildHullCatalogue } from '@/engine/fittings/hullCatalogue';
import type { PilotProfile } from '@/engine/fittings/types';
import {
  planMove,
  type HaulerOverride,
  type MoveHull,
  type MoveHullOwnedAt,
  type PackHold,
  type ShipItem,
} from '@/engine/assets/movePlan';
import {
  loadOtherCharactersAssetsDetailed,
  type SkippedCharacterAssets,
} from '@/features/assets/assets';
import { resolvePlace } from '@/features/places';
import { corpMoveAssets } from '@/features/corp/corpMoveSource';
import type { CorpAssetInput } from '@/engine/corp/assetDivisions';
import { db } from '@/db';
import { loadTypeNames, loadTypePackagedVolumes } from '@/features/character/typeNames';
import { usePilotProfile } from '@/features/fittings/fittingPilotProfile';
import {
  useFittingCatalogue,
  useFittingCatalogueFailed,
  type FittingCatalogue,
} from '@/features/fittings/useFittingCatalogue';
import { hullPackHolds } from '@/features/market/haulingCargo';
import { loadCurrentSystemId, useCurrentSystem } from '@/features/route/currentSystem';
import { jumpsBetween, loadJumpBasis } from '@/features/route/jumpBasis';
import { nearestOwnedHulls, ownedHullCopies } from './ownedHullDistance';
import { SolarSystemPicker } from '@/features/route/SolarSystemPicker';
import { mapWithConcurrencyLimit } from '@/lib/concurrency';
import { useFocusAfterCommit } from '@/lib/useFocusAfterCommit';
import { formatCubicMetres } from '@/lib/volume';
import { loadGroupCategories, loadShipTree, loadTypes } from '@/sde/loadSde';
import { Well } from '@/components/ui/Well';
import { PickerList } from './MovePlanPicker';
import { usePlaceNicknameMap } from './placeNicknames';
import { PlanResult, type PlanState } from './MovePlanResult';
import {
  MOVE_PLAN_URL_SCHEMA,
  NO_MOVE_PLAN,
  movePlanKey,
  planFromUrl,
  type MovePlanUrlValues,
} from './movePlanUrl';
import {
  fittedRigCounts,
  pickerStacks,
  selectedPlanCharacters,
  shipContents,
  type MovePlanSource,
  type PickerStack,
} from './movePlanInput';
import {
  pickedTotals,
  pickupHues,
  pickupHueVar,
  shortStationLabels,
  splitSegments,
  sortStacksByVolume,
} from './movePlanView';

const SHIP_CATEGORY_ID = 6;
const HAULER_CLASS = 'Haulers and Industrial Ships';
const HULL_CONCURRENCY = 4;
const COLLAPSE_ABOVE = 12;

interface Loaded {
  sources: MovePlanSource[];
  shipTypeIds: Set<number>;
  stacks: PickerStack[];
  typeNames: Map<number, string>;
  unitM3: Map<number, number>;
  places: Map<number, string>;
  systems: Map<number, number | null>;
  systemsById: Awaited<ReturnType<typeof loadSolarSystemsById>>;
  hues: Map<number, number>;
  rigs: Map<number, number>;
  contents: Map<number, ShipItem[]>;
  skipped: SkippedCharacterAssets[];
  pilotName: string | null;
}

async function load(
  characterIds: readonly number[],
  corp: CorpMoveSource | undefined
): Promise<Loaded> {
  const [{ entries: sources, skipped }, types, groupCategories] = await Promise.all([
    corp
      ? Promise.resolve({
          entries: [
            { characterId: corp.pilotId, name: corp.name, assets: corpMoveAssets(corp.inputs) },
          ],
          skipped: [] as SkippedCharacterAssets[],
        })
      : loadOtherCharactersAssetsDetailed(characterIds),
    loadTypes(),
    loadGroupCategories().catch(() => ({}) as Record<string, number>),
  ]);
  const typeIds = [...new Set(sources.flatMap((s) => s.assets.map((a) => a.type_id)))];
  const shipTypeIds = new Set(
    typeIds.filter((id) => {
      const groupId = types[String(id)]?.groupID;
      return groupId !== undefined && groupCategories[String(groupId)] === SHIP_CATEGORY_ID;
    })
  );
  const stacks = pickerStacks(sources, shipTypeIds);
  const contents = shipContents(sources, shipTypeIds);
  const stackTypeIds = [
    ...new Set([
      ...stacks.map((s) => s.typeId),
      ...[...contents.values()].flat().map((i) => i.typeId),
    ]),
  ];
  const [typeNames, unitM3, systemsById] = await Promise.all([
    loadTypeNames(stackTypeIds),
    loadTypePackagedVolumes(stackTypeIds, shipTypeIds),
    loadSolarSystemsById(),
  ]);
  const places = new Map<number, string>();
  const systems = new Map<number, number | null>();
  const byPlace = new Map<number, PickerStack>();
  for (const s of stacks) if (!byPlace.has(s.locationId)) byPlace.set(s.locationId, s);
  await Promise.all(
    [...byPlace].map(async ([id, stack]) => {
      const place = await resolvePlace(
        {
          locationId: id,
          characterId: stack.characterId,
          kind: stack.locationType === 'station' ? 'station' : 'structure',
        },
        undefined,
        { settle: true }
      );
      places.set(id, place.name ?? String(id));
      systems.set(id, place.systemId);
    })
  );
  const hues = pickupHues(stacks.map((s) => s.locationId));
  const rigs = fittedRigCounts(sources);
  const pilotName = corp ? ((await db.characters.get(corp.pilotId))?.name ?? null) : null;
  return {
    sources,
    shipTypeIds,
    stacks,
    typeNames,
    unitM3,
    places,
    systems,
    systemsById,
    hues,
    rigs,
    contents,
    skipped,
    pilotName,
  };
}

const hullPlaceSystems = new WeakMap<Loaded, Map<number, number | null>>();

async function ownedHullPlaces(loaded: Loaded, hullTypeIds: ReadonlySet<number>) {
  const copies = ownedHullCopies(loaded.sources, hullTypeIds);
  if (copies.length === 0) return new Map<number, MoveHullOwnedAt>();
  let resolved = hullPlaceSystems.get(loaded);
  if (!resolved) hullPlaceSystems.set(loaded, (resolved = new Map()));
  const systemOf = new Map([...loaded.systems, ...resolved]);
  await Promise.all(
    copies
      .filter((c) => !systemOf.has(c.locationId))
      .map(async (c) => {
        const systemId = await resolvePlace(
          { locationId: c.locationId, characterId: c.characterId, kind: c.locationType },
          undefined,
          { name: false, settle: true }
        )
          .then((place) => place.systemId)
          .catch(() => null);
        systemOf.set(c.locationId, systemId);
        resolved.set(c.locationId, systemId);
      })
  );
  const distance = new Map<string, number | null>();
  try {
    const basis = await loadJumpBasis();
    const owners = [...new Set(copies.map((c) => c.characterId))];
    const origins = new Map(
      await Promise.all(
        owners.map(async (id) => [id, await loadCurrentSystemId(id).catch(() => null)] as const)
      )
    );
    const pairs = new Map<string, { origin: number; systemId: number }>();
    for (const c of copies) {
      const origin = origins.get(c.characterId) ?? null;
      const systemId = systemOf.get(c.locationId);
      if (origin !== null && systemId != null)
        pairs.set(`${origin}:${systemId}`, { origin, systemId });
    }
    await Promise.all(
      [...pairs].map(async ([key, { origin, systemId }]) => {
        const result = await jumpsBetween(origin, systemId, basis);
        distance.set(key, result.kind === 'known' ? result.jumps : null);
      })
    );
    return nearestOwnedHulls(copies, systemOf, (characterId, systemId) => {
      const origin = origins.get(characterId) ?? null;
      return origin === null ? null : (distance.get(`${origin}:${systemId}`) ?? null);
    });
  } catch {
    return nearestOwnedHulls(copies, systemOf, () => null);
  }
}

export interface CorpMoveSource {
  pilotId: number;
  name: string;
  inputs: readonly CorpAssetInput[];
  version: string;
}

interface MovePlanTabProps {
  characterIds: readonly number[];
  activeCharacterId: number | null;
  onSkippedChange?: (names: readonly string[] | undefined) => void;
  corp?: CorpMoveSource;
}

export function MovePlanTab(props: MovePlanTabProps) {
  const key = props.corp
    ? `corp:${props.corp.pilotId}:${props.corp.version}`
    : idSetKey(props.characterIds);
  return <MovePlanTabBody key={key} {...props} />;
}

function MovePlanTabBody({
  characterIds,
  activeCharacterId,
  onSkippedChange,
  corp,
}: MovePlanTabProps) {
  const { t } = useTranslation();
  const [ids] = useState(characterIds);
  const isCorp = corp !== undefined;
  const [corpSource] = useState(corp);
  const loadIds = useCallback(() => load(ids, corpSource), [ids, corpSource]);
  const { status, data: loaded = null, retry } = useAsyncLoad(loadIds);
  const lawless = useLawlessSystems();
  const failed = status === 'failed';
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [destSystem, setDestSystem] = useState<number | null>(null);
  const [destStation, setDestStation] = useState<number | null>(null);
  const [searchedStation, setSearchedStation] = useState<{
    id: number;
    name: string;
    systemId: number;
  } | null>(null);
  const [working, setWorking] = useState(false);
  const [result, setResult] = useState<PlanState | null>(null);
  const [compareOpen, setCompareOpen] = useState(false);
  const [folded, setFolded] = useState<ReadonlySet<string> | null>(null);
  const collapsed = useMemo<ReadonlySet<string>>(
    () =>
      folded ??
      new Set(
        loaded && loaded.stacks.length > COLLAPSE_ABOVE
          ? loaded.stacks.map((st) => `${st.characterId}:${st.locationId}`)
          : []
      ),
    [folded, loaded]
  );
  const [planFailed, setPlanFailed] = useState(false);
  const [packed, setPacked] = useState<ReadonlySet<number>>(new Set());
  const planBase = useRef<Omit<
    Parameters<typeof planMove>[0],
    'packedShipIds' | 'haulerOverride' | 'maxIskPerHaul'
  > | null>(null);
  const maxIsk = useMaxIskPerHaul((st) => st.value);
  const setMaxIsk = useMaxIskPerHaul((st) => st.setValue);
  const maxIskReady = useHydratedStore(useMaxIskPerHaul);
  const [haulerOverride, setHaulerOverride] = useState<HaulerOverride | undefined>();
  const storedHaul = useActiveHaul((st) => st.value);
  const setSavedHaul = useActiveHaul((st) => st.setValue);
  const pendingClears = useDeferredCommits();
  const savedHaul = storedHaul && !pendingClears.hiddenIds.has(storedHaul.id) ? storedHaul : null;
  const [replacedHaul, setReplacedHaul] = useState<ActiveHaul | null>(null);
  const currentSystem = useCurrentSystem();
  useHydratedStore(useActiveHaul);
  const [urlValues, setUrlValues] = useUrlParams(MOVE_PLAN_URL_SCHEMA);
  const urlPlan = planFromUrl(urlValues, isCorp);
  const urlKey = movePlanKey(urlValues, isCorp);
  const navigate = useNavigate();
  const [shownKey, setShownKey] = useState<string | null>(null);
  const [seenUrlKey, setSeenUrlKey] = useState<string | null>(null);
  const restoring = useRef<string | null>(null);
  if (urlKey !== seenUrlKey) {
    setSeenUrlKey(urlKey);
    if (urlKey === null && shownKey !== null) {
      setShownKey(null);
      setResult(null);
    }
  }
  const pushedPlan = useRef<string | null>(null);
  const showingHaul = urlValues.mvr && savedHaul !== null;
  const setShowingHaul = (open: boolean) => setUrlValues({ mvr: open });
  const [routing, setRouting] = useState(false);
  const [routeFailed, setRouteFailed] = useState(false);
  const session = useRef(0);
  const hullSource = useRef<HullSourceData>({
    catalogue: null,
    catalogueFailed: false,
    profile: null,
    profileFailed: false,
    skillsKnown: true,
  });
  const hullHolds = useRef(new Map<number, PackHold[]>());
  const focusAfterCommit = useFocusAfterCommit();
  const planHeadingRef = useRef<HTMLHeadingElement>(null);
  const deliverHeadingRef = useRef<HTMLHeadingElement>(null);

  useEffect(
    () => () => {
      session.current += 1;
    },
    []
  );

  const grouped = useMemo(() => {
    const out = new Map<number, Map<number, PickerStack[]>>();
    for (const s of loaded?.stacks ?? []) {
      const byPlace = out.get(s.characterId) ?? new Map<number, PickerStack[]>();
      const stacks = byPlace.get(s.locationId);
      if (stacks) stacks.push(s);
      else byPlace.set(s.locationId, [s]);
      out.set(s.characterId, byPlace);
    }
    if (!loaded) return out;
    const nameOf = (typeId: number) => loaded.typeNames.get(typeId) ?? '';
    for (const byPlace of out.values())
      for (const [locationId, stacks] of byPlace)
        byPlace.set(locationId, sortStacksByVolume(stacks, loaded.unitM3, nameOf));
    return out;
  }, [loaded]);

  const ownStations = useMemo(() => {
    const seen = new Map<number, string>();
    for (const s of loaded?.stacks ?? [])
      if (s.locationType === 'station') seen.set(s.locationId, loaded!.places.get(s.locationId)!);
    return [...seen].sort(([, a], [, b]) => a.localeCompare(b));
  }, [loaded]);

  const placeNicknames = usePlaceNicknameMap();
  const stationLabels = useMemo(
    () => shortStationLabels(ownStations.map(([, name]) => name)),
    [ownStations]
  );

  const hasDestination = destSystem !== null || destStation !== null;

  const atDestination = useMemo(
    () => coveredLocations(loaded?.systems, destSystem, destStation),
    [destStation, destSystem, loaded]
  );

  const totals = useMemo(
    () =>
      loaded
        ? pickedTotals(loaded.stacks, selected, loaded.unitM3, atDestination)
        : { stacks: 0, ships: 0, m3: 0, byLocation: new Map<number, number>() },
    [loaded, selected, atDestination]
  );

  const toggle = (keys: readonly string[], on: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev);
      for (const key of keys) {
        if (on) next.add(key);
        else next.delete(key);
      }
      return next;
    });

  function chooseDestination(
    system: number | null,
    station: number | null,
    searched: { id: number; name: string; systemId: number } | null = null
  ) {
    setDestSystem(system);
    setDestStation(station);
    setSearchedStation(searched);
  }

  async function ensureHolds(typeIds: readonly number[], profile: PilotProfile): Promise<number> {
    const todo = [...new Set(typeIds)].filter((id) => !hullHolds.current.has(id));
    let failures = 0;
    await mapWithConcurrencyLimit(todo, HULL_CONCURRENCY, async (typeId) => {
      try {
        hullHolds.current.set(typeId, await hullPackHolds(typeId, profile));
      } catch {
        failures += 1;
      }
    });
    return failures;
  }

  async function loadHulls(): Promise<{
    hulls: MoveHull[];
    sizing: PlanState['haulerSizing'];
  }> {
    const { catalogue, catalogueFailed, profile, profileFailed, skillsKnown } = hullSource.current;
    if (!loaded) return { hulls: [], sizing: undefined };
    if (catalogueFailed || profileFailed || !skillsKnown) {
      return { hulls: [], sizing: 'unavailable' };
    }
    if (!catalogue || !profile) return { hulls: [], sizing: 'loading' };
    const haulers =
      buildHullCatalogue([...catalogue.groupsById.values()], catalogue.marketTypes).find(
        (c) => c.name === HAULER_CLASS
      )?.hulls ?? [];
    const sizingFailures = await ensureHolds(
      haulers.map((h) => h.typeId),
      profile
    );
    const owned = new Set(
      loaded.sources.flatMap((s) => s.assets.filter((a) => a.is_singleton).map((a) => a.type_id))
    );
    const sized = haulers.filter((h) => (hullHolds.current.get(h.typeId)?.length ?? 0) > 0);
    const tree = await loadShipTree().catch(() => null);
    const required = new Map(tree?.ships.map((ship) => [ship.typeID, ship.required]));
    const flyable = sized.map((h) =>
      (required.get(h.typeId) ?? []).every(
        (r) => (profile.skillLevels.get(r.skillTypeID) ?? 0) >= r.level
      )
    );
    const ownedAt = await ownedHullPlaces(
      loaded,
      new Set(sized.filter((h) => owned.has(h.typeId)).map((h) => h.typeId))
    );
    const hulls = sized.map((h, i) => ({
      typeId: h.typeId,
      name: h.name,
      hullClass: h.group,
      capacityM3: hullHolds.current.get(h.typeId)!.reduce((sum, x) => sum + x.capacityM3, 0),
      holds: hullHolds.current.get(h.typeId)!,
      owned: owned.has(h.typeId),
      ownedAt: ownedAt.get(h.typeId),
      canFly: flyable[i],
    }));
    return { hulls, sizing: sizingFailures > 0 && hulls.length === 0 ? 'unavailable' : undefined };
  }

  async function loadShipHolds(typeIds: readonly number[]): Promise<Map<number, PackHold[]>> {
    const { profile, profileFailed, skillsKnown } = hullSource.current;
    if (!profile || profileFailed || !skillsKnown) return new Map();
    await ensureHolds(typeIds, profile);
    return new Map(typeIds.map((id) => [id, hullHolds.current.get(id) ?? []]));
  }

  async function computePlan(
    inputs: PlanInputs,
    packedIds: ReadonlySet<number>,
    override: HaulerOverride | undefined
  ) {
    if (!loaded) throw new Error('assets not loaded');
    const { searched, destStation: station, destSystem: system } = inputs;
    const atPlace = coveredLocations(loaded.systems, system, station);
    const destinationSystem =
      searched !== null
        ? searched.systemId
        : station !== null
          ? await resolvePlace(
              { locationId: station, characterId: null, kind: 'station' },
              undefined,
              {
                name: false,
              }
            )
              .then((place) => place.systemId)
              .catch(() => null)
          : system;
    const { hulls, sizing } = await loadHulls();
    const characters = selectedPlanCharacters(loaded.sources, loaded.shipTypeIds, inputs.selected);
    const picked = characters.flatMap((c) => c.assets);
    const prices = await loadHaulPrices([
      ...picked.map((a) => a.typeId),
      ...picked.flatMap((a) => loaded.contents.get(a.itemId) ?? []).map((i) => i.typeId),
    ]);
    const base = {
      destinationLocationIds: atPlace,
      characters,
      unitM3: loaded.unitM3,
      unitIsk: prices.unitIsk,
      shipTypeIds: loaded.shipTypeIds,
      shipContents: loaded.contents,
      shipHolds: await loadShipHolds(
        picked.filter((a) => loaded.shipTypeIds.has(a.typeId)).map((a) => a.typeId)
      ),
      hulls,
    };
    const plan = planMove({
      ...base,
      packedShipIds: packedIds,
      haulerOverride: override,
      maxIskPerHaul: maxIsk,
    });
    const state: PlanState = {
      plan,
      destinationSystem,
      destinationStation:
        station !== null ? (loaded.places.get(station) ?? searched?.name ?? null) : null,
      pickupSystems: loaded.systems,
      haulerSizing: sizing,
      pricesUnavailable: prices.unavailable,
    };
    return { base, state };
  }

  async function showPlan() {
    if (!loaded || !hasDestination) return;
    setWorking(true);
    setPlanFailed(false);
    const mine = session.current;
    try {
      const { base, state } = await computePlan(
        { selected, destSystem, destStation, searched: searchedStation },
        new Set(),
        undefined
      );
      if (mine === session.current) {
        planBase.current = base;
        setPacked(new Set());
        setHaulerOverride(undefined);
        setResult(state);
        const values: MovePlanUrlValues = {
          ...NO_MOVE_PLAN,
          mvc: isCorp,
          mv: [...selected],
          mvd:
            destStation !== null
              ? { kind: 'station', id: destStation }
              : { kind: 'system', id: destSystem! },
        };
        setShownKey(movePlanKey(values, isCorp));
        pushedPlan.current = movePlanKey(values, isCorp);
        setUrlValues(values, { push: true });
        focusAfterCommit(planHeadingRef);
      }
    } catch {
      if (mine === session.current) setPlanFailed(true);
    } finally {
      if (mine === session.current) setWorking(false);
    }
  }

  async function inputsFromUrl(plan: MovePlanUrlValues): Promise<PlanInputs | null> {
    if (!loaded || !plan.mvd) return null;
    const known = new Set(loaded.stacks.map((st) => st.key));
    const picked = new Set(plan.mv.filter((key) => known.has(key)));
    if (picked.size === 0) return null;
    const { kind, id } = plan.mvd;
    if (kind === 'system') {
      return { selected: picked, destSystem: id, destStation: null, searched: null };
    }
    if (loaded.places.has(id)) {
      return { selected: picked, destSystem: null, destStation: id, searched: null };
    }
    const place = await resolvePlace({ locationId: id, characterId: null, kind: 'station' }).catch(
      () => null
    );
    if (!place || place.systemId === null) return null;
    return {
      selected: picked,
      destSystem: null,
      destStation: id,
      searched: { id, name: place.name ?? String(id), systemId: place.systemId },
    };
  }

  useEffect(() => {
    if (urlKey === null) {
      restoring.current = null;
      return;
    }
    if (urlKey === shownKey || urlKey === restoring.current || !loaded || !urlPlan) return;
    if (!maxIskReady) return;
    restoring.current = urlKey;
    const mine = session.current;
    void (async () => {
      try {
        const inputs = await inputsFromUrl(urlPlan);
        if (!inputs) throw new Error('stale plan link');
        const nextPacked = new Set(urlPlan.mvp);
        const override = urlPlan.mvh ?? undefined;
        const { base, state } = await computePlan(inputs, nextPacked, override);
        if (mine !== session.current || restoring.current !== urlKey) return;
        planBase.current = base;
        setSelected(inputs.selected);
        chooseDestination(inputs.destSystem, inputs.destStation, inputs.searched);
        setPacked(nextPacked);
        setHaulerOverride(override);
        setResult(state);
        setShownKey(urlKey);
      } catch {
        if (mine !== session.current) return;
        restoring.current = null;
        setUrlValues(NO_MOVE_PLAN);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs when the URL's plan or the loaded assets change; the helpers close over `loaded`
  }, [urlKey, loaded, shownKey, maxIskReady]);

  function replan(nextPacked: ReadonlySet<number>, nextOverride: HaulerOverride | undefined) {
    const base = planBase.current;
    if (!base) return;
    setPacked(nextPacked);
    setHaulerOverride(nextOverride);
    const patch = { mvp: [...nextPacked], mvh: nextOverride ?? null };
    setShownKey(movePlanKey({ ...urlValues, ...patch }, isCorp));
    setUrlValues(patch);
    setResult((r) =>
      r
        ? {
            ...r,
            plan: planMove({
              ...base,
              packedShipIds: nextPacked,
              haulerOverride: nextOverride,
              maxIskPerHaul: maxIsk,
            }),
          }
        : r
    );
  }

  function changeMaxIsk(next: number | null) {
    void setMaxIsk(next);
    const base = planBase.current;
    if (!base) return;
    setResult((r) =>
      r
        ? {
            ...r,
            plan: planMove({
              ...base,
              packedShipIds: packed,
              haulerOverride,
              maxIskPerHaul: next,
            }),
          }
        : r
    );
  }

  const packShip = (itemId: number) => replan(new Set(packed).add(itemId), haulerOverride);

  function unpackShip(itemId: number) {
    const next = new Set(packed);
    next.delete(itemId);
    replan(next, haulerOverride);
  }

  async function commitRoute() {
    if (!loaded || !result) return;
    setRouting(true);
    setRouteFailed(false);
    const mine = session.current;
    try {
      const systemId = result.destinationSystem;
      const stationId = destStation ?? searchedStation?.id ?? null;
      const destinationName =
        result.destinationStation ??
        (systemId === null ? null : (await lookupSolarSystem(systemId).catch(() => null))?.name) ??
        '';
      const stationIds = new Map<number, number>();
      for (const st of loaded.stacks)
        if (st.locationType === 'station') stationIds.set(st.locationId, st.locationId);
      const haul = await buildActiveHaul({
        plan: result.plan,
        destination: { systemId, stationId, name: destinationName },
        places: loaded.places,
        systems: loaded.systems,
        stationIds,
        unitIsk: planBase.current?.unitIsk,
        maxIskPerHaul: maxIsk,
        name: (typeId) => loaded.typeNames.get(typeId) ?? `#${typeId}`,
      });
      if (mine !== session.current) return;
      if (!haul) {
        setRouteFailed(true);
        return;
      }
      await setSavedHaul(haul);
      if (mine === session.current) setShowingHaul(true);
    } catch {
      if (mine === session.current) setRouteFailed(true);
    } finally {
      if (mine === session.current) setRouting(false);
    }
  }

  async function showRoute() {
    const before = savedHaul;
    await commitRoute();
    const now = useActiveHaul.getState().value;
    if (before && now && now.id !== before.id) setReplacedHaul(before);
  }

  useReportSkipped(loaded ? loaded.skipped.map((c) => c.name) : undefined, onSkippedChange);
  const name = (typeId: number) => loaded?.typeNames.get(typeId) ?? `#${typeId}`;
  const placeLabel = (id: number) => loaded?.places.get(id) ?? String(id);
  const hueOf = (id: number) => loaded?.hues.get(id) ?? 0;
  const dangerOf = (id: number) => {
    const systemId = loaded?.systems.get(id) ?? null;
    const entry = systemId === null ? undefined : loaded?.systemsById?.get(systemId);
    return entry ? { security: entry.security, lawless: lawless.has(entry.id) } : null;
  };
  const segments = splitSegments([...totals.byLocation].map(([key, m3]) => ({ key, m3 })));
  const pickedWhat = [
    totals.stacks > 0 && t('assets.movePlan.pickedStacks', { count: totals.stacks }),
    totals.ships > 0 && t('assets.movePlan.pickedShips', { count: totals.ships }),
  ]
    .filter(Boolean)
    .join(' + ');

  const planView =
    !!result &&
    result.plan.perCharacter.length > 0 &&
    !failed &&
    !(showingHaul && savedHaul) &&
    !!loaded;

  return (
    <section
      aria-label={t('assets.movePlan.title')}
      className={cx(
        'min-h-0 flex-1 scroll-pb-32 overflow-y-auto rounded-xs max-sm:scroll-pt-48',
        planView ? '' : 'border border-line bg-panel p-3'
      )}
    >
      <div className="flex min-h-full flex-col gap-3 text-sm">
        <HullSource characterId={activeCharacterId} intoRef={hullSource} />
        <LiveStatus>
          {failed ? t('assets.movePlan.failed') : planFailed ? t('assets.movePlan.planFailed') : ''}
        </LiveStatus>
        {isCorp && (
          <p className="text-xs text-text-dim">
            {t('assets.movePlan.corpPilotNote', {
              pilot: loaded?.pilotName ?? t('assets.movePlan.corpPilotFallback'),
            })}
          </p>
        )}
        {savedHaul && !showingHaul && (
          <div>
            <Button size="sm" onClick={() => setShowingHaul(true)}>
              {t('assets.movePlan.resumeHaul')}
            </Button>
          </div>
        )}
        {showingHaul && savedHaul ? (
          <ActiveHaulView
            haul={savedHaul}
            onBack={() => setShowingHaul(false)}
            currentSystemId={currentSystem.systemId}
            onProgress={(doneLegIds) => setSavedHaul({ ...savedHaul, doneLegIds })}
            onReplan={async () => {
              const result = await replanActiveHaul(savedHaul);
              const now = useActiveHaul.getState().value;
              const unchanged =
                now?.id === savedHaul.id &&
                (now.doneLegIds ?? []).join() === (savedHaul.doneLegIds ?? []).join();
              if (result.status === 'replanned' && unchanged) await setSavedHaul(result.haul);
              return result;
            }}
            onClear={() => {
              const cleared = savedHaul;
              pendingClears.defer({
                id: cleared.id,
                message: t('assets.movePlan.haul.cleared'),
                commit: async () => {
                  if (useActiveHaul.getState().value?.id === cleared.id) await setSavedHaul(null);
                },
              });
              setShowingHaul(false);
            }}
          />
        ) : failed ? (
          <LoadFailedState title={t('assets.movePlan.failed')} onRetry={retry} />
        ) : !loaded || (urlKey !== null && !result) ? (
          <Spinner size="sm" label={t('assets.movePlan.loading')} />
        ) : result ? (
          <PlanResult
            state={result}
            compareOpen={compareOpen}
            onToggleCompare={() => setCompareOpen((v) => !v)}
            haulerOverride={haulerOverride}
            onPickHauler={(next) => replan(packed, next)}
            maxIsk={maxIsk}
            onChangeMaxIsk={changeMaxIsk}
            headingRef={planHeadingRef}
            onBack={() => {
              if (
                pushedPlan.current === movePlanKey({ ...urlValues, mvp: [], mvh: null }, isCorp)
              ) {
                pushedPlan.current = null;
                navigate(-1);
              } else setUrlValues(NO_MOVE_PLAN);
              focusAfterCommit(deliverHeadingRef);
            }}
            onShowRoute={() => void showRoute()}
            routing={routing}
            routeFailed={routeFailed}
            onPackShip={packShip}
            onUnpackShip={unpackShip}
            rigsOf={(itemId) => loaded.rigs.get(itemId) ?? 0}
            canPack={(typeId) => loaded.unitM3.has(typeId)}
            name={name}
            placeLabel={placeLabel}
            hueOf={hueOf}
          />
        ) : (
          <>
            <section
              aria-label={t('assets.movePlan.whereTo')}
              className="sticky -top-3 z-20 -mx-3 bg-panel px-3 pt-3 pb-1 sm:static sm:mx-0 sm:p-0"
            >
              <Well tone="accent" size="lg" className="flex flex-col gap-2">
                <h3
                  ref={deliverHeadingRef}
                  tabIndex={-1}
                  className="text-xs font-semibold tracking-widest text-text-dim uppercase focus:outline-none"
                >
                  {t('assets.movePlan.deliverTo')}
                </h3>
                <SolarSystemPicker
                  value={destSystem}
                  places
                  onChange={(id, station) =>
                    station
                      ? chooseDestination(null, station.id, {
                          id: station.id,
                          name: station.name,
                          systemId: id,
                        })
                      : chooseDestination(id, null)
                  }
                  ariaLabel={t('assets.movePlan.destinationSystem')}
                  placeholder={t('assets.movePlan.destinationSystem')}
                  triggerLabel={
                    destStation !== null
                      ? (placeNicknames[destStation] ??
                        stationLabels[ownStations.findIndex(([id]) => id === destStation)] ??
                        searchedStation?.name ??
                        placeLabel(destStation))
                      : undefined
                  }
                />
                {ownStations.length > 0 && (
                  <div
                    role="group"
                    aria-label={t('assets.movePlan.destinationStation')}
                    className="-mx-1 flex items-center gap-1.5 overflow-x-auto px-1 py-1 sm:flex-wrap sm:overflow-visible"
                  >
                    <span className="shrink-0 text-xs text-text-dim">
                      {t(isCorp ? 'assets.movePlan.corpStations' : 'assets.movePlan.yourStations')}
                    </span>
                    {ownStations.map(([id, fullName], i) => (
                      <FilterChip
                        key={id}
                        label={placeNicknames[id] ?? stationLabels[i]}
                        tooltip={
                          placeNicknames[id] !== undefined || stationLabels[i] !== fullName
                            ? fullName
                            : undefined
                        }
                        selected={destStation === id}
                        onToggle={() =>
                          destStation === id
                            ? chooseDestination(null, null)
                            : chooseDestination(null, id)
                        }
                        className="shrink-0"
                      />
                    ))}
                  </div>
                )}
              </Well>
            </section>
            <section aria-label={t('assets.movePlan.whatToMove')} className="flex flex-col gap-2">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="font-medium">{t('assets.movePlan.whatToMove')}</h3>
                {collapsed.size > 0 && (
                  <span className="text-xs text-text-dim">
                    {t('assets.movePlan.locationFolded')}
                  </span>
                )}
              </div>
              {loaded.stacks.length === 0 &&
                (loaded.sources.length === 0 && loaded.skipped.length > 0 ? (
                  <p className="text-text-dim">{t('assets.skippedAllHint')}</p>
                ) : (
                  <p className="text-text-dim">
                    {t(isCorp ? 'assets.movePlan.corpNoItems' : 'assets.movePlan.noItems')}
                  </p>
                ))}
              <PickerList
                grouped={grouped}
                characterName={(id) => loaded.sources.find((s) => s.characterId === id)?.name ?? ''}
                placeLabel={placeLabel}
                typeName={name}
                unitM3={loaded.unitM3}
                hueOf={hueOf}
                dangerOf={dangerOf}
                selected={selected}
                onToggle={toggle}
                collapsed={collapsed}
                onToggleCollapsed={(groupKey) =>
                  setFolded(() => {
                    const next = new Set(collapsed);
                    if (next.has(groupKey)) next.delete(groupKey);
                    else next.add(groupKey);
                    return next;
                  })
                }
                atDestination={atDestination}
              />
            </section>
            {planFailed && <p className="text-text-dim">{t('assets.movePlan.planFailed')}</p>}
            <div className="sticky -bottom-3 mt-auto -mx-3 -mb-3 flex flex-wrap items-center gap-x-2 gap-y-2 border-t border-line bg-panel px-3 pt-2 pb-2">
              <div className="flex min-w-0 basis-full flex-col gap-1.5 sm:flex-1 sm:basis-0">
                <div className="flex h-2.5 overflow-hidden rounded-full bg-line" aria-hidden="true">
                  {segments.map((s) => (
                    <i
                      key={s.key}
                      className="block h-full"
                      style={{ width: `${s.share * 100}%`, background: pickupHueVar(hueOf(s.key)) }}
                    />
                  ))}
                </div>
                <span className="text-xs tabular-nums" aria-live="polite">
                  {totals.stacks + totals.ships === 0
                    ? t('assets.movePlan.pickedNothing')
                    : t('assets.movePlan.pickedSummary', {
                        what: pickedWhat,
                        volume: formatCubicMetres(totals.m3),
                      })}
                </span>
                {totals.stacks + totals.ships > 0 && !hasDestination && (
                  <span className="text-xs text-text-dim">
                    {t('assets.movePlan.pickDestination')}
                  </span>
                )}
              </div>
              <Button
                variant="primary"
                className="max-sm:flex-1"
                aria-disabled={totals.stacks + totals.ships === 0 || !hasDestination || undefined}
                loading={working}
                onClick={() => void showPlan()}
              >
                {t('assets.movePlan.showPlan')}
              </Button>
            </div>
          </>
        )}
      </div>
      {replacedHaul && (
        <Toast
          message={t('assets.movePlan.haulReplaced')}
          undo={{
            label: t('assets.movePlan.haul.undo'),
            onUndo: () => {
              void setSavedHaul(replacedHaul);
              setReplacedHaul(null);
            },
          }}
          onClose={() => setReplacedHaul(null)}
        />
      )}
      <ToastStack
        items={pendingClears.items}
        undoLabel={t('assets.movePlan.haul.undo')}
        onUndo={pendingClears.undo}
        onClose={pendingClears.commit}
      />
    </section>
  );
}

function coveredLocations(
  systems: ReadonlyMap<number, number | null> | undefined,
  system: number | null,
  station: number | null
): Set<number> {
  const ids = new Set<number>();
  if (station !== null) ids.add(station);
  else if (system !== null) for (const [id, sys] of systems ?? []) if (sys === system) ids.add(id);
  return ids;
}

interface PlanInputs {
  selected: ReadonlySet<string>;
  destSystem: number | null;
  destStation: number | null;
  searched: { id: number; name: string; systemId: number } | null;
}

interface HullSourceData {
  catalogue: FittingCatalogue | null;
  catalogueFailed: boolean;
  profile: PilotProfile | null;
  profileFailed: boolean;
  skillsKnown: boolean;
}

function HullSource({
  characterId,
  intoRef,
}: {
  characterId: number | null;
  intoRef: { current: HullSourceData };
}) {
  const catalogue = useFittingCatalogue();
  const catalogueFailed = useFittingCatalogueFailed();
  const { profile, failed: profileFailed, skillsKnown } = usePilotProfile(characterId);
  useEffect(() => {
    intoRef.current = { catalogue, catalogueFailed, profile, profileFailed, skillsKnown };
  }, [intoRef, catalogue, catalogueFailed, profile, profileFailed, skillsKnown]);
  return null;
}
