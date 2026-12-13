import { useState } from 'react';
import {
  Button,
  type DataTableColumn,
  StandingIcon,
  TextArea,
  Field,
  Fields,
  CharacterAvatar,
  DataTable,
  MenuGroup,
  MenuItem,
  MenuSub,
  MenuSubContent,
  MenuSubTrigger,
  MenuSeparator,
  Modal,
  Panel,
  RowActionsMenu,
  IconButton,
  eyebrowClassName,
} from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { Well } from '@/components/ui/Well';
import { DialogFooter } from '@/components/ui/DialogFooter';
import { KIND_TEXT } from '@/components/ui/kindTone';
import { Pill } from '@/components/ui/Pill';
import { CharacterRowMenu } from '@/features/corp/corpRowMenus';
import { cx } from '@/lib/cx';
import { OPS, PILOTS } from './fleetOpsFixtures';
import { NewComponent } from './NewComponent';

const MY_PLANNED_OPS = OPS.filter((op) => op.state === 'planned' && op.creator === 'Aria Voss');

export function OpMenuItems() {
  return (
    <>
      {MY_PLANNED_OPS.map((op) => (
        <MenuItem key={op.id}>{`${op.title} · ${op.startsAt}`}</MenuItem>
      ))}
      <MenuSeparator />
      <MenuItem>New op</MenuItem>
    </>
  );
}

function FleetPilotItems() {
  return (
    <NewComponent name="FleetPilotMenuItems">
      <div className="min-w-72 pt-1">
        <MenuItem>Invite to fleet</MenuItem>
        <MenuItem>Standing and note…</MenuItem>
        <MenuSub>
          <MenuSubTrigger>Add to a fleet op</MenuSubTrigger>
          <MenuSubContent>
            <OpMenuItems />
          </MenuSubContent>
        </MenuSub>
      </div>
    </NewComponent>
  );
}

const OTHERS = PILOTS.slice(1);

export function CorpMembersMenu() {
  return (
    <div className="mx-auto max-w-page p-4">
      <Panel title="Members" padded={false}>
        <DataTable
          mobileSort
          label="Members"
          rows={OTHERS}
          rowKey={(pilot) => pilot.id}
          stackLayout="dense"
          density="compact"
          rowMoreActions
          rowContextMenu={(pilot, tr) => (
            <CharacterRowMenu
              characterId={pilot.id}
              name={pilot.name}
              extraItems={
                <>
                  <MenuGroup id="primary">
                    <FleetPilotItems />
                  </MenuGroup>
                  <MenuItem>Group with</MenuItem>
                  <MenuItem>Show in Players view</MenuItem>
                </>
              }
            >
              {tr}
            </CharacterRowMenu>
          )}
          columns={[
            { id: 'member', header: 'Member', render: (pilot) => pilot.name },
            { id: 'ship', header: 'Ship', render: (pilot) => pilot.ship },
            { id: 'system', header: 'Location', render: (pilot) => pilot.system },
          ]}
        />
      </Panel>
    </div>
  );
}

export function CommunityMembersMenu() {
  return (
    <div className="mx-auto max-w-2xl p-4">
      <Panel title="Members">
        <ul className="divide-y divide-line">
          {PILOTS.map((pilot, i) => {
            const self = i === 0;
            const row = (
              <li key={pilot.id} className="flex min-h-9 items-center gap-2.5 py-1.5 text-xs">
                <CharacterAvatar characterId={pilot.id} />
                <span className="min-w-0 flex-1 truncate">
                  {pilot.name}
                  {self && <span className="ml-1 text-text-dim">(you)</span>}
                </span>
                {self && <Pill className="shrink-0">Admin</Pill>}
                {!self && (
                  <IconButton
                    label={`Actions for ${pilot.name}`}
                    size="sm"
                    icon={<Icon.More size={Icon.ICON_SIZE.sm} />}
                  />
                )}
              </li>
            );
            return self ? (
              row
            ) : (
              <RowActionsMenu
                key={pilot.id}
                name={pilot.name}
                items={
                  <>
                    <MenuGroup id="primary">
                      <FleetPilotItems />
                    </MenuGroup>
                    <MenuGroup id="track">
                      <MenuItem>Make {pilot.name} admin</MenuItem>
                    </MenuGroup>
                    <MenuGroup id="other">
                      <MenuItem className="text-danger">Remove {pilot.name}</MenuItem>
                    </MenuGroup>
                  </>
                }
              >
                {row}
              </RowActionsMenu>
            );
          })}
        </ul>
      </Panel>
    </div>
  );
}

export function CalendarEventFleetOp() {
  return (
    <Modal open onClose={() => undefined} title="Sunday moon mining">
      <div className="space-y-3 text-xs">
        <p className="flex items-center gap-1.5 text-text-dim">
          <Icon.CalendarEvent
            className={cx('size-4 shrink-0', KIND_TEXT.calendarEvent)}
            aria-hidden="true"
          />
          Sun 13 Dec 17:00 EVE
        </p>
        <Well as="p" className="text-text-dim">
          Orca boosts provided. Bring a mining barge.
        </Well>
        <NewComponent name="CalendarEventFleetOp">
          <div className="space-y-2 border-t border-line pt-2">
            <p className={eyebrowClassName}>Fleet op</p>
            <div className="flex flex-wrap gap-2">
              <Button size="sm">Make a fleet op from this event</Button>
              <Button size="sm">Link to a fleet op</Button>
            </div>
          </div>
        </NewComponent>
      </div>
    </Modal>
  );
}

const STANDING_STEPS = [-10, -5, 0, 5, 10] as const;

export function StandingNoteDialog() {
  const [standing, setStanding] = useState<(typeof STANDING_STEPS)[number]>(-5);
  return (
    <Modal
      open
      onClose={() => undefined}
      title="Standing and note: Seven Kestrel"
      footer={
        <DialogFooter>
          <Button variant="ghost">Cancel</Button>
          <Button variant="primary">Save</Button>
        </DialogFooter>
      }
    >
      <NewComponent name="StandingNoteDialog">
        <div className="space-y-4 p-4 text-sm">
          <fieldset>
            <legend className="mb-1 text-xs text-text-dim">
              Your standing (changes your in-game contacts)
            </legend>
            <div className="flex flex-wrap gap-2">
              {STANDING_STEPS.map((step) => (
                <Button
                  key={step}
                  size="sm"
                  aria-pressed={standing === step}
                  variant={standing === step ? 'accent' : 'ghost'}
                  onClick={() => setStanding(step)}
                >
                  <StandingIcon value={step} label="" />
                  {step > 0 ? `+${step}` : step}
                </Button>
              ))}
            </div>
          </fieldset>
          <Fields variant="stacked">
            <Field
              label="Note"
              htmlFor="pilot-note"
              note="Kept in Neocom Desk. The game has no way for an app to store a note."
            >
              <TextArea id="pilot-note" rows={3} defaultValue="Left fleet early twice." />
            </Field>
          </Fields>
        </div>
      </NewComponent>
    </Modal>
  );
}

interface NotedContact {
  readonly id: number;
  readonly name: string;
  readonly standing: number;
  readonly note: string;
}

const noteColumns: DataTableColumn<NotedContact>[] = [
  {
    id: 'name',
    header: 'Name',
    primary: true,
    sortValue: (c) => c.name,
    render: (c) => (
      <span className="inline-flex items-center gap-2">
        <CharacterAvatar characterId={c.id} size="sm" />
        {c.name}
      </span>
    ),
  },
  {
    id: 'standing',
    header: 'Standing',
    cardCorner: true,
    sortValue: (c) => c.standing,
    render: (c) => (
      <span className="inline-flex items-center gap-1">
        <StandingIcon value={c.standing} label={`Standing ${c.standing}`} />
        {c.standing}
      </span>
    ),
  },
  { id: 'note', header: 'Note', sortValue: (c) => c.note, render: (c) => c.note },
];

export function ContactsWithNotes() {
  return (
    <div className="mx-auto max-w-page space-y-3 p-4">
      <h1 className="text-lg font-semibold">Contacts</h1>
      <Panel padded={false}>
        <NewComponent name="ContactNoteColumn">
          <DataTable
            mobileSort
            label="Contacts"
            stackLayout="dense"
            columns={noteColumns}
            rows={[
              {
                id: PILOTS[4]!.id,
                name: PILOTS[4]!.name,
                standing: -5,
                note: 'Left fleet early twice.',
              },
              { id: PILOTS[2]!.id, name: PILOTS[2]!.name, standing: 5, note: 'Good booster.' },
            ]}
            rowKey={(c) => c.id}
          />
        </NewComponent>
      </Panel>
    </div>
  );
}
