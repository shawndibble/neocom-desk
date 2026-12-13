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
import { NewComponent } from './NewComponent';
import { WAITLIST, type MockWaiter } from './fleetOpsFixtures';
import { PilotName, ShipName } from './fleetOpsSharedParts';

export type WaitlistVariant = 'board' | 'checks' | 'needs-invite';

const FIT: Record<MockWaiter['fit'], { tone: 'success' | 'warning' | 'neutral'; label: string }> = {
  ok: { tone: 'success', label: 'Can fly it' },
  'skills-missing': { tone: 'warning', label: 'Skills missing' },
  'not-shared': { tone: 'neutral', label: 'Skills not shared' },
};

function PublicChecks({ waiter, open }: { waiter: MockWaiter; open: boolean }) {
  const { pilot } = waiter;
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
              <ValueRow label="Watchlist standing" value="Red: Unknown Holdings" tone="danger" />
            </ValueList>
            <p className="text-xs text-text-dim">
              Public data only. The pilot is not asked for anything.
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

function columns(variant: WaitlistVariant, canInvite: boolean): DataTableColumn<MockWaiter>[] {
  return [
    {
      id: 'pilot',
      header: 'Pilot',
      primary: true,
      render: (w) => <PilotName name={w.pilot.name} />,
    },
    {
      id: 'ship',
      header: 'Ship',
      render: (w) => <ShipName typeId={w.pilot.shipTypeId} name={w.pilot.ship} />,
    },
    { id: 'role', header: 'Role', render: (w) => w.pilot.role },
    {
      id: 'fit',
      header: 'Fit check',
      render: (w) => <Pill tone={FIT[w.fit].tone}>{FIT[w.fit].label}</Pill>,
    },
    {
      id: 'waited',
      header: 'Waiting',
      align: 'right',
      cardCorner: true,
      render: (w) => w.waited,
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
  return (
    <Panel title="Waitlist" meta="3 waiting, longest 6m" padded={false}>
      <NewComponent name="WaitlistBoard">
        <DataTable
          label="Waitlist"
          stackLayout="dense"
          columns={columns(variant, canInvite)}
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
