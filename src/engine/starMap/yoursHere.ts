import { buildAssetTree, type EngineAsset } from '@/engine/assetTree';

export interface CachedRead<T> {
  data: T;
  fetchedAt: Date;
}

type CachedReads<T> = ReadonlyMap<number, CachedRead<T>>;

export interface YoursHereCharacter {
  characterId: number;
  name: string;
}

export interface JobLike {
  facility_id: number;
  status: string;
  end_date: string;
}

interface OrderLike {
  location_id: number;
  is_buy_order?: boolean;
  price: number;
  volume_remain: number;
}

interface PlanetLike {
  solar_system_id: number;
  planet_type: string;
}

export interface YoursHereInput {
  characters: readonly YoursHereCharacter[];
  systemId: number;
  isHere: (locationId: number) => boolean;
  priceByTypeId: ReadonlyMap<number, number>;
  assets: CachedReads<readonly EngineAsset[]>;
  clones: CachedReads<{ jump_clones: readonly { location_id: number }[] }>;
  jobs: CachedReads<readonly JobLike[]>;
  orders: CachedReads<readonly OrderLike[]>;
  planets: CachedReads<readonly PlanetLike[]>;
}

interface Owned {
  characterId: number;
  characterName: string;
}

export interface AssetPlaceRow extends Owned {
  locationId: number;
  value: number;
  fetchedAt: Date;
}

export interface ClonesRow extends Owned {
  clones: number;
}

export interface JobsRow extends Owned {
  jobs: JobLike[];
}

export interface OrdersRow extends Owned {
  sell: number;
  buy: number;
  isk: number;
}

export interface ColoniesRow extends Owned {
  planetTypes: string[];
}

export type YoursHereGroup<Row> =
  { status: 'notLoaded' } | { status: 'ready'; fetchedAt: Date; rows: Row[]; notLoaded: string[] };

export interface YoursHere {
  assets: YoursHereGroup<AssetPlaceRow>;
  clones: YoursHereGroup<ClonesRow>;
  jobs: YoursHereGroup<JobsRow>;
  orders: YoursHereGroup<OrdersRow>;
  colonies: YoursHereGroup<ColoniesRow>;
}

const OPEN_JOB_STATUSES: ReadonlySet<string> = new Set(['active', 'ready']);

function group<T, Row>(
  characters: readonly YoursHereCharacter[],
  reads: CachedReads<T>,
  rowsFor: (data: T, owner: Owned, fetchedAt: Date) => Row[]
): YoursHereGroup<Row> {
  let fetchedAt: Date | null = null;
  const rows: Row[] = [];
  const notLoaded: string[] = [];
  for (const { characterId, name } of characters) {
    const read = reads.get(characterId);
    if (!read) {
      notLoaded.push(name);
      continue;
    }
    if (fetchedAt === null || read.fetchedAt < fetchedAt) fetchedAt = read.fetchedAt;
    rows.push(...rowsFor(read.data, { characterId, characterName: name }, read.fetchedAt));
  }
  return fetchedAt === null
    ? { status: 'notLoaded' }
    : { status: 'ready', fetchedAt, rows, notLoaded };
}

export function yoursHere(input: YoursHereInput): YoursHere {
  const { characters, isHere, systemId } = input;
  return {
    assets: group(characters, input.assets, (assets, owner, fetchedAt) =>
      buildAssetTree(assets, input.priceByTypeId)
        .filter((place) => place.locationType !== 'solar_system' && isHere(place.locationId))
        .map((place) => ({
          ...owner,
          locationId: place.locationId,
          value: place.estimatedValue,
          fetchedAt,
        }))
    ),
    clones: group(characters, input.clones, ({ jump_clones }, owner) => {
      const clones = jump_clones.filter((clone) => isHere(clone.location_id)).length;
      return clones > 0 ? [{ ...owner, clones }] : [];
    }),
    jobs: group(characters, input.jobs, (all, owner) => {
      const jobs = all.filter(
        (job) => OPEN_JOB_STATUSES.has(job.status) && isHere(job.facility_id)
      );
      return jobs.length > 0 ? [{ ...owner, jobs }] : [];
    }),
    orders: group(characters, input.orders, (all, owner) => {
      const orders = all.filter((order) => isHere(order.location_id));
      if (orders.length === 0) return [];
      const buy = orders.filter((order) => order.is_buy_order === true).length;
      const isk = orders.reduce((sum, order) => sum + order.price * order.volume_remain, 0);
      return [{ ...owner, sell: orders.length - buy, buy, isk }];
    }),
    colonies: group(characters, input.planets, (planets, owner) => {
      const planetTypes = planets
        .filter((planet) => planet.solar_system_id === systemId)
        .map((planet) => planet.planet_type);
      return planetTypes.length > 0 ? [{ ...owner, planetTypes }] : [];
    }),
  };
}

export function yoursHereIsEmpty(result: YoursHere): boolean {
  return Object.values(result).every(
    (g: YoursHereGroup<unknown>) =>
      g.status === 'ready' && g.rows.length === 0 && g.notLoaded.length === 0
  );
}
