import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import {
  Disclosure,
  EmptyState,
  LoadFailedState,
  Panel,
  Spinner,
  Toast,
  buttonClassName,
} from '@/components/ui';
import { useCorpRouteGate } from '../useCorpRouteGate';
import { GrantBanner } from '@/app/GrantNote';
import { useIsPhone } from '@/lib/useIsPhone';
import type { DoctrineCheckRecord, FileSrpClaimInput, HullRule } from '../srpTypes';
import { ClaimDetailDialog, RefileDialog } from './MemberClaimDialogs';
import { MemberClaimsColumnPicker, MemberClaimsList } from './MemberClaimsList';
import { useSrpOpChoices } from '@/features/fleets/useSrpFleetOps';
import { OffDoctrineFileDialog } from './OffDoctrineFileDialog';
import { MemberFileForm, type FileFormErrors } from './MemberFileForm';
import { LostShipsList } from './LostShipsList';
import { ClaimKillmailModal, MemberKillmailModal } from './MemberKillmailModal';
import { useDoctrinePreview } from './useDoctrinePreview';
import {
  esiKillmailLink,
  hullIsDoctrineChecked,
  memberErrorKey,
  memberErrorTarget,
  type MemberClaim,
} from './srpMemberModel';
import {
  KILLMAIL_ENDPOINTS,
  useMemberSrp,
  type LostRow,
  type MemberSrp as MemberData,
} from './useMemberSrp';

function SrpNotSetUp() {
  const { t } = useTranslation();
  const gate = useCorpRouteGate((capabilities) => capabilities.canConfigureSrp);
  const canSetUp = gate.status === 'ready';
  return (
    <Panel>
      <EmptyState
        title={t('srpMember.notSetUp.title')}
        hint={t(canSetUp ? 'srpMember.notSetUp.hintDirector' : 'srpMember.notSetUp.hint')}
        action={
          canSetUp && (
            <Link to="/corp/srp/settings" className={buttonClassName({ variant: 'primary' })}>
              {t('srpMember.notSetUp.action')}
            </Link>
          )
        }
      />
    </Panel>
  );
}

interface MemberSrpProps {
  characterId: number;
  corporationId: number;
}

export function MemberSrp({ characterId, corporationId }: MemberSrpProps) {
  const { t } = useTranslation();
  const data = useMemberSrp(characterId, corporationId);
  const { status } = data;

  let body;
  if (status.state === 'loading') {
    body = <Spinner block="page" />;
  } else if (status.state === 'failed') {
    body = <LoadFailedState title={t('srpMember.loadFailed')} onRetry={data.retry} />;
  } else if (!status.value.enabled || !status.value.settings) {
    body = <SrpNotSetUp />;
  } else {
    const { windowDays, requireFleetOrFc, hullRules } = status.value.settings;
    body = (
      <MemberSrpBody
        characterId={characterId}
        data={data}
        windowDays={windowDays}
        fleetRequired={requireFleetOrFc}
        hullRules={hullRules}
      />
    );
  }
  return <div className="space-y-4">{body}</div>;
}

interface BodyProps {
  characterId: number;
  data: MemberData;
  windowDays: number;
  fleetRequired: boolean;
  hullRules: HullRule[];
}

function MemberSrpBody({ characterId, data, windowDays, fleetRequired, hullRules }: BodyProps) {
  const { t } = useTranslation();
  const phone = useIsPhone();
  const [link, setLink] = useState('');
  const [fleet, setFleet] = useState('');
  const [opId, setOpId] = useState('');
  const opChoices = useSrpOpChoices(characterId, windowDays);
  const op = opChoices.find((choice) => choice.id === opId);
  const fleetText = op?.name ?? fleet.trim();
  const [errors, setErrors] = useState<FileFormErrors>({});
  const [listError, setListError] = useState<string | null>(null);
  const [filing, setFiling] = useState<number | 'form' | null>(null);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [offDoctrine, setOffDoctrine] = useState<{
    row: LostRow;
    check: DoctrineCheckRecord;
  } | null>(null);
  const [detailId, setDetailId] = useState<number | null>(null);
  const [killmailRow, setKillmailRow] = useState<LostRow | null>(null);
  const [viewing, setViewing] = useState<MemberClaim | null>(null);
  const [refiling, setRefiling] = useState<{ claim: MemberClaim; error?: string } | null>(null);
  const [refileBusy, setRefileBusy] = useState(false);
  const fleetRef = useRef<HTMLInputElement>(null);
  const focusFleetRef = useRef(false);

  useEffect(() => {
    if (!focusFleetRef.current || fleetRef.current === null) return;
    focusFleetRef.current = false;
    fleetRef.current.focus();
  });

  const anyChecked = hullRules.some((r) => (r.doctrineIds?.length ?? 0) > 0);
  const doctrine = useDoctrinePreview(link, data.previewDoctrine, anyChecked);

  const claims = data.claims.state === 'ready' ? data.claims.value : [];
  const detail = claims.find((c) => c.killmailId === detailId) ?? null;
  const claimedHull = (typeId: number) => data.names.hull(typeId);

  const fileInput = useCallback(
    (killmail: string): FileSrpClaimInput => ({
      killmail,
      ...(fleetText !== '' ? { fleetOrFc: fleetText } : {}),
      ...(op ? { fleetOp: { id: op.id, name: op.name } } : {}),
    }),
    [fleetText, op]
  );

  async function submit(killmail: string, origin: 'form' | LostRow) {
    setFiling(origin === 'form' ? 'form' : origin.killmailId);
    setErrors({});
    setListError(null);
    try {
      await data.file(fileInput(killmail));
      setToast(
        origin === 'form'
          ? t('srpMember.file.filed')
          : t('srpMember.file.filedFor', { hull: origin.hullName })
      );
      setLink('');
    } catch (error) {
      const message = t(memberErrorKey(error));
      const target = memberErrorTarget(error);
      if (origin !== 'form') setListError(message);
      else if (target === 'link') setErrors({ link: message });
      else if (target === 'fleet') setErrors({ fleet: message });
      else if (target === 'notCovered') setErrors({ notCovered: true });
      else setErrors({ form: message });
    } finally {
      setFiling(null);
    }
  }

  function fileFromList(row: LostRow, known?: DoctrineCheckRecord) {
    if (hullIsDoctrineChecked(hullRules, row.hullTypeId)) void fileChecked(row, known);
    else fileUnchecked(row);
  }

  async function fileChecked(row: LostRow, known?: DoctrineCheckRecord) {
    setFiling(row.killmailId);
    setListError(null);
    let check: DoctrineCheckRecord | undefined = known;
    if (check === undefined) {
      try {
        check = (await data.previewDoctrine(esiKillmailLink(row.killmailId, row.killmailHash)))
          .check;
      } catch {}
    }
    setFiling(null);
    if (check?.status === 'off-doctrine') setOffDoctrine({ row, check });
    else fileUnchecked(row);
  }

  function fileUnchecked(row: LostRow) {
    if (fleetRequired && fleetText === '') {
      setLink(esiKillmailLink(row.killmailId, row.killmailHash));
      setErrors({ fleet: t('srpMember.errors.fleetOrFcRequired') });
      setListError(null);
      setPasteOpen(true);
      focusFleetRef.current = true;
      return;
    }
    void submit(esiKillmailLink(row.killmailId, row.killmailHash), row);
  }

  async function refile(claim: MemberClaim, note: string, fleetOrFc?: string) {
    setRefileBusy(true);
    try {
      await data.file({
        killmail: esiKillmailLink(claim.killmailId, claim.killmailHash),
        ...((fleetOrFc ?? claim.fleetOrFc) ? { fleetOrFc: fleetOrFc ?? claim.fleetOrFc! } : {}),
        note,
      });
      setRefiling(null);
      setToast(t('srpMember.file.filedFor', { hull: claimedHull(claim.hullTypeId) }));
    } catch (error) {
      setRefiling({ claim, error: t(memberErrorKey(error)) });
    } finally {
      setRefileBusy(false);
    }
  }

  const form = (
    <MemberFileForm
      link={link}
      onLink={setLink}
      fleet={fleet}
      onFleet={setFleet}
      fleetRef={fleetRef}
      fleetRequired={fleetRequired}
      ops={opChoices}
      opId={opId}
      onOp={setOpId}
      windowDays={windowDays}
      errors={errors}
      doctrine={anyChecked ? doctrine : undefined}
      busy={filing === 'form'}
      onSubmit={() => void submit(link.trim(), 'form')}
      fullWidth={phone}
    />
  );

  const lost = data.losses;
  const lostRows = lost.state === 'ready' ? lost.value : [];
  const hasLostRows = lostRows.length > 0;
  const lostList = hasLostRows ? (
    <LostShipsList
      rows={lostRows}
      onFile={fileFromList}
      onOpen={setKillmailRow}
      busyKillmailId={typeof filing === 'number' ? filing : null}
    />
  ) : null;
  const listErrorLine = listError ? (
    <p role="alert" className="px-3 py-2 text-sm text-danger">
      {listError}
    </p>
  ) : null;

  const lostNote =
    lost.state === 'denied' ? (
      <GrantBanner variant="ghost" characterId={characterId} endpoints={KILLMAIL_ENDPOINTS} />
    ) : lost.state === 'failed' ? (
      <LoadFailedState title={t('srpMember.lost.loadFailed')} onRetry={data.retry} />
    ) : lost.state === 'loading' ? (
      <Spinner size="sm" showLabel />
    ) : lost.state === 'ready' && !hasLostRows ? (
      <EmptyState title={t('srpMember.lost.empty.title')} hint={t('srpMember.lost.empty.hint')} />
    ) : null;

  const claimsPanel = (
    <Panel
      title={t('srpMember.claims.title')}
      padded={claims.length === 0}
      actions={claims.length > 0 ? <MemberClaimsColumnPicker /> : undefined}
    >
      {data.claims.state === 'failed' ? (
        <LoadFailedState onRetry={data.retry} />
      ) : data.claims.state === 'loading' ? (
        <Spinner size="sm" showLabel />
      ) : claims.length > 0 ? (
        <MemberClaimsList
          claims={claims}
          hullName={data.names.hull}
          systemName={data.names.system}
          onOpen={(claim) => setDetailId(claim.killmailId)}
          onRefile={(claim) => setRefiling({ claim })}
        />
      ) : (
        <EmptyState
          title={t('srpMember.claims.empty.title')}
          hint={t('srpMember.claims.empty.hint', { days: windowDays })}
        />
      )}
    </Panel>
  );

  return (
    <>
      {phone && hasLostRows ? (
        <>
          <Panel title={t('srpMember.lost.phoneTitle')} padded={false}>
            {listErrorLine}
            {lostList}
          </Panel>
          <Panel padded={false}>
            <Disclosure
              label={t('srpMember.file.pasteInstead')}
              expanded={pasteOpen}
              onToggle={() => setPasteOpen((open) => !open)}
            >
              <div className="p-3">{form}</div>
            </Disclosure>
          </Panel>
        </>
      ) : phone ? (
        <>
          {lostNote}
          <Panel title={t('srpMember.file.pasteTitle')}>{form}</Panel>
        </>
      ) : (
        <Panel title={t('srpMember.file.title')}>
          <div className="space-y-4">
            {form}
            <div className="space-y-2 border-t border-line pt-4">
              <h3 className="text-sm font-semibold">{t('srpMember.lost.title')}</h3>
              {listErrorLine}
              {lostList}
              {lostNote}
            </div>
          </div>
        </Panel>
      )}
      {claimsPanel}
      {detail ? (
        <ClaimDetailDialog
          claim={detail}
          hullName={data.names.hull(detail.hullTypeId)}
          systemName={data.names.system(detail.solarSystemId)}
          onClose={() => setDetailId(null)}
          onKillmail={() => setViewing(detail)}
          onRefile={() => {
            setRefiling({ claim: detail });
            setDetailId(null);
          }}
        />
      ) : null}
      {viewing ? (
        <ClaimKillmailModal
          claim={viewing}
          hullName={data.names.hull(viewing.hullTypeId)}
          onClose={() => setViewing(null)}
        />
      ) : null}
      {killmailRow ? (
        <MemberKillmailModal
          subject={killmailRow}
          canFile={killmailRow.kind === 'open'}
          busy={filing !== null}
          previewDoctrine={(killmail) => data.previewDoctrine(killmail)}
          onFile={(check) => {
            const row = killmailRow;
            setKillmailRow(null);
            fileFromList(row, check);
          }}
          onClose={() => setKillmailRow(null)}
        />
      ) : null}
      {offDoctrine ? (
        <OffDoctrineFileDialog
          hullName={offDoctrine.row.hullName}
          check={offDoctrine.check}
          fleet={fleet}
          onFleet={setFleet}
          fleetRequired={fleetRequired && !op}
          onFileAnyway={() => {
            const { row } = offDoctrine;
            setOffDoctrine(null);
            void submit(esiKillmailLink(row.killmailId, row.killmailHash), row);
          }}
          onClose={() => setOffDoctrine(null)}
        />
      ) : null}
      {refiling ? (
        <RefileDialog
          claim={refiling.claim}
          hullName={claimedHull(refiling.claim.hullTypeId)}
          busy={refileBusy}
          error={refiling.error}
          needsFleet={fleetRequired && !refiling.claim.fleetOrFc}
          onSubmit={(note, fleetOrFc) => void refile(refiling.claim, note, fleetOrFc)}
          onClose={() => setRefiling(null)}
        />
      ) : null}
      {toast ? <Toast message={toast} onClose={() => setToast(null)} /> : null}
    </>
  );
}
