import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ESI_FANOUT_CONCURRENCY, mapWithConcurrencyLimit } from '@/lib/concurrency';
import { loadTypeNames } from '@/features/character/typeNames';
import { NO_NAMES } from '@/lib/emptyCollections';
import { useExpiringWindowMs } from '../expiringWindow';
import { cadenceHours, useCadence } from '../cadencePref';
import { loadPlanetName } from '../names';
import { useShowAltColonies } from '../showAltColoniesPref';
import { setIdleExpected, useIdleExpected } from './idleExpectedPref';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { piTypeNames } from './coloniesNames';
import { useColoniesAdvice } from './useColoniesAdvice';
import { askOneAltAdvice, groupAltColonies, type AltCharacterAdvice } from './altAdvice';
import { loadSystemNameAndSecurity } from '@/features/character/systemSecurity';
import { EMPTY_ROSTER, NO_DETAILS, mergeNames, type Snapshot } from './coloniesSnapshot';
import {
  colonyCheckRow,
  HOUR_MS,
  sortRows,
  todayCheck,
  type ColonyCheckRow,
} from './coloniesModel';

export function useColoniesModel(characterId: number, data: Snapshot | null) {
  const { t } = useTranslation();
  const expiringWindowMs = useExpiringWindowMs();
  const cadence = useCadence((state) => state.value);
  const { haulHours } = cadenceHours(cadence);
  const showAltColonies = useShowAltColonies((state) => state.value);
  const idleExpected = useIdleExpected((state) => state.value);
  useHydratedStore(useShowAltColonies);
  useHydratedStore(useIdleExpected);

  const planetsResult = data?.planetsResult ?? null;
  const details = data?.details ?? NO_DETAILS;
  const cachedPlanetNames = data?.planetNames ?? NO_NAMES;
  const cachedPinTypeNames = data?.pinTypeNames ?? NO_NAMES;
  const cachedProductNames = data?.productNames ?? NO_NAMES;
  const schematicNames = data?.schematicNames ?? NO_NAMES;
  const roster = data?.roster ?? EMPTY_ROSTER;
  const pi = data?.pi ?? null;
  const activeCharacterName =
    data?.activeCharacterName ?? t('pi.characterLabel', { id: characterId });

  const [publicPlanetNames, setPublicPlanetNames] = useState<ReadonlyMap<number, string>>(NO_NAMES);
  const [publicTypeNames, setPublicTypeNames] = useState<ReadonlyMap<number, string>>(NO_NAMES);
  const planetNames = useMemo(
    () => mergeNames(publicPlanetNames, cachedPlanetNames),
    [publicPlanetNames, cachedPlanetNames]
  );
  const piNames = useMemo(() => piTypeNames(pi), [pi]);
  const pinTypeNames = useMemo(
    () => mergeNames(mergeNames(publicTypeNames, cachedPinTypeNames), piNames),
    [piNames, publicTypeNames, cachedPinTypeNames]
  );
  const productNames = useMemo(
    () => mergeNames(mergeNames(publicTypeNames, cachedProductNames), piNames),
    [piNames, publicTypeNames, cachedProductNames]
  );

  useEffect(() => {
    if (!showAltColonies) return;
    const missingTypeIds = new Set<number>();
    for (const colony of roster.colonies) {
      for (const pin of colony.detail?.pins ?? []) {
        if (!pinTypeNames.has(pin.type_id) && !productNames.has(pin.type_id)) {
          missingTypeIds.add(pin.type_id);
        }
        const productId = pin.extractor_details?.product_type_id;
        if (
          productId !== undefined &&
          !pinTypeNames.has(productId) &&
          !productNames.has(productId)
        ) {
          missingTypeIds.add(productId);
        }
      }
    }
    const missingPlanetIds = [
      ...new Set(
        roster.colonies
          .map((colony) => colony.planet.planet_id)
          .filter((id) => !planetNames.has(id))
      ),
    ];
    if (missingTypeIds.size === 0 && missingPlanetIds.length === 0) return;

    let cancelled = false;
    void (async () => {
      const resolvedPlanetNames = new Map<number, string>();
      const [typeNames] = await Promise.all([
        missingTypeIds.size > 0 ? loadTypeNames([...missingTypeIds]) : Promise.resolve(NO_NAMES),
        mapWithConcurrencyLimit(missingPlanetIds, ESI_FANOUT_CONCURRENCY, async (id) => {
          const name = await loadPlanetName(id);
          if (name) resolvedPlanetNames.set(id, name);
        }),
      ]);
      if (cancelled) return;
      if (typeNames.size > 0) setPublicTypeNames((prev) => new Map([...prev, ...typeNames]));
      if (resolvedPlanetNames.size > 0) {
        setPublicPlanetNames((prev) => new Map([...prev, ...resolvedPlanetNames]));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [showAltColonies, roster.colonies, pinTypeNames, productNames, planetNames]);

  const planAdvice = useColoniesAdvice(data ? characterId : null, data?.loadedAt ?? 0);
  const advice = planAdvice.advice;
  const nowMs = planAdvice.snapshot?.nowMs ?? data?.loadedAt ?? 0;

  const planets = useMemo(() => planetsResult?.data ?? [], [planetsResult]);
  const ownRows = useMemo(
    () =>
      sortRows(
        planets.map((planet) =>
          colonyCheckRow({
            characterId,
            planet,
            detail: details.get(planet.planet_id)?.cached?.data ?? null,
            pi,
            radiusKm: planAdvice.snapshot?.planetRadiusKm.get(planet.planet_id) ?? null,
            nowMs,
            windowMs: expiringWindowMs,
            haulHours,
            advice: advice?.colonies.find((c) => c.planetId === planet.planet_id) ?? null,
            expectedIdle: idleExpected[`${characterId}:${planet.planet_id}`] ?? null,
          })
        )
      ),
    [
      planets,
      details,
      pi,
      planAdvice.snapshot,
      nowMs,
      expiringWindowMs,
      haulHours,
      advice,
      characterId,
      idleExpected,
    ]
  );

  const [altSecurity, setAltSecurity] = useState<ReadonlyMap<number, number | null>>(new Map());
  const knownSecurity = planAdvice.snapshot?.securityBySystem;
  useEffect(() => {
    if (!showAltColonies || !knownSecurity) return;
    const missing = [
      ...new Set(roster.colonies.map((colony) => colony.planet.solar_system_id)),
    ].filter((id) => !knownSecurity.has(id) && !altSecurity.has(id));
    if (missing.length === 0) return;
    let cancelled = false;
    void Promise.all(
      missing.map((id) =>
        loadSystemNameAndSecurity(id).then(
          (system) => [id, system.security] as const,
          () => [id, null] as const
        )
      )
    ).then((resolved) => {
      if (!cancelled) setAltSecurity((prev) => new Map([...prev, ...resolved]));
    });
    return () => {
      cancelled = true;
    };
  }, [showAltColonies, roster.colonies, knownSecurity, altSecurity]);
  const [altBuilt, setAltBuilt] = useState<{
    input: unknown;
    byCharacter: ReadonlyMap<number, AltCharacterAdvice>;
  } | null>(null);
  useEffect(() => {
    if (!planAdvice.input || !showAltColonies) return;
    const input = planAdvice.input;
    const security = new Map([...altSecurity, ...(knownSecurity ?? [])]);
    const todo = [...groupAltColonies(roster.colonies, security)];
    const built = new Map<number, AltCharacterAdvice>();
    let live = true;
    void (async () => {
      for (const [characterId, owned] of todo) {
        built.set(characterId, await askOneAltAdvice(input, owned, security));
        await new Promise((resolve) => setTimeout(resolve, 0));
        if (!live) return;
      }
      setAltBuilt({ input, byCharacter: new Map(built) });
    })();
    return () => {
      live = false;
    };
  }, [planAdvice.input, roster.colonies, showAltColonies, altSecurity, knownSecurity]);
  const altAdvice =
    showAltColonies && planAdvice.input && altBuilt?.input === planAdvice.input
      ? altBuilt.byCharacter
      : null;
  const altGroups = useMemo(() => {
    const byCharacter = new Map<
      number,
      {
        characterName: string;
        fetchedAt: Date;
        colonies: {
          row: ColonyCheckRow;
          planet: (typeof roster.colonies)[number]['planet'];
          detail: (typeof roster.colonies)[number]['detail'];
        }[];
      }
    >();
    for (const colony of roster.colonies) {
      const row = colonyCheckRow({
        characterId: colony.characterId,
        planet: colony.planet,
        detail: colony.detail,
        pi,
        radiusKm: planAdvice.snapshot?.planetRadiusKm.get(colony.planet.planet_id) ?? null,
        nowMs,
        windowMs: expiringWindowMs,
        haulHours,
        advice: altAdvice?.get(colony.characterId)?.byPlanetId.get(colony.planet.planet_id) ?? null,
        dataAgeHours: Math.max(0, (nowMs - colony.oldestFetchedAt.getTime()) / HOUR_MS),
        expectedIdle: idleExpected[`${colony.characterId}:${colony.planet.planet_id}`] ?? null,
      });
      const group = byCharacter.get(colony.characterId);
      const entry = { row, planet: colony.planet, detail: colony.detail };
      if (group) group.colonies.push(entry);
      else
        byCharacter.set(colony.characterId, {
          characterName: colony.characterName,
          fetchedAt: colony.oldestFetchedAt,
          colonies: [entry],
        });
    }
    return [...byCharacter.entries()].map(([altId, group]) => {
      const sorted = sortRows(group.colonies.map((entry) => entry.row));
      const byKey = new Map(group.colonies.map((entry) => [entry.row.key, entry]));
      return {
        characterId: altId,
        characterName: group.characterName,
        fetchedAt: group.fetchedAt,
        makesPerDay: altAdvice?.get(altId)?.makesPerDay ?? null,
        colonies: sorted.map((row) => ({ ...byKey.get(row.key)!, row })),
      };
    });
  }, [
    roster,
    pi,
    planAdvice.snapshot,
    altAdvice,
    nowMs,
    expiringWindowMs,
    haulHours,
    idleExpected,
  ]);

  useEffect(() => {
    const rows = [...ownRows, ...altGroups.flatMap((group) => group.colonies.map((c) => c.row))];
    for (const row of rows) if (row.idleMark === 'stale') setIdleExpected(row.key, null);
  }, [ownRows, altGroups]);

  const includeAlts = showAltColonies && altGroups.length > 0;
  const todayRows = useMemo(
    () => [
      ...ownRows,
      ...(includeAlts ? altGroups.flatMap((g) => g.colonies.map((c) => c.row)) : []),
    ],
    [ownRows, altGroups, includeAlts]
  );
  const check = useMemo(() => todayCheck(todayRows, nowMs), [todayRows, nowMs]);

  return {
    planetsResult,
    details,
    schematicNames,
    roster,
    pi,
    activeCharacterName,
    planetNames,
    pinTypeNames,
    productNames,
    planAdvice,
    advice,
    nowMs,
    planets,
    ownRows,
    altGroups,
    includeAlts,
    todayRows,
    check,
  };
}

export type ColoniesModel = ReturnType<typeof useColoniesModel>;
