import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { alertsActions } from './alertsActions.js';
import {
  CALLABLE_ACTIONS,
  ROUTER_FUNCTIONS,
  groupOf,
  type CallableGroup,
} from './callableManifest.js';
import { fleetActions } from './fleetActions.js';
import { verifyOptionsFromEnv } from './verifyEveToken.js';

const WIRE_NAMES = [
  'alerts:registerDevice',
  'alerts:saveAlertGrant',
  'alerts:deleteAlertGrant',
  'community:createCommunityCallable',
  'community:previewCommunityCallable',
  'community:joinCommunityCallable',
  'community:setCommunityApprovalCallable',
  'community:decideCommunityJoinRequestCallable',
  'community:leaveCommunityCallable',
  'community:removeCommunityMemberCallable',
  'community:transferCommunityAdminCallable',
  'community:reserveCommunityMailInviteCallable',
  'community:confirmCommunityMailInviteCallable',
  'community:releaseCommunityMailInviteCallable',
  'community:revokeCommunityInviteCallable',
  'community:regenerateCommunityInviteCallable',
  'community:deleteCommunityCallable',
  'community:postCommunityRequestCallable',
  'community:editCommunityRequestCallable',
  'community:extendCommunityRequestCallable',
  'community:setCommunityRequestClosedCallable',
  'community:reserveCommunityPledgeMailCallable',
  'community:confirmCommunityPledgeMailCallable',
  'community:releaseCommunityPledgeMailCallable',
  'community:removeCommunityRequestCallable',
  'community:createCommunityFleetPayoutCallable',
  'community:setCommunityFleetShareDoneCallable',
  'community:removeCommunityFleetPayoutCallable',
  'community:removeCommunityPledgeCallable',
  'community:listCommunityPopSharersCallable',
  'community:setCommunityPopSharingBlockCallable',
  'corpTaxBook:createCorpTaxBookFeederInviteCallable',
  'corpTaxBook:revokeCorpTaxBookFeederInviteCallable',
  'corpTaxBook:previewCorpTaxBookFeederInviteCallable',
  'corpTaxBook:saveCorpTaxBookSyncGrantCallable',
  'corpTaxBook:saveCorpTaxBookFeederGrantCallable',
  'corpTaxBook:addOwnCorpTaxBookFeederCallable',
  'corpTaxBook:removeOwnCorpTaxBookFeederCallable',
  'corpTaxBook:leaveCorpTaxBookFeederCallable',
  'corpTaxBook:getCorpTaxBookFeederStatusCallable',
  'corpTaxBook:getCorpTaxBookFeederViewAccessCallable',
  'corpTaxBook:requestCorpTaxBookFeederRateCallable',
  'corpTaxBook:setCorpTaxBookFeederPayeeCallable',
  'corpTaxBook:dismissCorpTaxBookFeederHistoryCallable',
  'corpTaxBook:setCorpTaxBookFeederRateCallable',
  'corpTaxBook:setCorpTaxBookFeederModeCallable',
  'corpTaxBook:setCorpTaxBookRefineryLabelCallable',
  'corpTaxBook:setCorpTaxBookOwnRefineryLabelCallable',
  'corpTaxBook:setCorpTaxBookRefineryArchiveCallable',
  'corpTaxBook:learnCorpTaxBookRefinerySystemsCallable',
  'corpTaxBook:setCorpTaxBookFeederPayeeFromBookCallable',
  'corpTaxBook:startCorpTaxBookFeederRemovalCallable',
  'corpTaxBook:recordCorpTaxBookFeederRemovalSentCallable',
  'corpTaxBook:markCorpTaxBookFeederStaleMailSentCallable',
  'corpTaxBook:cancelCorpTaxBookFeederRemovalCallable',
  'corpTaxBook:getCorpTaxBookRemovalLinkCallable',
  'corpTaxBook:forceCorpTaxBookRemovalCallable',
  'corpTaxBook:recordCorpTaxBookFeederPayoutCallable',
  'corpTaxBook:markCorpTaxBookFeederPayoutCallable',
  'corpTaxBook:reconcileCorpTaxBookFeederPayoutsCallable',
  'corpTaxBook:disputeCorpTaxBookFeederPayoutCallable',
  'corpTaxBook:setCorpTaxBookFeederPopSharingCallable',
  'corpTaxBook:listSharedPopsCallable',
  'corpTaxBook:getCorpTaxBookPopSharingCommunitiesCallable',
  'corpTaxBook:listCorpTaxBookFeederInvitesCallable',
  'corpTaxBook:revokeCorpTaxBookSyncGrantCallable',
  'corpTaxBook:verifyCorpOfficerCallable',
  'corpTaxBook:turnOnCorpTaxBookCallable',
  'corpTaxBook:deleteCorpTaxBookCallable',
  'corpTaxBook:reclaimCorpTaxBookCallable',
  'corpTaxBook:syncCorpTaxBookCallable',
  'corpTaxBook:editCorpTaxBookCallable',
  'corpTaxBook:dismissGroupingAnswer',
  'corpTaxBook:verifySrpOfficerCallable',
  'corpTaxBook:getSrpStatusCallable',
  'corpTaxBook:fileSrpClaimCallable',
  'corpTaxBook:previewSrpDoctrineCheckCallable',
  'corpTaxBook:getSrpClaimValuesCallable',
  'corpTaxBook:saveSrpDoctrineCallable',
  'corpTaxBook:deleteSrpDoctrineCallable',
  'corpTaxBook:listSrpDoctrineFitsCallable',
  'corpTaxBook:turnOnSrpCallable',
  'corpTaxBook:turnOffSrpCallable',
  'corpTaxBook:saveSrpSettingsCallable',
  'corpTaxBook:approveSrpClaimCallable',
  'corpTaxBook:approveSrpClaimsCallable',
  'corpTaxBook:rejectSrpClaimCallable',
  'corpTaxBook:changeSrpClaimAmountCallable',
  'corpTaxBook:markSrpClaimPaidCallable',
  'corpTaxBook:markSrpClaimsPaidCallable',
  'corpTaxBook:reclaimSrpCallable',
  'corpTaxBook:claimCorpTaxBookPaymentCallable',
  'corpTaxBook:declareCorpTaxBookPaymentCallable',
  'corpTaxBook:disputeCorpTaxBookConflictCallable',
  'corpTaxBook:withdrawCorpTaxBookDisputeCallable',
  'corpTaxBook:confirmCorpTaxBookGroupingCallable',
  'corpTaxBook:declineCorpTaxBookGroupingCallable',
  'corpTaxBook:listPendingCorpTaxBookGroupingsCallable',
  'corpTaxBook:readCorpTaxBookStatementCallable',
  'corpTaxBook:declineCorpTaxBookGroupingByTokenCallable',
  'corpTaxBook:stopCorpTaxBookRemindersCallable',
  'corpTaxBook:claimPlayerCharactersCallable',
  'corpTaxBook:unlinkPlayerCharacterCallable',
  'corpTaxBook:declineCorpTaxBookLinkCallable',
  'vetting:getVettingCorpCallable',
  'vetting:startVettingCallable',
  'vetting:addVettingCharacterCallable',
  'vetting:removeVettingCharacterCallable',
  'vetting:submitVettingCallable',
  'vetting:getVettingStatusCallable',
  'vetting:withdrawVettingCallable',
  'vetting:declineVettingCallable',
  'vetting:listMyVettingRequestsCallable',
  'vetting:getVettingOverviewCallable',
  'vetting:openVettingReviewCallable',
  'vetting:decideVettingReviewCallable',
  'vetting:requestVettingReviewCallable',
  'vetting:saveVettingSettingsCallable',
  'vetting:createVettingInviteCallable',
  'vetting:revokeVettingInviteCallable',
  'fleet:publishFleetOpCallable',
  'fleet:closeFleetOpCallable',
  'fleet:setFleetEntryCallable',
  'fleet:manageFleetEntryCallable',
  'fleet:uploadFleetAttendanceCallable',
  'fleet:listFleetOpsCallable',
  'fleet:readLinkFleetOpCallable',
  'fleet:purgeMyFleetOpsCallable',
  'fleet:fileFleetClaimCallable',
  'fleet:addFleetClaimCallable',
  'fleet:decideFleetClaimCallable',
];

const index = readFileSync(join(__dirname, 'index.ts'), 'utf8');
const HELPER_GROUP: Record<string, CallableGroup> = {
  communityAction: 'community',
  corpTaxBookAction: 'corpTaxBook',
  vettingAction: 'vetting',
};
const unused = () => {
  throw new Error('not called by this test');
};
const GROUP_MODULES = [
  alertsActions({
    alertGrantDeps: unused,
    verifyOptions: verifyOptionsFromEnv({ allowMissingClientId: true }),
  }),
  fleetActions({ verifyToken: unused, releaseGrant: unused }),
];
const registered = [
  ...[...index.matchAll(/^(communityAction|corpTaxBookAction|vettingAction)\(\s*'(\w+)'/gm)].map(
    (m) => `${HELPER_GROUP[m[1]]}:${m[2]}`
  ),
  ...GROUP_MODULES.flatMap((module) => module.actionNames.map((n) => `${module.group}:${n}`)),
];

describe('callable manifest', () => {
  it('keeps every wire name and its group', () => {
    const current = (Object.keys(CALLABLE_ACTIONS) as CallableGroup[]).flatMap((g) =>
      CALLABLE_ACTIONS[g].map((n) => `${g}:${n}`)
    );
    expect(WIRE_NAMES.filter((n) => !current.includes(n))).toEqual([]);
  });

  it('names each action in exactly one group', () => {
    const all = Object.values(CALLABLE_ACTIONS).flat();
    expect(new Set(all).size).toBe(all.length);
    expect(groupOf('registerDevice')).toBe('alerts');
    expect(groupOf('mintFirebaseToken')).toBeUndefined();
  });

  it('registers every manifest action once, through its own group helper or group module', () => {
    const declared = (Object.keys(CALLABLE_ACTIONS) as CallableGroup[]).flatMap((g) =>
      CALLABLE_ACTIONS[g].map((n) => `${g}:${n}`)
    );
    expect(new Set(registered).size).toBe(registered.length);
    expect([...registered].sort()).toEqual([...declared].sort());
  });

  it('keeps the actions of a group module out of index.ts', () => {
    expect(index).not.toMatch(/\b(alertsAction|fleetAction)\(/);
  });

  it('deploys no per-name community, Corp Tax Book, SRP, vetting or alerts callable', () => {
    const loose = [
      ...index.matchAll(
        /^export const (\w*(?:Communit|CorpTaxBook|CorpOfficer|Srp|Vetting|Fleet)\w*Callable|registerDevice|saveAlertGrant|deleteAlertGrant) =/gm
      ),
    ];
    expect(loose.map((m) => m[1])).toEqual([]);
  });

  it('ROUTER_FUNCTIONS names the deployed router exports of index.ts, one per group', () => {
    const routers = [...index.matchAll(/^export const (\w+Call) = onCall/gm)].map((m) => m[1]);
    expect(Object.keys(ROUTER_FUNCTIONS).sort()).toEqual(Object.keys(CALLABLE_ACTIONS).sort());
    expect(routers.sort()).toEqual(Object.values(ROUTER_FUNCTIONS).sort());
  });
});
