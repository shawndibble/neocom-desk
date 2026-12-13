import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import {
  Button,
  DropdownMenuItem,
  DropdownMenuSeparator,
  entityLinkClassName,
  Field,
  Fields,
  HeaderMoreMenu,
  Modal,
  NativeSelect,
  PageHeader,
  Toast,
  useOpenAfterMenu,
} from '@/components/ui';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { DialogFooter } from '@/components/ui/DialogFooter';
import { opState, type FleetViewer } from '@/engine/fleets/ops';
import type { FleetAudience, FleetOp } from '@/engine/fleets/types';
import { writeToClipboard } from '@/lib/clipboard';
import { cancelOp, changeOp, deleteOp, endOp, type FleetOpDraft } from '../fleetStore';
import { FleetOpDialog } from '../FleetOpDialog';
import { shareLinkFor } from '../opText';
import { useFleetAudiences } from '../useFleetAudiences';
import { StatePill } from './parts';
import { useShipActions } from './useShipActions';

type Ask = 'end' | 'cancel' | 'delete' | 'edit' | 'duplicate' | 'widen';

const audienceKey = (audience: FleetAudience) => `${audience.kind}:${audience.id}`;

function WidenDialog({ op, onClose }: { op: FleetOp; onClose: () => void }) {
  const { t } = useTranslation();
  const audiences = useFleetAudiences(op.characterId);
  const targets = audiences && [audiences.corp, ...audiences.communities].filter((a) => a !== null);
  const [picked, setPicked] = useState<string | null>(null);
  const target = targets?.find((a) => audienceKey(a) === picked) ?? targets?.[0];
  return (
    <Modal
      open
      onClose={onClose}
      title={t('fleets.op.widen.title')}
      footer={
        <DialogFooter>
          <Button onClick={onClose}>{t('fleets.op.cancel')}</Button>
          <Button
            variant="primary"
            disabled={!target}
            onClick={() => void changeOp(op.id, () => ({ audience: target! })).then(onClose)}
          >
            {t('fleets.op.widen.confirm')}
          </Button>
        </DialogFooter>
      }
    >
      <div className="space-y-3 p-4 text-sm">
        {targets && targets.length === 0 ? (
          <p className="text-text-dim">{t('fleets.op.widen.none')}</p>
        ) : (
          <Fields variant="stacked">
            <Field label={t('fleets.op.details.audience')} htmlFor="fleet-widen">
              <NativeSelect
                id="fleet-widen"
                value={target ? audienceKey(target) : ''}
                onChange={(event) => setPicked(event.target.value)}
              >
                {targets?.map((a) => (
                  <option key={audienceKey(a)} value={audienceKey(a)}>
                    {a.name}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          </Fields>
        )}
        {target && (
          <p className="text-warning">
            {t(`fleets.op.widen.warning.${target.kind}`, { name: target.name })}
          </p>
        )}
      </div>
    </Modal>
  );
}

function draftOf(op: FleetOp): Partial<FleetOpDraft> {
  const { name, type, audience, formUp, briefing, fits, takesSignUps, hasWaitlist, pilotLimit } =
    op;
  return {
    name,
    type,
    audience,
    formUp,
    briefing,
    fits,
    takesSignUps,
    hasWaitlist,
    pilotLimit,
  };
}

export function OpHeader({
  op,
  mine,
  viewer,
}: {
  op: FleetOp;
  mine: ReadonlySet<number>;
  viewer: FleetViewer;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [ask, setAsk] = useState<Ask | null>(null);
  const [copied, setCopied] = useState(false);
  const afterMenu = useOpenAfterMenu();
  const { primary, dialog } = useShipActions(op, mine);
  const state = opState(op);
  const open = state === 'planned' || state === 'live';
  const close = () => setAsk(null);
  const choose = (next: Ask) => () => afterMenu.run(() => setAsk(next), { keepFocus: true });
  const copyLink = () =>
    void writeToClipboard(shareLinkFor(op.id)).then(
      () => setCopied(true),
      () => undefined
    );

  return (
    <>
      <Link to="/fleets" className={entityLinkClassName('text-sm')}>
        {t('fleets.op.back')}
      </Link>
      <PageHeader
        title={op.name}
        meta={<StatePill state={state} />}
        actions={
          <>
            {!viewer.creator && !viewer.boss && open && primary}
            {viewer.creator && state === 'live' && (
              <Button onClick={() => setAsk('end')}>{t('fleets.op.actions.end')}</Button>
            )}
            {viewer.creator && (
              <HeaderMoreMenu onCloseAutoFocus={afterMenu.onCloseAutoFocus}>
                {open && (
                  <DropdownMenuItem onSelect={choose('edit')}>
                    {t('fleets.op.actions.edit')}
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem onSelect={choose('duplicate')}>
                  {t('fleets.op.actions.duplicate')}
                </DropdownMenuItem>
                {op.audience.kind === 'link' && (
                  <DropdownMenuItem onSelect={copyLink}>
                    {t('fleets.op.actions.copyLink')}
                  </DropdownMenuItem>
                )}
                {op.audience.kind === 'private' && (
                  <DropdownMenuItem onSelect={choose('widen')}>
                    {t('fleets.op.actions.widen')}
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                {open && (
                  <DropdownMenuItem className="text-danger" onSelect={choose('cancel')}>
                    {t('fleets.op.actions.cancelOp')}
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem className="text-danger" onSelect={choose('delete')}>
                  {t('fleets.op.actions.delete')}
                </DropdownMenuItem>
              </HeaderMoreMenu>
            )}
          </>
        }
      />
      {dialog}
      <ConfirmDialog
        open={ask === 'end'}
        title={t('fleets.op.confirm.endTitle')}
        body={t('fleets.op.confirm.endBody')}
        actionLabel={t('fleets.op.actions.end')}
        cancelLabel={t('fleets.op.cancel')}
        danger={false}
        onConfirm={() => endOp(op.id, Date.now())}
        onClose={close}
      />
      <ConfirmDialog
        open={ask === 'cancel'}
        title={t('fleets.op.confirm.cancelTitle')}
        body={t('fleets.op.confirm.cancelBody')}
        actionLabel={t('fleets.op.actions.cancelOp')}
        cancelLabel={t('fleets.op.confirm.keep')}
        onConfirm={() => cancelOp(op.id, Date.now())}
        onClose={close}
      />
      <ConfirmDialog
        open={ask === 'delete'}
        title={t('fleets.op.confirm.deleteTitle')}
        body={[
          t('fleets.op.confirm.deleteBody'),
          ...(op.payouts?.length ? [t('fleets.op.confirm.deletePayouts')] : []),
          ...(op.audience.kind === 'private' ? [] : [t('fleets.op.confirm.deleteShared')]),
        ].join(' ')}
        actionLabel={t('fleets.op.actions.delete')}
        cancelLabel={t('fleets.op.confirm.keep')}
        onConfirm={async () => {
          await deleteOp(op.id);
          await navigate('/fleets');
        }}
        onClose={close}
      />
      <FleetOpDialog open={ask === 'edit'} onClose={close} op={op} />
      <FleetOpDialog
        open={ask === 'duplicate'}
        onClose={close}
        initial={draftOf(op)}
        onSaved={(id) => void navigate(`/fleets/${id}`)}
      />
      {ask === 'widen' && <WidenDialog op={op} onClose={close} />}
      {copied && (
        <Toast message={t('fleets.op.actions.linkCopied')} onClose={() => setCopied(false)} />
      )}
    </>
  );
}
