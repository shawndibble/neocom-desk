import { useId, useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import {
  Button,
  DataTable,
  Field,
  Fields,
  NativeSelect,
  Panel,
  SlideOver,
  TextInput,
  ValueList,
  ValueRow,
  type DataTableColumn,
} from '@/components/ui';
import { inlineLinkClassName } from '@/components/ui/controlStyles';
import { entityLinkClassName } from '@/components/ui/entityLinkClassName';
import { Pill } from '@/components/ui/Pill';
import { DoctrineCheckView } from '@/features/corp/srp/DoctrineCheckView';
import type { DoctrineCheckRecord } from '@/features/corp/srpTypes';
import { formatIsk } from '@/lib/isk';
import { useIsPhone } from '@/lib/useIsPhone';
import { OPS, type MockOp } from './fleetOpsFixtures';
import { NewComponent } from './NewComponent';

export function FleetOpLink({
  op,
  inline = false,
}: {
  op: Pick<MockOp, 'id' | 'title'>;
  inline?: boolean;
}) {
  return (
    <Link to={`/fleets/${op.id}`} className={inline ? inlineLinkClassName : entityLinkClassName()}>
      {op.title}
    </Link>
  );
}

const OFF_DOCTRINE: DoctrineCheckRecord = {
  status: 'off-doctrine',
  doctrineId: 'd-ferox',
  doctrineName: 'Ferox Railguns',
  diff: { missingModules: [2048], extraModules: [519], missingRigs: [], extraRigs: [] },
};

const NOT_TRACKED = 'none';

export function ClaimFileForm({ onOp }: { onOp: boolean }) {
  const { t } = useTranslation();
  const linkId = useId();
  const opId = useId();
  const fleetId = useId();
  const [op, setOp] = useState(onOp ? OPS[0]!.id : NOT_TRACKED);
  return (
    <div className="mx-auto max-w-page p-4">
      <Panel title="File a claim">
        <div className="space-y-3" style={{ '--fields-label': '11rem' } as CSSProperties}>
          <Fields variant="form">
            <Field
              label={t('srpMember.file.link')}
              htmlFor={linkId}
              note={t('srpMember.file.linkNote', { days: 14 })}
            >
              <TextInput
                id={linkId}
                className="w-full max-w-xl"
                defaultValue="https://zkillboard.com/kill/131204551/"
              />
            </Field>
          </Fields>
          <NewComponent name="SrpOpPicker">
            <Fields variant="form">
              <Field
                label="Fleet op"
                htmlFor={opId}
                note={
                  op === NOT_TRACKED
                    ? 'You can still file. Your officer sees that no tracked op matches.'
                    : 'You were in this fleet when you lost the ship.'
                }
              >
                <NativeSelect id={opId} value={op} onChange={(e) => setOp(e.target.value)}>
                  <option value={OPS[0]!.id}>{`${OPS[0]!.title} · ${OPS[0]!.startsAt}`}</option>
                  <option value={OPS[4]!.id}>{`${OPS[4]!.title} · ${OPS[4]!.startsAt}`}</option>
                  <option value={NOT_TRACKED}>Not on a tracked op</option>
                </NativeSelect>
              </Field>
              {op === NOT_TRACKED && (
                <Field label={t('srpMember.file.fleetOptional')} htmlFor={fleetId}>
                  <TextInput
                    id={fleetId}
                    className="w-full max-w-xl"
                    placeholder={t('srpMember.file.fleetPlaceholder')}
                  />
                </Field>
              )}
            </Fields>
          </NewComponent>
          <DoctrineCheckView check={OFF_DOCTRINE} audience="pilot" />
          <Button variant="primary">{t('srpMember.file.submit')}</Button>
        </div>
      </Panel>
    </div>
  );
}

interface Claim {
  readonly id: number;
  readonly pilot: string;
  readonly hull: string;
  readonly isk: number;
  readonly op: MockOp | null;
  readonly fleetOrFc: string | null;
  readonly offDoctrine: boolean;
}

const CLAIMS: readonly Claim[] = [
  {
    id: 1,
    pilot: 'Seven Kestrel',
    hull: 'Buzzard',
    isk: 42_000_000,
    op: null,
    fleetOrFc: 'Scouting for Hale',
    offDoctrine: false,
  },
  {
    id: 2,
    pilot: 'Jorund Hale',
    hull: 'Sabre',
    isk: 96_500_000,
    op: null,
    fleetOrFc: 'Roam with Hale',
    offDoctrine: true,
  },
  {
    id: 3,
    pilot: 'Mira Teskanen',
    hull: 'Claymore',
    isk: 385_000_000,
    op: OPS[0]!,
    fleetOrFc: null,
    offDoctrine: false,
  },
  {
    id: 4,
    pilot: 'Kade Orrin',
    hull: 'Ferox',
    isk: 71_000_000,
    op: OPS[0]!,
    fleetOrFc: null,
    offDoctrine: true,
  },
];

function ClaimFlags({ claim }: { claim: Claim }) {
  const untracked = claim.op === null && <Pill tone="warning">Not on a tracked op</Pill>;
  return (
    <>
      {claim.offDoctrine && <Pill tone="warning">Off doctrine</Pill>}
      {claim.id === CLAIMS[0]!.id ? (
        <NewComponent name="NotOnTrackedOpFlag">
          <span className="block min-w-72 pt-1">{untracked}</span>
        </NewComponent>
      ) : (
        untracked
      )}
    </>
  );
}

function FleetCell({ claim }: { claim: Claim }) {
  return claim.op ? (
    <FleetOpLink op={claim.op} />
  ) : (
    <span className="text-text-dim">{claim.fleetOrFc}</span>
  );
}

function Decide() {
  return (
    <span className="flex flex-nowrap justify-end gap-2">
      <Button size="sm">Reject</Button>
      <Button size="sm" variant="success">
        Approve
      </Button>
    </span>
  );
}

const amount = (claim: Claim) => `${formatIsk(claim.isk)} ISK`;

const DESKTOP_COLUMNS: DataTableColumn<Claim>[] = [
  {
    id: 'pilot',
    header: 'Pilot',
    primary: true,
    render: (claim) => <span className="font-semibold">{claim.pilot}</span>,
  },
  {
    id: 'hull',
    header: 'Ship',
    render: (claim) => (
      <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
        {claim.hull}
        <ClaimFlags claim={claim} />
      </span>
    ),
  },
  { id: 'fleet', header: 'Fleet or FC', render: (claim) => <FleetCell claim={claim} /> },
  { id: 'amount', header: 'Amount', align: 'right', render: amount },
  { id: 'actions', header: '', align: 'right', render: () => <Decide /> },
];

const PHONE_COLUMNS: DataTableColumn<Claim>[] = [
  {
    id: 'pilot',
    header: 'Pilot',
    primary: true,
    render: (claim) => (
      <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="font-semibold">{claim.pilot}</span>
        <ClaimFlags claim={claim} />
      </span>
    ),
  },
  { id: 'amount', header: 'Amount', cardCorner: true, render: amount },
  {
    id: 'meta',
    header: 'Fleet or FC',
    render: (claim) => (
      <>
        {claim.hull} · <FleetCell claim={claim} />
      </>
    ),
  },
  { id: 'actions', header: '', stackEdge: 'below', render: () => <Decide /> },
];

export function OfficerQueueWithFlag() {
  const phone = useIsPhone();
  return (
    <div className="mx-auto max-w-page p-4">
      <Panel title="Pending claims" padded={false}>
        <DataTable
          mobileSort
          label="Pending claims"
          rows={CLAIMS}
          rowKey={(claim) => claim.id}
          onRowClick={() => undefined}
          stackLayout="dense"
          columns={phone ? PHONE_COLUMNS : DESKTOP_COLUMNS}
        />
      </Panel>
    </div>
  );
}

export function ClaimDetailWithOp({ onOp }: { onOp: boolean }) {
  const claim = onOp ? CLAIMS[3]! : CLAIMS[1]!;
  return (
    <SlideOver
      open
      onClose={() => undefined}
      title={`${claim.pilot}: ${claim.hull}`}
      subtitle="Lost in T5ZI-S"
    >
      <div className="space-y-4">
        <ValueList>
          <ValueRow label="State" value={<Pill tone="warning">Pending</Pill>} />
          <ValueRow label="Amount" value={`${formatIsk(claim.isk)} ISK`} />
          {claim.fleetOrFc && <ValueRow label="Fleet or FC" value={claim.fleetOrFc} />}
        </ValueList>
        <NewComponent name="ClaimFleetOpRow">
          <ValueList>
            <ValueRow
              label="Fleet op"
              note={
                <span className="block text-xs">
                  {onOp
                    ? 'In fleet 19:02 to 20:14 · Ferox · seen in T5ZI-S when the ship was lost'
                    : 'No tracked op has this pilot in fleet at 19:41.'}
                </span>
              }
              value={
                claim.op ? (
                  <FleetOpLink op={claim.op} />
                ) : (
                  <Pill tone="warning">Not on a tracked op</Pill>
                )
              }
            />
          </ValueList>
        </NewComponent>
        <DoctrineCheckView check={OFF_DOCTRINE} audience="officer" />
        <div className="flex justify-end gap-2 border-t border-line pt-3">
          <Button>Reject</Button>
          <Button variant="success">Approve</Button>
        </div>
      </div>
    </SlideOver>
  );
}
