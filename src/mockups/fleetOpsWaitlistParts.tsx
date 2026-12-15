import { Link } from 'react-router-dom';
import {
  Button,
  DataTable,
  entityLinkClassName,
  MenuItem,
  MenuSeparator,
  Panel,
  PermissionCellMark,
  Popover,
  PopoverContent,
  PopoverTrigger,
  RowActionsMenu,
  ValueList,
  ValueRow,
  type DataTableColumn,
} from '@/components/ui';
import { Pill } from '@/components/ui/Pill';
import { useIsPhone } from '@/lib/useIsPhone';
import { NewComponent } from './NewComponent';
import { fitCheckFor, STANDINGS, WAITLIST, type MockWaiter } from './fleetOpsFixtures';
import { DoctrineMark, PilotStanding, SkillCheck } from './fleetOpsFitParts';
import { usePhoneSort } from './fleetSort';
import { usePhoneColumns } from './fleetPhoneColumns';
import { PilotName, ShipName } from './fleetOpsSharedParts';

export type WaitlistVariant = 'board' | 'checks' | 'needs-invite';

function PublicChecks({ waiter, open }: { waiter: MockWaiter; open: boolean }) {
  const { pilot } = waiter;
  const standing = STANDINGS[pilot.name];
  return (
    <Popover defaultOpen={open}>
      <PopoverTrigger asChild>
        <Button size="sm">
          Public checks{pilot.flags.length > 0 ? ` (${pilot.flags.length})` : ''}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        collisionPadding={8}
        aria-label={`Public checks for ${pilot.name}`}
        className="w-80 max-w-[calc(100vw-1rem)] space-y-3 p-3 text-sm"
      >
        <NewComponent name="PublicCheckCard">
          <div className="space-y-3">
            <PilotName name={pilot.name} />
            {pilot.flags.length > 0 && (
              <ul className="flex flex-wrap gap-1">
                {pilot.flags.map((flag) => (
                  <li key={flag}>
                    <Pill tone="warning">{flag}</Pill>
                  </li>
                ))}
              </ul>
            )}
            <ValueList variant="plain">
              <ValueRow label="Corporation" value={pilot.corp} />
              <ValueRow label="In it for" value="3 days" tone="warning" />
              <ValueRow label="Before that" value="4 corps in 6 months" />
              <ValueRow label="Kills, 90 days" value="212" />
              <ValueRow label="Losses, 90 days" value="17" />
              <ValueRow label="Killed our pilots" value="3 times" tone="danger" />
              <ValueRow label="Corp watchlist" value="Unknown Holdings" tone="danger" />
              {standing && (
                <ValueRow label={standing.from} value={String(standing.value)} tone="danger" />
              )}
            </ValueList>
            <p className="text-xs text-text-dim">
              Public data and your own contacts. The pilot is not asked for anything.
            </p>
            <Link to="/corp/vetting" className={entityLinkClassName('text-xs')}>
              Request review
            </Link>
          </div>
        </NewComponent>
      </PopoverContent>
    </Popover>
  );
}

function columns(
  variant: WaitlistVariant,
  canInvite: boolean,
  phone: boolean
): DataTableColumn<MockWaiter>[] {
  const mark = (w: MockWaiter) => (
    <span className="inline-flex items-center gap-1 whitespace-nowrap">
      <DoctrineMark ship={w.pilot.ship} match={fitCheckFor(w.pilot.name).doctrine} />
      {phone && <SkillCheck result={fitCheckFor(w.pilot.name).skills} />}
    </span>
  );
  return [
    {
      id: 'pilot',
      header: 'Pilot',
      primary: true,
      sortValue: (w) => w.pilot.name,
      render: (w) => (
        <PilotName
          name={w.pilot.name}
          mark={<PilotStanding name={w.pilot.name} />}
          detail={
            phone ? (
              <>
                {w.pilot.role} · <ShipName typeId={w.pilot.shipTypeId} name={w.pilot.ship} />
                {mark(w)}
              </>
            ) : undefined
          }
        />
      ),
    },
    {
      id: 'role',
      header: 'Role',
      phoneHidden: true,
      sortValue: (w) => w.pilot.role,
      render: (w) => w.pilot.role,
    },
    {
      id: 'ship',
      header: 'Ship',
      phoneHidden: true,
      sortValue: (w) => w.pilot.ship,
      render: (w) => (
        <span className="inline-flex items-center gap-1.5">
          <ShipName typeId={w.pilot.shipTypeId} name={w.pilot.ship} />
          {mark(w)}
        </span>
      ),
    },
    {
      id: 'fit',
      header: 'Fit check',
      phoneHidden: true,
      sortValue: (w) => fitCheckFor(w.pilot.name).skills.state,
      render: (w) => <SkillCheck result={fitCheckFor(w.pilot.name).skills} />,
    },
    {
      id: 'waited',
      header: 'Waiting',
      align: 'right',
      cardCorner: true,
      sortValue: (w) => w.waited,
      render: (w) => `${w.waited}m`,
    },
    {
      id: 'invite',
      header: 'Actions',
      align: 'right',
      stackEdge: 'below',
      render: (w) => (
        <span className="inline-flex flex-wrap items-center gap-2 sm:justify-end">
          <PublicChecks waiter={w} open={variant === 'checks' && w.pilot.flags.length > 0} />
          {!canInvite ? null : variant === 'needs-invite' ? (
            <span className="inline-flex items-center gap-1">
              <Button size="sm" aria-disabled="true" className="opacity-40">
                Invite
              </Button>
              <PermissionCellMark
                status="missing"
                character="Aria Voss"
                permissions={['Invite pilots to your fleet']}
                why="Invite sends an in-game fleet invite. This lets us change your fleet."
                onGrant={() => {}}
                onDismiss={() => {}}
                defaultOpen={w.pilot.id === WAITLIST[0]!.pilot.id}
                settingsLink={
                  <Link to="/settings/permissions" className={entityLinkClassName()}>
                    Grant missing Permissions
                  </Link>
                }
              />
            </span>
          ) : (
            <Button size="sm">Invite</Button>
          )}
        </span>
      ),
    },
  ];
}

export function WaitlistBoard({
  variant,
  canInvite,
}: {
  variant: WaitlistVariant;
  canInvite: boolean;
}) {
  const phone = useIsPhone();
  const shown = usePhoneColumns(columns(variant, canInvite, phone));
  const { table, picker } = usePhoneSort(shown, WAITLIST, {
    columnId: 'waited',
    direction: 'desc',
  });
  return (
    <Panel title="Waitlist" meta="3 waiting, longest 6m" actions={picker} padded={false}>
      <NewComponent name="WaitlistBoard">
        <DataTable
          {...table}
          label="Waitlist"
          stackLayout="dense"
          columns={shown}
          rows={WAITLIST}
          rowKey={(w) => w.pilot.id}
          rowMoreActions
          rowContextMenu={(w, tr) => (
            <RowActionsMenu
              name={w.pilot.name}
              modal={false}
              linksKeepBrowserMenu
              items={
                <>
                  <MenuItem>View fit</MenuItem>
                  <MenuItem>Standing and note…</MenuItem>
                  <MenuItem>Move to top</MenuItem>
                  <MenuSeparator />
                  <MenuItem className="text-danger">Remove from waitlist</MenuItem>
                </>
              }
            >
              {tr}
            </RowActionsMenu>
          )}
        />
      </NewComponent>
    </Panel>
  );
}
