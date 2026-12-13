import { usePhoneSort } from './fleetSort';
import { usePhoneColumns } from './fleetPhoneColumns';
import { useState } from 'react';
import {
  Button,
  CharacterAvatar,
  DataTable,
  type DataTableColumn,
  EmptyState,
  Field,
  Fields,
  Modal,
  Panel,
  TabPanel,
  Tabs,
  TextInput,
  useTabsId,
} from '@/components/ui';
import { DialogFooter } from '@/components/ui/DialogFooter';
import { Pill } from '@/components/ui/Pill';
import { holdBackIsk, MAX_SHARE_WEIGHT, splitIsk } from '@/engine/communities/fleetPayouts';
import { formatIsk } from '@/lib/isk';
import { OPS, PILOTS, type MockOp } from './fleetOpsFixtures';
import { FleetOpLink } from './fleetAppSrpParts';
import { StatePill } from './fleetOpsSharedParts';
import { NewComponent } from './NewComponent';

const COMMUNITY_OPS: readonly MockOp[] = [
  OPS[1]!,
  {
    ...OPS[4]!,
    id: 'op-6',
    title: 'Ice belt guard',
    audience: 'community',
    audienceName: 'Night Shift Miners',
    startsAt: 'Sun 6 Dec 17:00 EVE',
    signedUp: 11,
    attended: 12,
  },
];

const opColumns: DataTableColumn<(typeof COMMUNITY_OPS)[number]>[] = [
  {
    id: 'op',
    header: 'Op',
    sortValue: (op) => op.title,
    render: (op) => <FleetOpLink op={op} />,
  },
  {
    id: 'start',
    header: 'Starts',
    sortValue: (op) => op.id,
    render: (op) => op.startsAt,
  },
  {
    id: 'fc',
    header: 'Creator',
    phoneHidden: true,
    sortValue: (op) => op.creator,
    render: (op) => op.creator,
  },
  {
    id: 'state',
    header: 'State',
    sortValue: (op) => op.state,
    cardCorner: true,
    render: (op) => <StatePill state={op.state} />,
  },
  {
    id: 'pilots',
    header: 'Pilots',
    align: 'right',
    sortValue: (op) => (op.state === 'done' ? op.attended : op.signedUp),
    render: (op) => (op.state === 'done' ? `${op.attended} attended` : `${op.signedUp} signed up`),
  },
];

export function CommunityOpsTab({ empty = false }: { empty?: boolean }) {
  const tabsId = useTabsId();
  const rows = empty ? [] : COMMUNITY_OPS;
  const columns = usePhoneColumns(opColumns);
  const { table, picker } = usePhoneSort(columns, rows);
  return (
    <div className="mx-auto max-w-page space-y-3 p-4">
      <h1 className="text-lg font-semibold">Night Shift Miners</h1>
      <Tabs
        tabsId={tabsId}
        label="Community sections"
        value="ops"
        onChange={() => undefined}
        tabs={[
          { id: 'blueprints', label: 'Blueprints' },
          { id: 'fittings', label: 'Fittings' },
          { id: 'plans', label: 'Skill Plans' },
          { id: 'requests', label: 'Requests', count: 3 },
          { id: 'payouts', label: 'Payouts' },
          { id: 'ops', label: 'Fleet ops', count: rows.length || undefined },
          { id: 'members', label: 'Members', count: 14 },
        ]}
      />
      <TabPanel tabsId={tabsId} tabId="ops">
        <NewComponent name="CommunityFleetOpsTab">
          <Panel
            title="Fleet ops"
            actions={
              <>
                {rows.length > 1 && picker}
                <Button size="sm" variant="primary">
                  New op
                </Button>
              </>
            }
            padded={rows.length === 0}
          >
            {rows.length === 0 ? (
              <EmptyState
                title="No fleet ops yet"
                hint="Ops shared with this Community show here."
              />
            ) : (
              <DataTable
                {...table}
                label="Fleet ops"
                rows={rows}
                rowKey={(op) => op.id}
                onRowClick={() => undefined}
                stackLayout="dense"
                columns={columns}
              />
            )}
          </Panel>
        </NewComponent>
      </TabPanel>
    </div>
  );
}

const PILE = 1_240_000_000;
const HOLD_BACK = 10;

export function SplitPayoutDialog() {
  const [pile, setPile] = useState(PILE);
  const shares = splitIsk(
    pile,
    HOLD_BACK,
    'weighted',
    PILOTS.map((pilot) => Math.min(MAX_SHARE_WEIGHT, pilot.minutes))
  );
  return (
    <Modal
      open
      onClose={() => undefined}
      title="Split payout"
      placement="wide"
      footer={
        <DialogFooter>
          <Button variant="ghost">Cancel</Button>
          <Button variant="primary">Create payout</Button>
        </DialogFooter>
      }
    >
      <NewComponent name="SplitPayoutFromOp">
        <div className="space-y-4 text-sm">
          <Fields variant="stacked">
            <Field label="Loot value (ISK)" htmlFor="split-pile">
              <TextInput
                id="split-pile"
                inputMode="numeric"
                value={String(pile)}
                onChange={(event) => setPile(Number(event.target.value.replace(/\D/g, '')))}
              />
            </Field>
          </Fields>
          <p className="text-xs text-text-dim">
            {OPS[0]!.title} · 31 pilots, sample split of 5 shown · {HOLD_BACK}% held back (
            {formatIsk(holdBackIsk(pile, HOLD_BACK))} ISK)
          </p>
          <ul aria-label="Shares" className="divide-y divide-line rounded-xs border border-line">
            {PILOTS.map((pilot, i) => (
              <li key={pilot.id} className="flex items-center gap-3 px-3 py-1.5">
                <CharacterAvatar characterId={pilot.id} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{pilot.name}</span>
                  <span className="block text-xs text-text-dim">{pilot.minutes} min</span>
                </span>
                <span className="shrink-0 tabular-nums">{formatIsk(shares[i]!)} ISK</span>
              </li>
            ))}
          </ul>
          <Button size="sm">Change split or pilots</Button>
        </div>
      </NewComponent>
    </Modal>
  );
}

export function PayoutDetailFromOp() {
  return (
    <Modal open onClose={() => undefined} title="Ferox roam loot" placement="wide">
      <div className="space-y-3 text-sm">
        <NewComponent name="PayoutFromOpLine">
          <p className="text-xs text-text-dim">
            From fleet op <FleetOpLink op={OPS[0]!} inline /> · {OPS[0]!.startsAt} · split by
            minutes
          </p>
        </NewComponent>
        <ul aria-label="Shares" className="divide-y divide-line rounded-xs border border-line">
          {PILOTS.slice(0, 4).map((pilot, i) => (
            <li key={pilot.id} className="flex items-center gap-3 px-3 py-1.5">
              <CharacterAvatar characterId={pilot.id} />
              <span className="min-w-0 flex-1">
                <span className="block">{pilot.name}</span>
                <span className="block text-xs text-text-dim">{pilot.minutes} min</span>
              </span>
              <span className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:items-center sm:gap-3">
                <Pill tone={i < 2 ? 'success' : 'warning'}>{i < 2 ? 'Paid' : 'Not paid'}</Pill>
                <span className="tabular-nums">{formatIsk(pilot.minutes * 4_200_000)} ISK</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </Modal>
  );
}
