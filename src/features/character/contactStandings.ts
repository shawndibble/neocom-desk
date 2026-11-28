import type { CharacterAffiliation, OrgContact } from '@/esi/endpoints';
import { isNpcCorporationId } from '@/esi/entityIds';
import { standingBand, type StandingBand } from '@/engine/standings';
import { resolveAffiliations } from './affiliations';
import { loadContacts, loadOrgContacts } from './contacts';

export type StandingSource = OrgContact['contact_type'];

export type StandingOwner = 'personal' | 'corporation' | 'alliance';

export type ContactLists = Partial<Record<StandingOwner, readonly OrgContact[]>>;

export interface StandingTarget {
  characterId?: number;
  corporationId?: number;
  allianceId?: number;
  factionId?: number;
}

export interface EffectiveStanding {
  standing: number;
  band: StandingBand;
  source: StandingSource;
  sourceId: number;
  owner: StandingOwner;
  inherited: boolean;
  contact: OrgContact;
}

export type ContactStandingIndex = ReadonlyMap<string, OrgContact>;

export const NO_STANDING_INDEX: ContactStandingIndex = new Map();

const OWNERS: readonly StandingOwner[] = ['personal', 'corporation', 'alliance'];

const TIERS: readonly [StandingSource, keyof StandingTarget][] = [
  ['character', 'characterId'],
  ['corporation', 'corporationId'],
  ['alliance', 'allianceId'],
  ['faction', 'factionId'],
];

function indexKey(owner: StandingOwner, contactType: StandingSource, contactId: number): string {
  return `${owner}:${contactType}:${contactId}`;
}

export function buildContactStandingIndex(lists: ContactLists): ContactStandingIndex {
  const index = new Map<string, OrgContact>();
  for (const owner of OWNERS) {
    for (const contact of lists[owner] ?? []) {
      const key = indexKey(owner, contact.contact_type, contact.contact_id);
      if (!index.has(key)) index.set(key, contact);
    }
  }
  return index;
}

function rank(value: number): number {
  if (value > 0) return 20 + value;
  if (value < 0) return 10 - value;
  return 0;
}

export function effectiveStanding(
  index: ContactStandingIndex,
  target: StandingTarget
): EffectiveStanding | null {
  let best: EffectiveStanding | null = null;
  for (const owner of OWNERS) {
    for (const [source, field] of TIERS) {
      const id = target[field];
      if (id === undefined) continue;
      const contact = index.get(indexKey(owner, source, id));
      if (!contact) continue;
      if (best === null || rank(contact.standing) > rank(best.standing)) {
        best = {
          standing: contact.standing,
          band: standingBand(contact.standing),
          source,
          sourceId: id,
          owner,
          inherited: owner !== 'personal' || source !== 'character',
          contact,
        };
      }
    }
  }
  return best;
}

export function characterStanding(
  index: ContactStandingIndex,
  characterId: number,
  affiliations: ReadonlyMap<number, CharacterAffiliation>
): EffectiveStanding | null {
  const affiliation = affiliations.get(characterId);
  return effectiveStanding(index, {
    characterId,
    corporationId: affiliation?.corporation_id,
    allianceId: affiliation?.alliance_id,
    factionId: affiliation?.faction_id,
  });
}

export interface ViewerStandings {
  index: ContactStandingIndex;
  corporationId: number | null;
  allianceId: number | null;
}

export const NO_VIEWER_STANDINGS: ViewerStandings = {
  index: NO_STANDING_INDEX,
  corporationId: null,
  allianceId: null,
};

export async function loadViewerStandings(characterId: number): Promise<ViewerStandings> {
  const personal = loadContacts(characterId)
    .then((result) => result.cached?.data ?? [])
    .catch(() => []);
  const own = (await resolveAffiliations([characterId]).catch(() => new Map())).get(characterId);
  const corporationId: number | null = own?.corporation_id ?? null;
  const allianceId: number | null = own?.alliance_id ?? null;
  const [mine, corporation, alliance] = await Promise.all([
    personal,
    corporationId === null || isNpcCorporationId(corporationId)
      ? []
      : loadOrgContacts(characterId, 'corporation', corporationId).catch(() => []),
    allianceId === null ? [] : loadOrgContacts(characterId, 'alliance', allianceId).catch(() => []),
  ]);
  return {
    index: buildContactStandingIndex({ personal: mine, corporation, alliance }),
    corporationId,
    allianceId,
  };
}
