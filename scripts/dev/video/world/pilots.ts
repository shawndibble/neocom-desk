import { ARDEN, CAST, CORPORATION } from './cast';

export interface Corp {
  id: number;
  name: string;
  ticker: string;
}

export interface Pilot {
  id: number;
  name: string;
  ownerHash: string;
  corpId: number;
  corpName: string;
  corpTicker: string;
}

export const makePilot = (id: number, name: string, ownerHash: string, corp: Corp): Pilot => ({
  id,
  name,
  ownerHash,
  corpId: corp.id,
  corpName: corp.name,
  corpTicker: corp.ticker,
});

export const uidOf = (pilot: Pilot): string => `char:${pilot.id}`;

export const HFIND: Corp = {
  id: CORPORATION.id,
  name: CORPORATION.name,
  ticker: CORPORATION.ticker,
};

export const P_ARDEN = makePilot(ARDEN.id, ARDEN.name, ARDEN.ownerHash, HFIND);

export const createRoster = (pilots: readonly Pilot[]) => {
  const all = [P_ARDEN, ...pilots.filter((p) => p.id !== P_ARDEN.id)];
  const corps: Corp[] = [HFIND];
  for (const p of all) {
    if (!corps.some((c) => c.id === p.corpId))
      corps.push({ id: p.corpId, name: p.corpName, ticker: p.corpTicker });
  }
  return {
    pilots: all,
    corps,
    pilotById: (id: number): Pilot | undefined => all.find((p) => p.id === id),
    ownerHashById: Object.fromEntries([...CAST, ...all].map((p) => [p.id, p.ownerHash])) as Record<
      number,
      string
    >,
  };
};
