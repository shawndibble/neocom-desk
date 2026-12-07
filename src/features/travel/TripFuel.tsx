import { useCallback, type ReactNode } from 'react';
import type { TFunction } from 'i18next';
import { IconButton } from '@/components/ui';
import { Toast } from '@/components/ui/Toast';
import * as Icon from '@/components/ui/icons';
import { cx } from '@/lib/cx';
import { fuelCheck } from '@/engine/route/fuelCheck';
import { DOGMA_ATTRIBUTE } from '@/engine/fittings/types';
import { multibuyText } from '@/engine/market/haulingPlan';
import { placeLabel } from '@/features/assets/placeLabel';
import { useMarketHub } from '@/features/market/hub';
import { writeToClipboard } from '@/lib/clipboard';
import { maskIsk } from '@/lib/isk';
import { formatNumber } from '@/lib/numberLocale';
import { useCopyFeedback } from '@/lib/useCopyFeedback';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { DEFAULT_TRADE_HUB, getTradeHub } from '@/market/hubs';
import { getHubPrices } from '@/market/prices';
import { loadTypeInfo } from '@/sde/loadTypeInfo';
import { loadMarketTypesById } from '@/sde/marketTypesById';
import { useFuelOnHand, type FuelHolding } from './useFuelOnHand';

const COPIED_MS = 2000;
const SHOWN_PLACES = 3;

export interface TripFuelInput {
  typeId: number;
  shipTypeId: number;
  systemId: number;
  systemName: string;
}

interface FuelFacts {
  name: string | null;
  unitM3: number | null;
  bayM3: number | null;
  typeName: (typeId: number) => string | null;
}

async function loadFuelFacts(typeId: number, shipTypeId: number): Promise<FuelFacts> {
  const [types, ship] = await Promise.all([
    loadMarketTypesById(),
    loadTypeInfo(shipTypeId).catch(() => null),
  ]);
  const bay = ship?.attributes.find(([id]) => id === DOGMA_ATTRIBUTE.specialFuelBayCapacity)?.[1];
  const fuel = types.get(typeId);
  return {
    name: fuel?.name ?? null,
    unitM3: fuel?.volume ?? null,
    bayM3: bay !== undefined && bay > 0 ? bay : null,
    typeName: (id) => types.get(id)?.name ?? null,
  };
}

function useFuelPrice(typeId: number | null): { hubName: string; sellMin: number | null } {
  const hubId = useMarketHub((s) => s.value);
  const hub = getTradeHub(hubId) ?? DEFAULT_TRADE_HUB;
  const load = useCallback(async () => {
    const found = await getHubPrices(hub, [typeId as number]);
    return found.get(typeId as number)?.sellMin ?? null;
  }, [hub, typeId]);
  const result = useKeyedLoad(
    typeId === null ? null : `fuelPrice:${hub.stationId}:${typeId}`,
    load
  );
  return { hubName: hub.systemName, sellMin: result.status === 'ready' ? result.data : null };
}

function holdingLabel(t: TFunction, holding: FuelHolding, facts: FuelFacts): string {
  if (!holding.ship) {
    return placeLabel(holding.locationType, holding.locationId, holding.name, t);
  }
  return t(
    holding.ship.bay === 'fuel'
      ? 'travel.jumpDrive.fuelInShipBay'
      : 'travel.jumpDrive.fuelInShipCargo',
    {
      character: holding.ship.characterName,
      ship: facts.typeName(holding.ship.typeId) ?? t('travel.jumpDrive.fuelShipFallback'),
    }
  );
}

export function useTripFuelCost(
  t: TFunction,
  units: number,
  fuel: TripFuelInput | undefined
): { value: ReactNode; hint?: string } | null {
  const typeId = fuel?.typeId ?? null;
  const shipTypeId = fuel?.shipTypeId ?? null;
  const loadFacts = useCallback(
    () => loadFuelFacts(typeId as number, shipTypeId as number),
    [typeId, shipTypeId]
  );
  const factsLoad = useKeyedLoad(
    typeId === null ? null : `fuelFacts:${typeId}:${shipTypeId}`,
    loadFacts
  );
  const onHandLoad = useFuelOnHand(fuel?.typeId ?? null, fuel?.systemId ?? null);
  const price = useFuelPrice(typeId);
  const { copied, flash } = useCopyFeedback(COPIED_MS);
  if (!fuel || factsLoad.status !== 'ready' || factsLoad.data.name === null) return null;
  const facts = factsLoad.data;
  const onHand = onHandLoad.status === 'ready' ? onHandLoad.data : null;
  const check = fuelCheck({
    units,
    unitM3: facts.unitM3,
    bayM3: facts.bayM3,
    onHand: onHand?.total ?? null,
  });
  const name = facts.name as string;
  const status =
    check.short === null
      ? null
      : check.short === 0
        ? t('travel.jumpDrive.fuelAllOnHand')
        : t('travel.jumpDrive.fuelShort', { short: formatNumber(check.short) });

  const lines: string[] = [];
  if (check.needM3 !== null && facts.bayM3 !== null) {
    lines.push(
      check.bayFits
        ? t('travel.jumpDrive.fuelBayFits', {
            need: formatNumber(check.needM3),
            bay: formatNumber(facts.bayM3),
          })
        : t('travel.jumpDrive.fuelBayOver', {
            need: formatNumber(check.needM3),
            bay: formatNumber(facts.bayM3),
            over: formatNumber(check.overflowM3),
          })
    );
  }
  if (onHand) {
    lines.push(
      t('travel.jumpDrive.fuelOnHandLine', {
        total: formatNumber(onHand.total),
        system: fuel.systemName,
      })
    );
    const places = onHand.holdings
      .slice(0, SHOWN_PLACES)
      .map((holding) => `${formatNumber(holding.quantity)} · ${holdingLabel(t, holding, facts)}`);
    if (onHand.holdings.length > 1) lines.push(...places);
    const more = onHand.holdings.length - SHOWN_PLACES;
    if (more > 0) lines.push(t('travel.jumpDrive.fuelMore', { count: more }));
  }
  if (price.sellMin !== null) {
    lines.push(
      t('travel.jumpDrive.fuelCostLine', {
        cost: maskIsk(Math.round(units * price.sellMin)),
        hub: price.hubName,
      })
    );
  }

  const shortage = check.short ?? 0;
  const value = (
    <>
      {t('travel.jumpDrive.fuelNamed', { fuel: formatNumber(units), name })}
      {status && (
        <span className={cx('font-normal', shortage > 0 ? 'text-warning' : 'text-text-dim')}>
          {' '}
          · {status}
        </span>
      )}
      {shortage > 0 && (
        <IconButton
          icon={<Icon.CopyToClipboard />}
          label={t('travel.jumpDrive.fuelCopy')}
          size="sm"
          className="-my-2 ml-1 align-middle"
          onClick={() => {
            writeToClipboard(multibuyText([{ name, quantity: shortage }])).then(
              () => flash(),
              () => {}
            );
          }}
        />
      )}
      {copied && <Toast message={t('travel.jumpDrive.fuelCopied')} />}
    </>
  );
  return {
    value,
    hint: lines.length > 0 ? lines.join('\n') : undefined,
  };
}
