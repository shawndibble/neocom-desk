import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Button, entityLinkClassName, Panel } from '@/components/ui';
import { RejectionReason, SrpClaimKillmail } from './SrpClaimKillmail';
import { claimOp } from '@/engine/fleets/lossOp';
import type { FleetOp } from '@/engine/fleets/types';
import { useActiveCorporationId } from '@/features/corp/owner';
import { ClaimStatePill } from '@/features/corp/srp/MemberClaimsList';
import { srpMemberBackend } from '@/features/corp/srp/srpMemberBackend';
import { verifySrpOfficer } from '@/features/corp/srpClient';
import { getSrpClaimValues, readAllSrpClaims } from '@/features/corp/srpOfficerClient';
import { useTypeNames } from '@/features/character/useTypeNames';
import { useClaimOpFlag, useTrackedLoss } from '@/features/fleets/useSrpFleetOps';
import { formatIsk } from '@/lib/isk';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { cx } from '@/lib/cx';
import { useActiveCharacter } from '@/stores/activeCharacter';

async function loadClaims(characterId: number, corporationId: number) {
  const backend = srpMemberBackend();
  const status = await backend.status(characterId, corporationId);
  if (!status.enabled) return { officer: false, rows: [] };
  const officer = await verifySrpOfficer(characterId, corporationId).then(
    (verdict) => verdict.canManage,
    () => false
  );
  const claims = officer
    ? await readAllSrpClaims(characterId, corporationId)
    : await backend.claims(characterId, corporationId);
  return { officer, rows: claims };
}

export function SrpClaimsPanel({
  op,
  pilotName,
}: {
  op: FleetOp;
  pilotName: (characterId: number) => string | undefined;
}) {
  const { t } = useTranslation();
  const characterId = useActiveCharacter((state) => state.activeCharacterId);
  const corporationId = useActiveCorporationId();
  const load = useCallback(
    () => loadClaims(characterId!, corporationId!),
    [characterId, corporationId]
  );
  const loaded = useKeyedLoad(
    characterId === null || corporationId === null ? null : `${characterId}:${corporationId}`,
    load
  ).data;
  const trackedLoss = useTrackedLoss();
  const claims = loaded?.rows.filter((claim) => {
    const pilot = 'characterId' in claim ? claim.characterId : characterId!;
    const match = claimOp(
      claim.fleetOp,
      trackedLoss({ characterId: pilot, killedAt: claim.killedAt })
    );
    return match !== null && match !== 'untracked' && match.id === op.id;
  });
  const hulls = useTypeNames(claims?.map((claim) => claim.hullTypeId) ?? []);
  const opFlag = useClaimOpFlag();
  const [openId, setOpenId] = useState<number | null>(null);
  if (!loaded || !claims || claims.length === 0) return null;
  const page = loaded.officer ? '/corp/srp' : '/srp';
  const hullName = (hullTypeId: number) => hulls.get(hullTypeId) ?? `#${hullTypeId}`;
  const open = claims.find((claim) => claim.killmailId === openId);
  return (
    <Panel title={t('fleets.summary.srp')}>
      <ul className="divide-y divide-line text-sm">
        {claims.map((claim) => {
          const flag = 'characterName' in claim ? opFlag(claim) : null;
          return (
            <li key={claim.killmailId} className="flex flex-wrap items-center gap-2 py-2">
              <Link to={page} className={cx('max-md:-order-1', entityLinkClassName())}>
                {'characterName' in claim
                  ? claim.characterName
                  : (pilotName(characterId!) ?? t('fleets.op.unnamedPilot'))}
              </Link>
              <span className="min-w-0 flex-1 basis-32 break-words max-md:basis-full">
                {claim.killmailHash ? (
                  <Button
                    size="sm"
                    aria-label={t('fleets.reimbursement.claim.openKillmail', {
                      ship: hullName(claim.hullTypeId),
                      name:
                        'characterName' in claim
                          ? claim.characterName
                          : (pilotName(characterId!) ?? t('fleets.op.unnamedPilot')),
                    })}
                    onClick={() => setOpenId(claim.killmailId)}
                  >
                    {t('fleets.reimbursement.claim.killmail', {
                      ship: hullName(claim.hullTypeId),
                    })}
                  </Button>
                ) : (
                  hullName(claim.hullTypeId)
                )}
              </span>
              <span className="ml-auto flex shrink-0 items-center gap-2 whitespace-nowrap max-md:-order-1">
                {claim.amount !== null && (
                  <span className="text-text-dim tabular-nums">
                    {t('communities.payouts.isk', { isk: formatIsk(claim.amount) })}
                  </span>
                )}
                <ClaimStatePill state={claim.state} />
              </span>
              <RejectionReason claim={claim} />
              {flag && (
                <span className="basis-full text-xs text-warning">
                  {t(`fleets.integrations.srp.flag.${flag}`, { op: op.name })}
                </span>
              )}
            </li>
          );
        })}
      </ul>
      {open?.killmailHash && (
        <SrpClaimKillmail
          claim={open}
          killmailHash={open.killmailHash}
          hullName={hullName(open.hullTypeId)}
          officer={loaded.officer}
          loadValues={(killmailId) => getSrpClaimValues(characterId!, corporationId!, killmailId)}
          onClose={() => setOpenId(null)}
        />
      )}
    </Panel>
  );
}
