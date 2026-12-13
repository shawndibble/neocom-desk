import { PILOTS, REGULARS } from './fleetOpsFixtures';

export interface SharedOp {
  readonly id: string;
  readonly title: string;
  readonly when: string;
  readonly theirs: string;
  readonly yours: string;
}

export interface InfoSubject {
  readonly name: string;
  readonly characterId?: number;
  readonly corporationId?: number;
  readonly allianceId?: number;
  readonly line: string;
  readonly tabs: readonly (
    'character' | 'corporation' | 'alliance' | 'employment' | 'interactions'
  )[];
  readonly fleets: {
    readonly figures: readonly { readonly label: string; readonly value: string }[];
    readonly theirsHeader: string;
    readonly ops: readonly SharedOp[];
  } | null;
}

const MIRA = REGULARS.find((regular) => regular.name === 'Mira Teskanen')!;

export const CHARACTER_SUBJECT: InfoSubject = {
  name: MIRA.name,
  characterId: PILOTS.find((pilot) => pilot.name === MIRA.name)!.id,
  line: 'Signal Cartel · No alliance',
  tabs: ['character', 'corporation', 'employment', 'interactions'],
  fleets: {
    figures: [
      { label: 'Ops together, 30 days', value: String(MIRA.ops30) },
      { label: 'Ops together, 90 days', value: String(MIRA.ops90) },
      { label: 'Their time, 30 days', value: `${MIRA.minutes30} min` },
      { label: 'Last seen in fleet', value: MIRA.lastSeen },
    ],
    theirsHeader: 'Their time',
    ops: [
      {
        id: 'op-1',
        title: 'Home defence: Ferox roam',
        when: 'Today',
        theirs: '66 min, Claymore',
        yours: '74 min',
      },
      {
        id: 'past-2',
        title: 'Structure bash: Fountain',
        when: 'Tue 8 Dec',
        theirs: '54 min, Claymore',
        yours: '60 min',
      },
      {
        id: 'past-3',
        title: 'Gate camp, Y-2ANO',
        when: 'Sat 5 Dec',
        theirs: '48 min, Claymore',
        yours: '48 min',
      },
      {
        id: 'past-4',
        title: 'Moon mining guard',
        when: 'Sun 29 Nov',
        theirs: '42 min, Claymore',
        yours: '90 min',
      },
    ],
  },
};

export const CORPORATION_SUBJECT: InfoSubject = {
  name: 'Brave Mining Co',
  corporationId: 98000001,
  line: '[BRVMC] · Northern Accord',
  tabs: ['corporation', 'alliance'],
  fleets: {
    figures: [
      { label: 'Ops open to this corp, 30 days', value: '12' },
      { label: 'You attended', value: '11' },
      { label: 'Planned', value: '1' },
    ],
    theirsHeader: 'Pilots seen',
    ops: [
      {
        id: 'op-1',
        title: 'Home defence: Ferox roam',
        when: 'Today',
        theirs: '31',
        yours: '74 min',
      },
      {
        id: 'past-2',
        title: 'Structure bash: Fountain',
        when: 'Tue 8 Dec',
        theirs: '44',
        yours: '60 min',
      },
      {
        id: 'past-4',
        title: 'Moon mining guard',
        when: 'Sun 29 Nov',
        theirs: '12',
        yours: '90 min',
      },
    ],
  },
};

export const ALLIANCE_SUBJECT: InfoSubject = {
  name: 'Northern Accord',
  allianceId: 99000001,
  line: '[NACRD] · Alliance',
  tabs: ['alliance'],
  fleets: {
    figures: [
      { label: 'Ops open to this alliance, 30 days', value: '6' },
      { label: 'You attended', value: '4' },
      { label: 'Planned', value: '1' },
    ],
    theirsHeader: 'Pilots seen',
    ops: [
      {
        id: 'op-3',
        title: 'Alliance stratop: structure timer',
        when: 'Mon 14 Dec',
        theirs: '87 signed up',
        yours: 'Not yet',
      },
      {
        id: 'past-2',
        title: 'Structure bash: Fountain',
        when: 'Tue 8 Dec',
        theirs: '143',
        yours: '60 min',
      },
    ],
  },
};

export const HIDDEN_SUBJECT: InfoSubject = { ...CHARACTER_SUBJECT, fleets: null };
