import { ALLIANCE_ID, CHARACTER_ID, CORPORATION_ID } from '../../../../e2e/support/fixtureData';

export const ARDEN = { id: CHARACTER_ID, name: 'Arden Kessil', ownerHash: 'WORLD-ARDEN' } as const;
export const MIRA = { id: 90_000_011, name: 'Mira Voskane', ownerHash: 'WORLD-MIRA' } as const;
export const TOBIN = { id: 90_000_012, name: 'Tobin Raske', ownerHash: 'WORLD-TOBIN' } as const;

export type CastMember = { id: number; name: string; ownerHash: string };
export const CAST: readonly CastMember[] = [ARDEN, MIRA, TOBIN];
export const CAST_IDS: readonly number[] = CAST.map((member) => member.id);

export const CORPORATION = {
  id: CORPORATION_ID,
  name: 'Halcyon Forge Industries',
  ticker: 'HFIND',
} as const;
export const ALLIANCE = {
  id: ALLIANCE_ID,
  name: 'Northern Lantern Collective',
  ticker: 'NLC',
} as const;

export const SYSTEMS = {
  nourvukaiken: 30001376,
  tunttaras: 30001379,
  sarekuwa: 30001377,
  jita: 30000142,
  amarr: 30002187,
  dodixie: 30002659,
  rens: 30002510,
} as const;

export const STATIONS = {
  nourvukaiken: 60003832,
  tunttaras: 60003826,
  sarekuwa: 60003838,
  jita: 60003760,
  amarr: 60008494,
  dodixie: 60011866,
  rens: 60004588,
} as const;

export const REGIONS = {
  lonetrek: 10000016,
  forge: 10000002,
  domain: 10000043,
  sinqLaison: 10000032,
  heimatar: 10000030,
} as const;

export const STATION_PLACE: Record<number, { systemId: number; regionId: number; system: string }> =
  {
    [STATIONS.nourvukaiken]: {
      systemId: SYSTEMS.nourvukaiken,
      regionId: REGIONS.lonetrek,
      system: 'Nourvukaiken',
    },
    [STATIONS.tunttaras]: {
      systemId: SYSTEMS.tunttaras,
      regionId: REGIONS.lonetrek,
      system: 'Tunttaras',
    },
    [STATIONS.sarekuwa]: {
      systemId: SYSTEMS.sarekuwa,
      regionId: REGIONS.lonetrek,
      system: 'Sarekuwa',
    },
    [STATIONS.jita]: { systemId: SYSTEMS.jita, regionId: REGIONS.forge, system: 'Jita' },
    [STATIONS.amarr]: { systemId: SYSTEMS.amarr, regionId: REGIONS.domain, system: 'Amarr' },
    [STATIONS.dodixie]: {
      systemId: SYSTEMS.dodixie,
      regionId: REGIONS.sinqLaison,
      system: 'Dodixie',
    },
    [STATIONS.rens]: { systemId: SYSTEMS.rens, regionId: REGIONS.heimatar, system: 'Rens' },
  };

export const NPC = {
  concord: { id: 1_000_125, name: 'CONCORD' },
  scc: { id: 1_000_132, name: 'Secure Commerce Commission' },
  caldariNavy: { id: 1_000_035, name: 'Caldari Navy' },
} as const;
