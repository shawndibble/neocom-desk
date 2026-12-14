import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Button,
  DataTable,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  EmptyState,
  entityLinkClassName,
  PageHeader,
  Panel,
  Spinner,
  ToastStack,
  useDeferredCommits,
  type DataTableColumn,
} from '@/components/ui';
import { Pill } from '@/components/ui/Pill';
import { fleetPayoutProgress, isExpired } from '@/engine/communities/fleetPayouts';
import { linkWindow } from '@/engine/communities/fleetShareWallet';
import { ComposeFleetPayoutDialog } from '@/features/communities/ComposeFleetPayoutDialog';
import { loadCommunityMembersCached } from '@/features/communities/communityStore';
import { FleetPayoutDetail } from '@/features/communities/FleetPayoutDetail';
import { useMyFleetShare } from '@/features/communities/useMyFleetShare';
import { useFleetOps } from '@/features/fleets/fleetStore';
import { LocalPayoutDetail } from '@/features/fleets/LocalPayoutDetail';
import { LocalPayoutWalletSync } from '@/features/fleets/LocalPayoutWalletSync';
import { usePhoneTable } from '@/features/fleets/op/usePhoneTable';
import { SplitPayoutDialog } from '@/features/fleets/SplitPayoutDialog';
import { useFleetPayoutRows, type FleetPayoutRow } from '@/features/fleets/useFleetPayoutRows';
import { formatIsk } from '@/lib/isk';
import { useTicker } from '@/lib/ticker';
import { MINUTE_MS } from '@/lib/age';
import { useActiveCharacter } from '@/stores/activeCharacter';

type CommunityRow = Extract<FleetPayoutRow, { kind: 'community' }>;

function MemberCell({
  characterId,
  row,
  part,
}: {
  characterId: number;
  row: CommunityRow;
  part: 'amount' | 'status';
}) {
  const { t } = useTranslation();
  const mine = useMyFleetShare(characterId, row.communityId, row.payout.id);
  if (mine.status === 'loading') return <Spinner size="sm" showLabel label={t('common.loading')} />;
  if (mine.status === 'failed' || !mine.share) {
    return <span className="text-danger">{t('communities.payouts.myShareFailed')}</span>;
  }
  if (part === 'amount') {
    return <span>{t('fleets.payouts.yourShare', { isk: formatIsk(mine.share.isk) })}</span>;
  }
  return (
    <Pill tone={mine.share.paid ? 'success' : 'warning'}>
      {t(mine.share.paid ? 'communities.payouts.youPaid' : 'communities.payouts.youUnpaid')}
    </Pill>
  );
}

interface Composing {
  communityId: string;
  members: { uid: string }[];
}

export function FleetPayouts() {
  const { t } = useTranslation();
  const characterId = useActiveCharacter((state) => state.activeCharacterId);
  const ops = useFleetOps();
  const payouts = useFleetPayoutRows(characterId, ops ?? []);
  const now = useTicker(MINUTE_MS);
  const [params, setParams] = useSearchParams();
  const openId = params.get('payout');
  const [composing, setComposing] = useState<Composing | null>(null);
  const pendingRemovals = useDeferredCommits();
  const splitOp = ops?.find((op) => op.id === params.get('split'));

  const rows = payouts.rows.filter(
    (row) => row.kind === 'local' || !pendingRemovals.hiddenIds.has(row.payout.id)
  );

  const showPayout = (payoutId: string | null) =>
    setParams(payoutId === null ? {} : { payout: payoutId }, { replace: true });

  const compose = async (communityId: string) => {
    if (characterId === null) return;
    const members = await loadCommunityMembersCached(characterId, communityId).catch(() => []);
    setComposing({ communityId, members });
  };

  const paidCount = (row: Extract<FleetPayoutRow, { kind: 'local' }>) =>
    row.payout.shares.filter((share) => share.paid).length;

  const columns: DataTableColumn<FleetPayoutRow>[] = [
    {
      id: 'payout',
      header: t('fleets.payouts.column.payout'),
      primary: true,
      sortValue: (row) => row.name.toLowerCase(),
      render: (row) => <span className="font-medium text-accent">{row.name}</span>,
    },
    {
      id: 'op',
      header: t('fleets.payouts.column.op'),
      sortValue: (row) => row.op?.name.toLowerCase() ?? '',
      render: (row) =>
        row.op?.name ?? <span className="text-text-dim">{t('fleets.payouts.noOp')}</span>,
    },
    {
      id: 'amount',
      header: t('fleets.payouts.column.amount'),
      align: 'right',
      sortValue: (row) => row.payout.totalIsk,
      render: (row) =>
        row.kind === 'community' && !row.mine && characterId !== null ? (
          <MemberCell characterId={characterId} row={row} part="amount" />
        ) : (
          <span className="tabular-nums">
            {t('communities.payouts.isk', { isk: formatIsk(row.payout.totalIsk) })}
          </span>
        ),
    },
    {
      id: 'status',
      header: t('fleets.payouts.column.status'),
      align: 'right',
      cardCorner: true,
      sortValue: (row) =>
        row.kind === 'local'
          ? paidCount(row) / Math.max(1, row.payout.shares.length)
          : row.payout.paidCount / Math.max(1, row.payout.shareCount),
      render: (row) => {
        if (row.kind === 'community' && !row.mine) {
          return characterId === null ? null : (
            <MemberCell characterId={characterId} row={row} part="status" />
          );
        }
        const { paid, total, done } =
          row.kind === 'local'
            ? {
                paid: paidCount(row),
                total: row.payout.shares.length,
                done: paidCount(row) === row.payout.shares.length,
              }
            : fleetPayoutProgress(row.payout);
        if (done) return <Pill tone="success">{t('communities.payouts.done')}</Pill>;
        if (row.kind === 'community' && isExpired(row.payout, now)) {
          return <Pill>{t('communities.payouts.expired')}</Pill>;
        }
        return <Pill tone="warning">{t('communities.payouts.paidOf', { paid, total })}</Pill>;
      },
    },
  ];
  const { table, picker } = usePhoneTable(columns, rows);

  const open = rows.find((row) => row.payout.id === openId) ?? null;
  const newLabel = t('communities.payouts.new');
  const newPayout =
    characterId === null || payouts.communities.length === 0 ? null : payouts.communities.length ===
      1 ? (
      <Button onClick={() => void compose(payouts.communities[0]!.id)}>{newLabel}</Button>
    ) : (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button>{newLabel}</Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {payouts.communities.map((community) => (
            <DropdownMenuItem key={community.id} onSelect={() => void compose(community.id)}>
              {community.name}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    );

  return (
    <div className="mx-auto max-w-page space-y-4">
      <Link to="/fleets" className={entityLinkClassName('text-sm')}>
        {t('fleets.stats.back')}
      </Link>
      <PageHeader
        title={t('fleets.payouts.title')}
        actions={
          <>
            {rows.length > 1 && picker}
            {newPayout}
          </>
        }
      />
      {payouts.failed && (
        <Panel>
          <div className="flex flex-wrap items-center gap-2">
            <p role="alert" className="min-w-0 flex-1 text-xs text-danger">
              {t('communities.payouts.loadFailed')}
            </p>
            <Button size="sm" onClick={payouts.reload}>
              {t('communities.retry')}
            </Button>
          </div>
        </Panel>
      )}
      {rows.length === 0 ? (
        <Panel>
          {ops === undefined || payouts.loading ? (
            <Spinner block="panel" label={t('common.loading')} />
          ) : (
            <EmptyState title={t('fleets.payouts.empty')} hint={t('fleets.payouts.emptyHint')} />
          )}
        </Panel>
      ) : (
        <Panel padded={false}>
          <DataTable
            {...table}
            label={t('fleets.payouts.title')}
            stackLayout="dense"
            rowKey={(row) => row.key}
            selectedRowKey={open?.key ?? null}
            onRowClick={(row) => showPayout(row.payout.id)}
          />
        </Panel>
      )}
      {rows.map((row) =>
        row.kind === 'local' && row.key !== open?.key ? (
          <LocalPayoutWalletSync key={row.key} op={row.op} ops={ops ?? []} payout={row.payout} />
        ) : null
      )}
      {open?.kind === 'local' && (
        <LocalPayoutDetail
          key={open.key}
          op={open.op}
          ops={ops ?? []}
          payout={open.payout}
          onClose={() => showPayout(null)}
        />
      )}
      {open?.kind === 'community' && characterId !== null && (
        <FleetPayoutDetail
          payout={open.payout}
          journalWindow={linkWindow(open.payout, open.siblings)}
          mine={open.mine}
          now={now}
          characterId={characterId}
          communityId={open.communityId}
          onClose={() => showPayout(null)}
          onChanged={payouts.reload}
          onRemove={({ message, commit }) => {
            pendingRemovals.defer({
              id: open.payout.id,
              message,
              commit: async () => {
                await commit();
                payouts.reload();
              },
            });
            showPayout(null);
          }}
        />
      )}
      <ToastStack
        items={pendingRemovals.items}
        undoLabel={t('communities.payouts.detail.undo')}
        onUndo={pendingRemovals.undo}
        onClose={pendingRemovals.commit}
      />
      {composing && characterId !== null && (
        <ComposeFleetPayoutDialog
          characterId={characterId}
          communityId={composing.communityId}
          members={composing.members}
          onClose={() => setComposing(null)}
          onCreated={(payoutId) => {
            showPayout(payoutId);
            payouts.reload();
          }}
        />
      )}
      {splitOp && (
        <SplitPayoutDialog
          open
          op={splitOp}
          onClose={() => setParams({}, { replace: true })}
          onCreated={payouts.reload}
        />
      )}
    </div>
  );
}
