import {
  Button,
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
