import { uidForCharacter } from '../../../../src/sync/uid';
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

export const uidOf = (pilot: Pilot): string => uidForCharacter(pilot.id);

export const HFIND: Corp = {
  id: CORPORATION.id,
  name: CORPORATION.name,
  ticker: CORPORATION.ticker,
};

export const P_ARDEN = makePilot(ARDEN.id, ARDEN.name, ARDEN.ownerHash, HFIND);

export const EMBC: Corp = { id: 98_000_031, name: 'Ember Covenant', ticker: 'EMBC' };
export const SWYD: Corp = { id: 98_000_041, name: 'Saltwind Yards', ticker: 'SWYD' };

export const P_RHEA = makePilot(90_000_021, 'Rhea Callisto', 'WORLD-RHEA', HFIND);
export const P_SELA = makePilot(90_000_031, 'Sela Marrow', 'WORLD-SELA', EMBC);
export const P_BRANN = makePilot(90_000_041, 'Brann Oakes', 'WORLD-BRANN', SWYD);
export const P_JUNO = makePilot(90_000_042, 'Juno Kade', 'WORLD-JUNO', SWYD);
export const P_VEX = makePilot(90_000_051, 'Vex Halloran', 'WORLD-VEX', EMBC);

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

export const CAST_MEMBERS: readonly Pilot[] = [P_ARDEN, P_RHEA, P_SELA, P_BRANN, P_JUNO];
export const CAST_PILOTS: readonly Pilot[] = [...CAST_MEMBERS, P_VEX];
export const ROSTER = createRoster(CAST_PILOTS);
