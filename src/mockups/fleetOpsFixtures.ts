import { SAMPLE_CHARACTERS, samplePortraitDataUri } from '@/storybook/sampleData';

export type OpState = 'planned' | 'live' | 'done' | 'cancelled';
export type OpAudience = 'me' | 'community' | 'corp' | 'alliance' | 'link';
export type FleetRole =
  'DPS' | 'Logistics' | 'Boosts' | 'Tackle' | 'Scout' | 'Miner' | 'Hauler' | 'Defence';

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
    audienceName: 'Private',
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
  readonly waited: number;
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
  { pilot: WAITING_PILOTS[0]!, waited: 6 },
  { pilot: WAITING_PILOTS[1]!, waited: 4 },
  { pilot: WAITING_PILOTS[2]!, waited: 1 },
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
  readonly showRate: number | null;
  readonly lastSeenDays: number;
}

export const REGULARS: readonly MockRegular[] = [
  { name: 'Aria Voss', ops30: 11, ops90: 29, minutes30: 812, showRate: 96, lastSeenDays: 0 },
  { name: 'Kade Orrin', ops30: 9, ops90: 27, minutes30: 640, showRate: 88, lastSeenDays: 0 },
  { name: 'Mira Teskanen', ops30: 4, ops90: 6, minutes30: 210, showRate: null, lastSeenDays: 3 },
  { name: 'Jorund Hale', ops30: 0, ops90: 14, minutes30: 0, showRate: 71, lastSeenDays: 41 },
  { name: 'Tovan Reyk', ops30: 0, ops90: 5, minutes30: 0, showRate: 40, lastSeenDays: 68 },
];

export const FLEET_CAP = 256;
export const FILTERS_FROM_ROWS = 20;

export type OpType = 'combat' | 'mining' | 'hauling' | 'other';

export const OP_TYPES: readonly { id: OpType; label: string; roles: readonly FleetRole[] }[] = [
  { id: 'combat', label: 'Combat', roles: ['DPS', 'Logistics', 'Boosts', 'Tackle', 'Scout'] },
  { id: 'mining', label: 'Mining', roles: ['Miner', 'Boosts', 'Hauler', 'Defence'] },
  { id: 'hauling', label: 'Hauling', roles: ['Hauler', 'Defence', 'Scout'] },
  { id: 'other', label: 'Other', roles: ['DPS', 'Logistics', 'Scout', 'Hauler'] },
];

export interface MockDoctrineFit {
  readonly id: string;
  readonly hull: string;
  readonly typeId: number;
  readonly name: string;
  readonly role: FleetRole;
  readonly want: number;
  readonly modules: readonly string[];
  readonly missingSkills: readonly string[];
}

export const DOCTRINE_FITS: readonly MockDoctrineFit[] = [
  {
    id: 'ferox',
    hull: 'Ferox',
    typeId: 16227,
    name: 'Home defence rails',
    role: 'DPS',
    want: 25,
    modules: [
      '250mm Railgun II x6',
      'Magnetic Field Stabilizer II x2',
      'Large Shield Extender II x2',
      'Tracking Enhancer II',
    ],
    missingSkills: [],
  },
  {
    id: 'basilisk',
    hull: 'Basilisk',
    typeId: 11985,
    name: 'Cap chain logi',
    role: 'Logistics',
    want: 6,
    modules: ['Large Remote Shield Booster II x4', 'Large Remote Capacitor Transmitter II x2'],
    missingSkills: ['Logistics Cruisers III', 'Capacitor Emission Systems IV'],
  },
  {
    id: 'claymore',
    hull: 'Claymore',
    typeId: 22468,
    name: 'Skirmish links',
    role: 'Boosts',
    want: 2,
    modules: ['Skirmish Command Burst II x2', 'Large Shield Extender II x2'],
    missingSkills: ['Command Ships I'],
  },
  {
    id: 'sabre',
    hull: 'Sabre',
    typeId: 22456,
    name: 'Bubbles',
    role: 'Tackle',
    want: 3,
    modules: ['Interdiction Sphere Launcher I', '200mm AutoCannon II x6'],
    missingSkills: [],
  },
];

export const MANY_FITS: readonly MockDoctrineFit[] = Array.from({ length: 50 }, (_, index) => {
  const base = DOCTRINE_FITS[index % DOCTRINE_FITS.length]!;
  const round = Math.floor(index / DOCTRINE_FITS.length);
  return round === 0
    ? base
    : { ...base, id: `${base.id}-${round}`, name: `${base.name} mk ${round + 1}` };
});

export type DoctrineMatch =
  | { readonly state: 'full' }
  | { readonly state: 'partial'; readonly missing: string[]; readonly extra: string[] }
  | { readonly state: 'none' };

export type SkillResult =
  | { readonly state: 'ok' }
  | { readonly state: 'missing'; readonly skills: string[]; readonly canFly: string[] }
  | { readonly state: 'not-shared' };

export interface MockFitCheck {
  readonly doctrine: DoctrineMatch;
  readonly skills: SkillResult;
}

const FULL_OK: MockFitCheck = { doctrine: { state: 'full' }, skills: { state: 'ok' } };

export const FIT_CHECKS: Readonly<Record<string, MockFitCheck>> = {
  'Jorund Hale': {
    doctrine: {
      state: 'partial',
      missing: ['200mm AutoCannon II x2'],
      extra: ['Nanofiber Internal Structure II'],
    },
    skills: { state: 'ok' },
  },
  'Seven Kestrel': { doctrine: { state: 'none' }, skills: { state: 'not-shared' } },
  'Tovan Reyk': {
    doctrine: { state: 'partial', missing: ['200mm AutoCannon II'], extra: [] },
    skills: { state: 'ok' },
  },
  'Ilsa Varn': {
    doctrine: { state: 'full' },
    skills: { state: 'missing', skills: ['Command Ships I'], canFly: ['Ferox', 'Sabre'] },
  },
  'Dax Morrow': { doctrine: { state: 'none' }, skills: { state: 'not-shared' } },
};

export const fitCheckFor = (name: string): MockFitCheck => FIT_CHECKS[name] ?? FULL_OK;

export const STANDINGS: Readonly<Record<string, { value: number; from: string }>> = {
  'Mira Teskanen': { value: 5, from: 'Your contact' },
  'Seven Kestrel': { value: -10, from: 'Corp standing' },
  'Dax Morrow': { value: -5, from: 'Alliance standing' },
};

export const portraitFor = (name: string) => samplePortraitDataUri(name);
export const ACTIVE_PILOT = SAMPLE_CHARACTERS[0];
