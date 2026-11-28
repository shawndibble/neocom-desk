import { characterGet, characterPages } from './characterRequest';
import { esiFetch } from '../client';
import type { EsiResult } from '../client';
import { fetchAllPagesStatus, type TruncatableResult } from '../paginated';
import type { EndpointOptions } from './options';

export interface CharacterContact {
  contact_id: number;
  contact_type: 'character' | 'corporation' | 'alliance' | 'faction';
  standing: number;
  is_blocked?: boolean;
  is_watched?: boolean;
  label_ids?: number[];
}

export function getCharacterContacts(
  characterId: number,
  options: EndpointOptions = {}
): Promise<TruncatableResult<CharacterContact>> {
  return characterPages<CharacterContact>('getCharacterContacts', characterId, options);
}

export type OrgContact = Pick<CharacterContact, 'contact_id' | 'contact_type' | 'standing'>;

export function getCorporationContacts(
  characterId: number,
  corporationId: number,
  options: EndpointOptions = {}
): Promise<TruncatableResult<OrgContact>> {
  return fetchAllPagesStatus<OrgContact>(`/corporations/${corporationId}/contacts`, {
    ...options,
    characterId,
    endpointId: 'getCorporationContacts',
  });
}

export function getAllianceContacts(
  characterId: number,
  allianceId: number,
  options: EndpointOptions = {}
): Promise<TruncatableResult<OrgContact>> {
  return fetchAllPagesStatus<OrgContact>(`/alliances/${allianceId}/contacts`, {
    ...options,
    characterId,
    endpointId: 'getAllianceContacts',
  });
}

export interface CharacterContactLabel {
  label_id: number;
  label_name: string;
}

export function getCharacterContactLabels(
  characterId: number,
  options: EndpointOptions = {}
): Promise<EsiResult<CharacterContactLabel[]>> {
  return characterGet<CharacterContactLabel[]>('getCharacterContactLabels', characterId, options);
}

export interface CharacterStanding {
  from_id: number;
  from_type: 'agent' | 'npc_corp' | 'faction';
  standing: number;
}

export function getCharacterStandings(
  characterId: number,
  options: EndpointOptions = {}
): Promise<EsiResult<CharacterStanding[]>> {
  return characterGet<CharacterStanding[]>('getCharacterStandings', characterId, options);
}

export interface LoyaltyStoreRequiredItem {
  quantity: number;
  type_id: number;
}

export interface LoyaltyStoreOffer {
  isk_cost: number;
  lp_cost: number;
  offer_id: number;
  quantity: number;
  required_items: LoyaltyStoreRequiredItem[];
  type_id: number;
}

export function getLoyaltyStoreOffers(
  corporationId: number,
  options: EndpointOptions = {}
): Promise<EsiResult<LoyaltyStoreOffer[]>> {
  return esiFetch<LoyaltyStoreOffer[]>(`/loyalty/stores/${corporationId}/offers/`, {
    ...options,
    endpointId: 'getLoyaltyStoreOffers',
  });
}
