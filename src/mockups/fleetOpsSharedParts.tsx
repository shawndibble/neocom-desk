import { ItemInfoLink, CharacterLink } from '@/features/entities/EntityLink';

import { CharacterAvatar } from '@/components/ui';
import { Pill } from '@/components/ui/Pill';
import { NewComponent } from './NewComponent';
import { PILOTS, WAITING_PILOTS, type MockOp } from './fleetOpsFixtures';
import { NOT_SEEN_PILOTS } from './fleetOpsDetailFixtures';

export type Tracking = 'running' | 'paused-tab' | 'paused-boss' | 'off';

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
    detail: 'Keep this tab open. Last read a few seconds ago.',
  },
  'paused-tab': {
    tone: 'warning',
    label: 'Tracking paused',
    detail: 'The tracking tab was closed at 19:42 EVE. Attendance has a gap from then.',
  },
  'paused-boss': {
    tone: 'warning',
    label: 'Tracking paused',
    detail: 'Fleet boss changed to Kade Orrin. Kade has to start tracking to carry on.',
  },
  off: { tone: 'neutral', label: 'Not tracking', detail: 'Attendance is recorded once you start.' },
};

export function TrackingStatusChip({ status }: { status: Tracking }) {
  const { tone, label, detail } = TRACKING[status];
  return (
    <NewComponent name="TrackingStatusChip">
      <p className="flex flex-wrap items-center gap-2 text-xs text-text-dim" role="status">
        <Pill tone={tone}>{label}</Pill>
        <span>{detail}</span>
      </p>
    </NewComponent>
  );
}

const pilotId = (name: string) =>
  [...PILOTS, ...WAITING_PILOTS, ...NOT_SEEN_PILOTS].find((p) => p.name === name)?.id ?? 2112000009;

export function PilotName({ name, portrait = true }: { name: string; portrait?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2">
      {portrait && <CharacterAvatar characterId={pilotId(name)} size="sm" />}
      <CharacterLink id={pilotId(name)}>{name}</CharacterLink>
    </span>
  );
}

export function ShipName({ typeId, name }: { typeId: number; name: string }) {
  return (
    <ItemInfoLink typeId={typeId} itemName={name}>
      {name}
    </ItemInfoLink>
  );
}
