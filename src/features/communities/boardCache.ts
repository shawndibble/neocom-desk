import { MINUTE_MS } from '@/lib/age';
import {
  requestDeltaSince,
  type CommunityRequest,
  type PledgesByRequest,
  type RequestPledge,
} from '@/engine/communities/requests';
import {
  loadBoardVersion,
  loadCommunityPledges,
  loadCommunityPledgesSince,
  loadRequests,
  loadRequestsActiveSince,
} from './requestStore';
import { createVersionedCache } from './versionedCache';

export const BOARD_MAX_AGE_MS = 15 * MINUTE_MS;

interface CachedBoard {
  requests: Map<string, CommunityRequest>;
  pledges: PledgesByRequest | null;
}

export interface Board {
  requests: CommunityRequest[];
  pledges: PledgesByRequest | null;
}

const cache = createVersionedCache<CachedBoard>(BOARD_MAX_AGE_MS);

export function clearBoardCache(): void {
  cache.clear();
}

const newestFirst = (requests: Iterable<CommunityRequest>): CommunityRequest[] =>
  [...requests].sort((a, b) => b.createdAt - a.createdAt);

const pledgeMark = (pledges: PledgesByRequest): number =>
  Math.max(0, ...[...pledges.values()].flatMap((list) => list.map((p) => p.updatedAt)));

function mergePledges(
  before: PledgesByRequest,
  delta: ReadonlyMap<string, RequestPledge[]>
): PledgesByRequest {
  const merged = new Map(before);
  for (const [requestId, changed] of delta) {
    const kept = (merged.get(requestId) ?? []).filter((p) => !changed.some((c) => c.uid === p.uid));
    merged.set(requestId, [...kept, ...changed]);
  }
  return merged;
}

async function readWhole(characterId: number, communityId: string): Promise<Board> {
  const [requests, pledges] = await Promise.all([
    loadRequests(characterId, communityId),
    loadCommunityPledges(characterId, communityId).catch((err) => {
      console.warn('Community Pledges could not be read', err);
      return null;
    }),
  ]);
  return { requests, pledges };
}

async function readChanged(
  characterId: number,
  communityId: string,
  held: CachedBoard
): Promise<CachedBoard> {
  const heldPledges: PledgesByRequest = held.pledges ?? new Map();
  const [changedRequests, changedPledges] = await Promise.all([
    loadRequestsActiveSince(characterId, communityId, requestDeltaSince(held.requests.values())),
    loadCommunityPledgesSince(characterId, communityId, pledgeMark(heldPledges)),
  ]);
  const requests = new Map(held.requests);
  for (const request of changedRequests) requests.set(request.id, request);
  return { requests, pledges: mergePledges(heldPledges, changedPledges) };
}

export async function loadBoard(
  characterId: number,
  communityId: string,
  now = Date.now()
): Promise<Board> {
  const version = await loadBoardVersion(characterId, communityId);
  if (version === null) return readWhole(characterId, communityId);
  const board = await cache.load(`${characterId}:${communityId}`, version, now, {
    whole: async () => {
      const { requests, pledges } = await readWhole(characterId, communityId);
      return { requests: new Map(requests.map((r) => [r.id, r])), pledges };
    },
    delta: (held) => readChanged(characterId, communityId, held),
    keep: (value) => value.pledges !== null,
  });
  return { requests: newestFirst(board.requests.values()), pledges: board.pledges };
}
