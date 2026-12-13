import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { entityLinkClassName, Panel, textActionClassName } from '@/components/ui';
import { RejectionReason, SrpClaimKillmail } from './SrpClaimKillmail';
import type { FleetOp } from '@/engine/fleets/types';
import { useActiveCorporationId } from '@/features/corp/owner';
import { ClaimStatePill } from '@/features/corp/srp/MemberClaimsList';
import { srpMemberBackend } from '@/features/corp/srp/srpMemberBackend';
import { verifySrpOfficer } from '@/features/corp/srpClient';
import { readAllSrpClaims } from '@/features/corp/srpOfficerClient';
import { useTypeNames } from '@/features/character/useTypeNames';
import { useClaimOpFlag } from '@/features/fleets/useSrpFleetOps';
import { formatIsk } from '@/lib/isk';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { useActiveCharacter } from '@/stores/activeCharacter';

async function loadOpClaims(characterId: number, corporationId: number, opId: string) {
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
  return { officer, rows: claims.filter((claim) => claim.fleetOp?.id === opId) };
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
    () => loadOpClaims(characterId!, corporationId!, op.id),
    [characterId, corporationId, op.id]
  );
  const loaded = useKeyedLoad(
    characterId === null || corporationId === null
      ? null
      : `${characterId}:${corporationId}:${op.id}`,
    load
  ).data;
  const claims = loaded?.rows;
  const hulls = useTypeNames(claims?.map((claim) => claim.hullTypeId) ?? []);
  const opFlag = useClaimOpFlag();
  const [openId, setOpenId] = useState<number | null>(null);
  if (!claims || claims.length === 0) return null;
  const page = loaded.officer ? '/corp/srp' : '/srp';
  const hullName = (hullTypeId: number) => hulls.get(hullTypeId) ?? `#${hullTypeId}`;
  const open = claims.find((claim) => claim.killmailId === openId);
  return (
    <Panel title={t('fleets.summary.srp')}>
      <ul className="space-y-2 text-sm">
        {claims.map((claim) => {
          const flag = 'characterName' in claim ? opFlag(claim) : null;
          return (
            <li key={claim.killmailId} className="flex flex-wrap items-center gap-2">
              <Link to={page} className={entityLinkClassName()}>
                {'characterName' in claim
                  ? claim.characterName
                  : (pilotName(characterId!) ?? t('fleets.op.unnamedPilot'))}
              </Link>
              <span className="min-w-0 flex-1 basis-32 break-words">
                {claim.killmailHash ? (
                  <button
                    type="button"
                    className={textActionClassName()}
                    aria-label={t('fleets.reimbursement.claim.openKillmail', {
                      ship: hullName(claim.hullTypeId),
                      name:
                        'characterName' in claim
                          ? claim.characterName
                          : (pilotName(characterId!) ?? t('fleets.op.unnamedPilot')),
                    })}
                    onClick={() => setOpenId(claim.killmailId)}
                  >
                    {hullName(claim.hullTypeId)}
                  </button>
                ) : (
                  hullName(claim.hullTypeId)
                )}
              </span>
              <span className="ml-auto flex shrink-0 items-center gap-2 whitespace-nowrap">
                {claim.amount !== null && (
                  <span className="text-text-dim tabular-nums">{formatIsk(claim.amount)}</span>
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
          onClose={() => setOpenId(null)}
        />
      )}
    </Panel>
  );
}
