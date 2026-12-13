import { useId, useState } from 'react';
import {
  Button,
  CharacterAvatar,
  Checkbox,
  DataTable,
  EmptyState,
  Field,
  Fields,
  Modal,
  NativeSelect,
  Panel,
  SegmentedControl,
  TabPanel,
  Tabs,
  TextInput,
  useTabsId,
} from '@/components/ui';
import { touchCheckboxLabelClassName } from '@/components/ui/controlStyles';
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

export function CommunityOpsTab({ empty = false }: { empty?: boolean }) {
  const tabsId = useTabsId();
  const rows = empty ? [] : COMMUNITY_OPS;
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
              <Button size="sm" variant="primary">
                New op
              </Button>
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
                label="Fleet ops"
                rows={rows}
                rowKey={(op) => op.id}
                onRowClick={() => undefined}
                stackLayout="dense"
                columns={[
                  {
                    id: 'op',
                    header: 'Op',
                    render: (op) => <FleetOpLink op={op} />,
                  },
                  { id: 'start', header: 'Starts', render: (op) => op.startsAt },
                  { id: 'fc', header: 'Creator', render: (op) => op.creator },
                  {
                    id: 'state',
                    header: 'State',
                    render: (op) => <StatePill state={op.state} />,
                  },
                  {
                    id: 'pilots',
                    header: 'Pilots',
                    align: 'right',
                    render: (op) =>
                      op.state === 'done' ? `${op.attended} attended` : `${op.signedUp} signed up`,
                  },
                ]}
              />
            )}
          </Panel>
        </NewComponent>
      </TabPanel>
    </div>
  );
}

export type PilotSource = 'paste' | 'op' | 'fleet';
type Rule = 'equal' | 'weighted' | 'minutes';

const PILE = 1_240_000_000;
const HOLD_BACK = 10;

export function FleetPayoutFromOpDialog({ initialSource = 'op' }: { initialSource?: PilotSource }) {
  const opId = useId();
  const [source, setSource] = useState<PilotSource>(initialSource);
  const [rule, setRule] = useState<Rule>(initialSource === 'op' ? 'minutes' : 'equal');
  const [unticked, setUnticked] = useState<ReadonlySet<number>>(new Set());
  const imported = source !== 'paste';
  const hasMinutes = source === 'op';
  const activeRule: Rule = !hasMinutes && rule === 'minutes' ? 'equal' : rule;
  const pilots = imported ? PILOTS : [];
  const ticked = pilots.filter((pilot) => !unticked.has(pilot.id));
  const shares = splitIsk(
    PILE,
    HOLD_BACK,
    activeRule === 'equal' ? 'equal' : 'weighted',
    ticked.map((pilot) =>
      activeRule === 'minutes' ? Math.min(MAX_SHARE_WEIGHT, pilot.minutes) : 1
    )
  );
  const iskFor = new Map(ticked.map((pilot, i) => [pilot.id, shares[i]!]));
  return (
    <Modal
      open
      onClose={() => undefined}
      title="New Fleet Payout"
      placement="wide"
      footer={
        <DialogFooter>
          <Button variant="ghost">Cancel</Button>
          <Button variant="primary">Create payout</Button>
        </DialogFooter>
      }
    >
      <div className="space-y-4 text-sm">
        <Fields variant="stacked">
          <Field label="Name">
            <TextInput defaultValue="Ferox roam loot" />
          </Field>
        </Fields>
        <NewComponent name="PayoutPilotSource">
          <div className="space-y-2">
            <SegmentedControl
              size="sm"
              label="Pilots from"
              value={source}
              onChange={(next) => setSource(next as PilotSource)}
              options={[
                { value: 'paste', label: 'Paste names' },
                { value: 'op', label: 'Fleet op' },
                { value: 'fleet', label: 'Current fleet' },
              ]}
            />
            {source === 'op' && (
              <Fields variant="stacked">
                <Field label="Fleet op" htmlFor={opId}>
                  <NativeSelect id={opId} size="sm" defaultValue={OPS[0]!.id}>
                    <option value={OPS[0]!.id}>{`${OPS[0]!.title} · ${OPS[0]!.startsAt}`}</option>
                    <option value={OPS[4]!.id}>{`${OPS[4]!.title} · ${OPS[4]!.startsAt}`}</option>
                  </NativeSelect>
                </Field>
              </Fields>
            )}
            {source === 'fleet' && (
              <div className="flex flex-wrap items-center gap-2 text-xs text-text-dim">
                <Button size="sm">Read the fleet again</Button>
                <span>5 pilots read just now. You need to be the fleet boss.</span>
              </div>
            )}
          </div>
        </NewComponent>
        <p className="text-sm font-medium tabular-nums">Loot value {formatIsk(PILE)} ISK</p>
        <NewComponent name="WeightByMinutes">
          <SegmentedControl
            size="sm"
            label="Split"
            value={activeRule}
            onChange={(next) => setRule(next as Rule)}
            options={[
              { value: 'equal', label: 'Equal' },
              { value: 'weighted', label: 'Weighted' },
              ...(hasMinutes ? [{ value: 'minutes' as const, label: 'By minutes' }] : []),
            ]}
          />
        </NewComponent>
        {imported ? (
          <ul aria-label="Pilots" className="divide-y divide-line rounded-xs border border-line">
            {pilots.map((pilot) => {
              const on = !unticked.has(pilot.id);
              return (
                <li key={pilot.id} className="flex items-center gap-3 px-3 py-1.5">
                  <label className={touchCheckboxLabelClassName}>
                    <Checkbox
                      aria-label={`Include ${pilot.name}`}
                      checked={on}
                      onChange={(e) =>
                        setUnticked((current) => {
                          const next = new Set(current);
                          if (e.target.checked) next.delete(pilot.id);
                          else next.add(pilot.id);
                          return next;
                        })
                      }
                    />
                  </label>
                  <CharacterAvatar characterId={pilot.id} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{pilot.name}</span>
                    {hasMinutes && (
                      <span className="block text-xs text-text-dim">
                        {pilot.minutes} min · {pilot.ship}
                      </span>
                    )}
                  </span>
                  {activeRule === 'weighted' && on && (
                    <TextInput
                      size="sm"
                      inputMode="numeric"
                      aria-label={`Weight of ${pilot.name}`}
                      defaultValue="1"
                      className="w-14 text-right"
                    />
                  )}
                  <span className="shrink-0 text-right tabular-nums">
                    {on ? `${formatIsk(iskFor.get(pilot.id) ?? 0)} ISK` : ''}
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-xs text-text-dim">Today&apos;s paste box stays here.</p>
        )}
        <p className="text-xs text-text-dim tabular-nums">
          Held back {formatIsk(holdBackIsk(PILE, HOLD_BACK))} ISK ({HOLD_BACK}%)
        </p>
      </div>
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
