import { SAMPLE_CHARACTERS, samplePortraitDataUri } from '@/storybook/sampleData';

export type OpState = 'planned' | 'live' | 'done' | 'cancelled';
export type OpAudience = 'me' | 'community' | 'corp' | 'alliance' | 'link';
export type FleetRole = 'DPS' | 'Logistics' | 'Boosts' | 'Tackle' | 'Scout';

export const VIEWER = 'Aria Voss';

export interface MockOp {
  readonly id: string;
  readonly title: string;
  readonly state: OpState;
  readonly audience: OpAudience;
  readonly audienceName: string;
  readonly startsAt: string;
  readonly creator: string;
  readonly boss: string;
  readonly doctrine: string | null;
  readonly formUp: string;
  readonly signedUp: number;
  readonly waiting: number;
  readonly attended: number;
  readonly linkedEvent: boolean;
  readonly description: string;
}

export const OPS: readonly MockOp[] = [
  {
    id: 'op-1',
    title: 'Home defence: Ferox roam',
    state: 'live',
    audience: 'corp',
    audienceName: 'Brave Mining Co',
    startsAt: 'Today 19:00 EVE',
    creator: 'Aria Voss',
    boss: 'Aria Voss',
    doctrine: 'Ferox Railguns',
    formUp: '1DQ1-A',
    signedUp: 24,
    waiting: 3,
    attended: 31,
    linkedEvent: true,
    description: 'Form up on the Keepstar. Bring Nanite paste.',
  },
  {
    id: 'op-2',
    title: 'Sunday moon mining',
    state: 'planned',
    audience: 'community',
    audienceName: 'Night Shift Miners',
    startsAt: 'Sun 13 Dec 17:00 EVE',
    creator: 'Aria Voss',
    boss: 'Aria Voss',
    doctrine: null,
    formUp: 'Perimeter',
    signedUp: 9,
    waiting: 0,
    attended: 0,
    linkedEvent: false,
    description: 'Orca boosts provided.',
  },
  {
    id: 'op-3',
    title: 'Alliance stratop: structure timer',
    state: 'planned',
    audience: 'alliance',
    audienceName: 'Northern Accord',
    startsAt: 'Mon 14 Dec 20:30 EVE',
    creator: 'Kade Orrin',
    boss: 'Kade Orrin',
    doctrine: 'Muninn Fleet',
    formUp: 'O-EIMK',
    signedUp: 87,
    waiting: 0,
    attended: 0,
    linkedEvent: true,
    description: 'Maximum numbers. SRP on doctrine only.',
  },
  {
    id: 'op-4',
    title: 'Open incursion night',
    state: 'planned',
    audience: 'link',
    audienceName: 'Anyone with the link',
    startsAt: 'Fri 18 Dec 18:00 EVE',
    creator: 'Aria Voss',
    boss: 'Aria Voss',
    doctrine: 'Vargur Vanguard',
    formUp: 'Sobaseki',
    signedUp: 5,
    waiting: 0,
    attended: 0,
    linkedEvent: false,
    description: 'New pilots welcome. Fit check on the waitlist.',
  },
  {
    id: 'op-5',
    title: 'Gate camp, Tama',
    state: 'done',
    audience: 'me',
    audienceName: 'Just me',
    startsAt: 'Sat 5 Dec 21:00 EVE',
    creator: 'Aria Voss',
    boss: 'Aria Voss',
    doctrine: null,
    formUp: 'Nourvukaiken',
    signedUp: 0,
    waiting: 0,
    attended: 7,
    linkedEvent: false,
    description: '',
  },
];

export interface MockPilot {
  readonly id: number;
  readonly name: string;
  readonly corp: string;
  readonly ship: string;
  readonly shipTypeId: number;
  readonly role: FleetRole;
  readonly system: string;
  readonly minutes: number;
  readonly inApp: boolean;
  readonly doctrine: 'ok' | 'off' | 'unknown';
  readonly flags: readonly string[];
}

export const PILOTS: readonly MockPilot[] = [
  {
    id: 2112000001,
    name: 'Aria Voss',
    corp: 'Brave Mining Co',
    ship: 'Ferox',
    shipTypeId: 16227,
    role: 'DPS',
    system: '1DQ1-A',
    minutes: 74,
    inApp: true,
    doctrine: 'ok',
    flags: [],
  },
  {
    id: 2112000002,
    name: 'Kade Orrin',
    corp: 'Brave Mining Co',
    ship: 'Basilisk',
    shipTypeId: 11985,
    role: 'Logistics',
    system: '1DQ1-A',
    minutes: 71,
    inApp: true,
    doctrine: 'ok',
    flags: [],
  },
  {
    id: 2112000003,
    name: 'Mira Teskanen',
    corp: 'Signal Cartel',
    ship: 'Claymore',
    shipTypeId: 22468,
    role: 'Boosts',
    system: '1DQ1-A',
    minutes: 66,
    inApp: false,
    doctrine: 'ok',
    flags: [],
  },
  {
    id: 2112000004,
    name: 'Jorund Hale',
    corp: 'Brave Mining Co',
    ship: 'Sabre',
    shipTypeId: 22456,
    role: 'Tackle',
    system: 'T5ZI-S',
    minutes: 52,
    inApp: false,
    doctrine: 'off',
    flags: [],
  },
  {
    id: 2112000005,
    name: 'Seven Kestrel',
    corp: 'Unknown Holdings',
    ship: 'Buzzard',
    shipTypeId: 11192,
    role: 'Scout',
    system: 'T5ZI-S',
    minutes: 18,
    inApp: false,
    doctrine: 'unknown',
    flags: ['Corp joined 3 days ago', 'Killed our members'],
  },
];

export interface MockWaiter {
  readonly pilot: MockPilot;
  readonly waited: string;
  readonly fit: 'ok' | 'skills-missing' | 'not-shared';
}

export const WAITING_PILOTS: readonly MockPilot[] = [
  { ...PILOTS[3]!, id: 2112000006, name: 'Tovan Reyk' },
  { ...PILOTS[2]!, id: 2112000007, name: 'Ilsa Varn' },
  {
    ...PILOTS[4]!,
    id: 2112000008,
    name: 'Dax Morrow',
    flags: ['Corp joined 3 days ago', 'Killed our pilots'],
  },
];

export const WAITLIST: readonly MockWaiter[] = [
  { pilot: WAITING_PILOTS[0]!, waited: '6m', fit: 'ok' },
  { pilot: WAITING_PILOTS[1]!, waited: '4m', fit: 'skills-missing' },
  { pilot: WAITING_PILOTS[2]!, waited: '1m', fit: 'not-shared' },
];

export const DOCTRINE_HULLS: readonly {
  readonly hull: string;
  readonly role: FleetRole;
  readonly have: number;
  readonly want: number;
}[] = [
  { hull: 'Ferox', role: 'DPS', have: 21, want: 25 },
  { hull: 'Basilisk', role: 'Logistics', have: 4, want: 6 },
  { hull: 'Claymore', role: 'Boosts', have: 1, want: 2 },
  { hull: 'Sabre', role: 'Tackle', have: 3, want: 3 },
];

export interface MockRegular {
  readonly name: string;
  readonly ops30: number;
  readonly ops90: number;
  readonly minutes30: number;
  readonly lastSeen: string;
}

export const REGULARS: readonly MockRegular[] = [
  { name: 'Aria Voss', ops30: 11, ops90: 29, minutes30: 812, lastSeen: 'today' },
  { name: 'Kade Orrin', ops30: 9, ops90: 27, minutes30: 640, lastSeen: 'today' },
  { name: 'Mira Teskanen', ops30: 4, ops90: 6, minutes30: 210, lastSeen: '3 days ago' },
  { name: 'Jorund Hale', ops30: 0, ops90: 14, minutes30: 0, lastSeen: '41 days ago' },
];

export const portraitFor = (name: string) => samplePortraitDataUri(name);
export const ACTIVE_PILOT = SAMPLE_CHARACTERS[0];
