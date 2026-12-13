import { PILOTS, type FleetRole } from './fleetOpsFixtures';

export interface MockSignUp {
  readonly name: string;
  readonly role: FleetRole;
  readonly ship: string;
  readonly shipTypeId: number;
  readonly answer: 'coming' | 'maybe';
  readonly when: string;
  readonly order: number;
  readonly inFleet: boolean;
}

export const WALK_INS: ReadonlySet<string> = new Set([PILOTS[4]!.name]);

export const SIGN_UPS: readonly MockSignUp[] = PILOTS.filter(
  (pilot) => !WALK_INS.has(pilot.name)
).map((pilot, index) => ({
  name: pilot.name,
  role: pilot.role,
  ship: pilot.ship,
  shipTypeId: pilot.shipTypeId,
  answer: index === 3 ? 'maybe' : 'coming',
  when: ['2 days ago', '2 days ago', 'Yesterday', '5h ago', '20m ago'][index]!,
  order: index,
  inFleet: index < 3,
}));

export interface MockInterval {
  readonly from: number;
  readonly to: number;
}

export const INTERVALS: Readonly<Record<string, readonly MockInterval[]>> = {
  'Aria Voss': [{ from: 0, to: 100 }],
  'Kade Orrin': [{ from: 4, to: 100 }],
  'Mira Teskanen': [
    { from: 0, to: 38 },
    { from: 50, to: 100 },
  ],
  'Jorund Hale': [{ from: 30, to: 100 }],
  'Seven Kestrel': [{ from: 76, to: 100 }],
};

export const PAYOUTS = [
  { id: 'pay-1', name: 'Home defence loot split', isk: '412.6M ISK', status: '24 of 31 paid' },
];

export const SRP_CLAIMS = [
  {
    id: 121000001,
    pilot: 'Jorund Hale',
    ship: 'Sabre',
    shipTypeId: 22456,
    isk: '98.4M ISK',
    status: 'Waiting',
    onOp: true,
  },
  {
    id: 121000002,
    pilot: 'Kade Orrin',
    ship: 'Basilisk',
    shipTypeId: 11985,
    isk: '276.0M ISK',
    status: 'Paid',
    onOp: true,
  },
];

export const NOT_SEEN_PILOTS = [
  { id: 2112000010, name: 'Nils Arden' },
  { id: 2112000011, name: 'Rhea Kolt' },
  { id: 2112000012, name: 'Sol Imari' },
];
