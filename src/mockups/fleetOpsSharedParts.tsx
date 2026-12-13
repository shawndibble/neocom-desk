import type { ReactNode } from 'react';
import { ItemInfoLink, CharacterLink } from '@/features/entities/EntityLink';

import { CharacterAvatar } from '@/components/ui';
import { Pill } from '@/components/ui/Pill';
import { NewComponent } from './NewComponent';
import { PILOTS, WAITING_PILOTS, type MockOp } from './fleetOpsFixtures';
import { NOT_SEEN_PILOTS } from './fleetOpsDetailFixtures';

export type Tracking = 'running' | 'server' | 'paused-tab' | 'paused-boss' | 'off' | 'other';

const STATE_PILL: Record<
  MockOp['state'],
  { tone: 'accent' | 'success' | 'neutral' | 'danger'; label: string }
> = {
  planned: { tone: 'accent', label: 'Planned' },
  live: { tone: 'success', label: 'Live' },
  done: { tone: 'neutral', label: 'Done' },
  cancelled: { tone: 'danger', label: 'Cancelled' },
};

export function StatePill({ state }: { state: MockOp['state'] }) {
  return <Pill tone={STATE_PILL[state].tone}>{STATE_PILL[state].label}</Pill>;
}

const TRACKING: Record<
  Tracking,
  { tone: 'success' | 'warning' | 'neutral'; label: string; detail: string }
> = {
  running: {
    tone: 'success',
    label: 'Tracking',
    detail: 'Keep this tab open. Reads can slow or stop while it is hidden.',
  },
  server: {
    tone: 'success',
    label: 'Tracking on server',
    detail: 'You can close this tab. Stops when the op ends.',
  },
  'paused-tab': {
    tone: 'warning',
    label: 'Tracking paused',
    detail: 'No reads since 19:42 EVE. Attendance has a gap from then.',
  },
  'paused-boss': {
    tone: 'warning',
    label: 'Tracking paused',
    detail: 'Fleet boss changed to Kade Orrin. Kade has to start tracking to carry on.',
  },
  off: { tone: 'neutral', label: 'Not tracking', detail: 'Attendance is recorded once you start.' },
  other: { tone: 'success', label: 'Tracking', detail: '' },
};

export function TrackingStatusChip({
  status,
  action,
  boss,
}: {
  status: Tracking;
  action?: ReactNode;
  boss?: string;
}) {
  const { tone, label, detail } = TRACKING[status];
  return (
    <NewComponent name="TrackingStatusChip">
      <div className="flex flex-wrap items-center gap-2 text-xs text-text-dim">
        <p className="flex flex-wrap items-center gap-2" role="status">
          <Pill tone={tone}>{label}</Pill>
          <span>{boss ? `${boss} is tracking this fleet.` : detail}</span>
        </p>
        {action}
      </div>
    </NewComponent>
  );
}

const pilotId = (name: string) =>
  [...PILOTS, ...WAITING_PILOTS, ...NOT_SEEN_PILOTS].find((p) => p.name === name)?.id ?? 2112000009;

export function PilotName({
  name,
  portrait = true,
  mark,
  detail,
}: {
  name: string;
  portrait?: boolean;
  mark?: ReactNode;
  detail?: ReactNode;
}) {
  return (
    <span className="inline-flex items-center gap-2">
      {portrait && <CharacterAvatar characterId={pilotId(name)} size={detail ? 'md' : 'sm'} />}
      <span className="min-w-0">
        <span className="flex items-center gap-1.5">
          <CharacterLink id={pilotId(name)}>{name}</CharacterLink>
          {mark}
        </span>
        {detail && (
          <span className="flex flex-wrap items-center gap-x-1.5 text-xs font-normal text-text-dim">
            {detail}
          </span>
        )}
      </span>
    </span>
  );
}

export function StatCallouts({
  items,
}: {
  items: readonly { label: string; value: string; note?: string }[];
}) {
  return (
    <NewComponent name="StatCallouts">
      <dl className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {items.map((item) => (
          <div key={item.label} className="rounded-xs border border-line bg-panel-2 px-3 py-2">
            <dt className="text-xs text-text-dim">{item.label}</dt>
            <dd className="text-2xl font-semibold tabular-nums">{item.value}</dd>
            {item.note && <dd className="text-xs text-text-dim">{item.note}</dd>}
          </div>
        ))}
      </dl>
    </NewComponent>
  );
}

export function ShipName({ typeId, name }: { typeId: number; name: string }) {
  return (
    <ItemInfoLink typeId={typeId} itemName={name}>
      {name}
    </ItemInfoLink>
  );
}
