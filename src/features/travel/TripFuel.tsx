import type { ReactNode } from 'react';
import type { TFunction } from 'i18next';
import { IconButton } from '@/components/ui';
import { Toast } from '@/components/ui/Toast';
import * as Icon from '@/components/ui/icons';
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

function useFuelPrice(typeId: number): { hubName: string; sellMin: number | null } {
  const hubId = useMarketHub((s) => s.value);
  const hub = getTradeHub(hubId) ?? DEFAULT_TRADE_HUB;
  const load = useKeyedLoad(`fuelPrice:${hub.stationId}:${typeId}`, async () => {
    const found = await getHubPrices(hub, [typeId]);
    return found.get(typeId)?.sellMin ?? null;
  });
  return { hubName: hub.systemName, sellMin: load.status === 'ready' ? load.data : null };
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
): { value: ReactNode; hint?: ReactNode } | null {
  const factsLoad = useKeyedLoad(fuel ? `fuelFacts:${fuel.typeId}:${fuel.shipTypeId}` : null, () =>
    loadFuelFacts((fuel as TripFuelInput).typeId, (fuel as TripFuelInput).shipTypeId)
  );
  const onHandLoad = useFuelOnHand(fuel?.typeId ?? null, fuel?.systemId ?? null);
  const price = useFuelPrice(fuel?.typeId ?? 0);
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
    const shown = onHand.holdings
      .slice(0, SHOWN_PLACES)
      .map(
        (holding) =>
          `${formatNumber(holding.quantity)} ${t('travel.jumpDrive.fuelIn', { place: holdingLabel(t, holding, facts) })}`
      );
    const more = onHand.holdings.length - shown.length;
    if (more > 0) shown.push(t('travel.jumpDrive.fuelMore', { count: more }));
    lines.push(
      t('travel.jumpDrive.fuelOnHandLine', {
        total: formatNumber(onHand.total),
        system: fuel.systemName,
        places: shown.join(', '),
      })
    );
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
      {status && <span className="font-normal text-text-dim"> · {status}</span>}
      {shortage > 0 && (
        <IconButton
          icon={<Icon.CopyToClipboard />}
          label={t('travel.jumpDrive.fuelCopy')}
          size="sm"
          onClick={() => {
            void writeToClipboard(multibuyText([{ name, quantity: shortage }])).then(() => flash());
          }}
        />
      )}
      {copied && <Toast message={t('travel.jumpDrive.fuelCopied')} />}
    </>
  );
  return {
    value,
    hint:
      lines.length > 0 ? (
        <>
          {lines.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </>
      ) : undefined,
  };
}
