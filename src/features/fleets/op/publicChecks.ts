import { isNpcCorporationId } from '@/esi/entityIds';
import { resolveAffiliations } from '@/features/character/affiliations';
import {
  characterStanding,
  loadViewerStandings,
  type EffectiveStanding,
} from '@/features/character/contactStandings';
import { resolveNames } from '@/features/character/names';
import { loadPublicEmploymentHistory } from '@/features/character/publicInfoData';
import { vettingBackend } from '@/features/corp/vetting/vettingClient';
import { loadCorpFacts } from '@/features/interactions/corpFacts';
import type { CorpKill } from '@/features/interactions/corpOtherInteractions';
import { DAY_MS } from '@/lib/age';
import { fetchKillmailHistory } from '@/lib/zkillboard';

const WINDOW_MS = 90 * DAY_MS;
const HISTORY_MS = 180 * DAY_MS;

export interface OurLoss {
  killmailId: number;
  at: number;
  value: number | null;
  victimId: number | null;
  victimName: string | null;
}

export interface PublicChecks {
  corporationId: number | null;
  corporationName: string | null;
  inCorpMs: number | null;
  recentCorps: number | null;
  kills: number | null;
  losses: number | null;
  killedOurs: OurLoss[] | null;
  watchlisted: string[];
  standing: EffectiveStanding | null;
}

export interface PublicCheckViewer {
  characterId: number | null;
  accountIds: readonly number[];
  canVet: boolean;
}

const orNull = <T>(work: Promise<T>): Promise<T | null> => work.catch(() => null);

async function ourLosses(kills: readonly CorpKill[]): Promise<OurLoss[]> {
  const lost = kills.filter((kill) => kill.side === 'weLost').sort((a, b) => b.at - a.at);
  const names = await orNull(
    resolveNames(lost.flatMap((kill) => (kill.victimId === null ? [] : [kill.victimId])))
  );
  return lost.map(({ killmailId, at, value, victimId }) => ({
    killmailId,
    at,
    value,
    victimId,
    victimName: victimId === null ? null : (names?.get(victimId) ?? null),
  }));
}

export async function loadPublicChecks(
  pilotId: number,
  { characterId, accountIds, canVet }: PublicCheckViewer
): Promise<PublicChecks> {
  const [affiliations, mine, history, involved] = await Promise.all([
    resolveAffiliations([pilotId, ...(characterId === null ? [] : [characterId])]),
    orNull(loadViewerStandings(characterId)),
    orNull(loadPublicEmploymentHistory(pilotId)),
    orNull(fetchKillmailHistory('characterID', pilotId)),
  ]);
  const theirs = affiliations.get(pilotId);
  const corporationId = theirs?.corporation_id ?? null;
  const own = mine?.corporationId ?? null;
  const now = Date.now();
  const recent = involved?.ok
    ? involved.entries.filter(
        (entry) => entry.detail?.time && now - Date.parse(entry.detail.time) <= WINDOW_MS
      )
    : null;
  const current = history?.rows.find((row) => row.ongoing);

  const [names, killedOurs, watchlisted] = await Promise.all([
    orNull(resolveNames(corporationId === null ? [] : [corporationId])),
    own === null || isNpcCorporationId(own) || own === corporationId
      ? null
      : orNull(
          loadCorpFacts({ otherId: pilotId, corporationId: own, characterIds: [...accountIds] })
            .kills()
            .then((kills) => ourLosses(kills))
        ),
    !canVet || own === null || characterId === null
      ? []
      : vettingBackend()
          .overview(characterId, own)
          .then(({ settings }) => {
            const theirIds = new Set([
              pilotId,
              corporationId,
              theirs?.alliance_id,
              ...(history?.rows.map((row) => row.corporationId) ?? []),
            ]);
            return settings.watchlist
              .filter((entry) => theirIds.has(entry.id))
              .map((entry) => entry.name);
          })
          .catch(() => []),
  ]);

  return {
    corporationId,
    corporationName: corporationId === null ? null : (names?.get(corporationId) ?? null),
    inCorpMs: current ? current.tenureSeconds * 1000 : null,
    recentCorps: history
      ? history.rows.filter((row) => !row.ongoing && now - Date.parse(row.startDate) <= HISTORY_MS)
          .length
      : null,
    kills: recent ? recent.filter((entry) => entry.side === 'kill').length : null,
    losses: recent ? recent.filter((entry) => entry.side === 'loss').length : null,
    killedOurs,
    watchlisted,
    standing: characterStanding(mine?.index ?? new Map(), pilotId, affiliations),
  };
}
