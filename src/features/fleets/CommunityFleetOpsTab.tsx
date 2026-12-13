import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Button, DataTable, type DataTableColumn, EmptyState, Panel } from '@/components/ui';
import { opState, opSummary } from '@/engine/fleets/ops';
import type { FleetOp } from '@/engine/fleets/types';
import { useTimeZone } from '@/lib/timeFormat';
import { formatCalendarTimestamp } from '@/lib/timestamp';
import { useFleetCommand } from './fleetCommandStore';
import { StatePill } from './op/parts';

export function CommunityFleetOpsTab({
  community,
  ops,
}: {
  community: { id: string; name: string };
  ops: readonly FleetOp[];
}) {
  const { t } = useTranslation();
  const zone = useTimeZone();
  const newOp = () =>
    useFleetCommand.getState().run({
      kind: 'new',
      initial: { audience: { kind: 'community', id: community.id, name: community.name } },
    });
  const pilots = (op: FleetOp) =>
    opState(op) === 'done' ? opSummary(op).pilots : op.signUps.length;

  const columns: DataTableColumn<FleetOp>[] = [
    {
      id: 'op',
      header: t('fleets.integrations.community.columns.op'),
      primary: true,
      sortValue: (op) => op.name.toLowerCase(),
      render: (op) => (
        <Link to={`/fleets/${op.id}`} className="text-accent">
          {op.name}
        </Link>
      ),
    },
    {
      id: 'start',
      header: t('fleets.integrations.community.columns.starts'),
      sortValue: (op) => op.startsAt,
      render: (op) => formatCalendarTimestamp(new Date(op.startsAt), zone),
    },
    {
      id: 'creator',
      header: t('fleets.integrations.community.columns.creator'),
      phoneHidden: true,
      sortValue: (op) => op.creatorName,
      render: (op) => op.creatorName,
    },
    {
      id: 'state',
      header: t('fleets.integrations.community.columns.state'),
      cardCorner: true,
      sortValue: (op) => opState(op),
      render: (op) => <StatePill state={opState(op)} />,
    },
    {
      id: 'pilots',
      header: t('fleets.integrations.community.columns.pilots'),
      align: 'right',
      sortValue: pilots,
      render: (op) =>
        t(
          opState(op) === 'done'
            ? 'fleets.integrations.community.attended'
            : 'fleets.integrations.community.signedUp',
          { count: pilots(op) }
        ),
    },
  ];

  return (
    <Panel
      title={t('fleets.integrations.opsGroup')}
      actions={
        <Button size="sm" variant="primary" onClick={newOp}>
          {t('fleets.integrations.community.newOp')}
        </Button>
      }
    >
      {ops.length === 0 ? (
        <EmptyState
          title={t('fleets.integrations.community.empty')}
          hint={t('fleets.integrations.community.emptyHint')}
        />
      ) : (
        <DataTable
          label={t('fleets.integrations.opsGroup')}
          columns={columns}
          rows={[...ops]}
          rowKey={(op) => op.id}
          defaultSort={{ columnId: 'start', direction: 'desc' }}
        />
      )}
    </Panel>
  );
}
