import { getMessaging } from 'firebase-admin/messaging';
import { warn as logWarn } from 'firebase-functions/logger';
import { signedInCharacter, type Caller } from './actorAuth.js';
import { firestoreAlertGrantStore } from './alertGrantStore.js';
import { defineActionGroup } from './callableRouter.js';
import { esiIdentityReader } from './corpTaxBookEsi.js';
import { firestore } from './firestore.js';
import { parseDecideClaimInput, parseFileFleetClaimInput } from './fleetClaims.js';
import {
  addFleetClaim,
  decideFleetClaim,
  fileFleetClaim,
  type FleetClaimDeps,
} from './fleetClaimsStore.js';
import {
  parseAttendanceUpload,
  parseCloseInput,
  parseListInput,
  parseManageEntryInput,
  parsePublishInput,
  parseReadInput,
  parseSetEntryInput,
} from './fleetOps.js';
import { esiCharacterNames, liveOfficerCheck } from './fleetOpsEsi.js';
import {
  closeFleetOp,
  listFleetOps,
  manageFleetEntry,
  publishFleetOp,
  purgeOwnFleetOps,
  readLinkFleetOp,
  setFleetEntry,
  uploadFleetAttendance,
  type FleetDeps,
  type FleetViewer,
} from './fleetOpsStore.js';
import { getFleetTracking, startFleetTracking, stopFleetTracking } from './fleetTrackingStore.js';
import { esiAffiliations } from './sharedPopsEsi.js';
import { srpKillmailSource } from './srpKillmailEsi.js';
import { uidForCharacter, type EveTokenClaims } from './verifyEveToken.js';

export interface FleetActionsDeps {
  verifyToken: (accessToken: string) => Promise<EveTokenClaims>;
  releaseGrant: (characterId: number) => Promise<unknown>;
}

async function fleetViewers(
  caller: Caller,
  accessTokens: readonly string[],
  verifyToken: FleetActionsDeps['verifyToken']
): Promise<FleetViewer[]> {
  const own = { ...caller, characterId: signedInCharacter(caller) };
  const viewers = new Map<number, FleetViewer>([[own.characterId, own]]);
  const verified = await Promise.allSettled(
    accessTokens.map(async (accessToken) => ({
      accessToken,
      claims: await verifyToken(accessToken),
    }))
  );
  for (const result of verified) {
    if (result.status !== 'fulfilled') continue;
    const { claims, accessToken } = result.value;
    if (claims.characterId === own.characterId && claims.ownerHash !== caller.ownerHash) continue;
    viewers.set(claims.characterId, {
      uid: uidForCharacter(claims.characterId),
      characterId: claims.characterId,
      ownerHash: claims.ownerHash,
      accessToken,
      claims,
    });
  }
  return [...viewers.values()];
}

export function fleetActions({ verifyToken, releaseGrant }: FleetActionsDeps) {
  const affiliations = esiAffiliations();
  const characterNames = esiCharacterNames();
  const isOfficer = liveOfficerCheck(esiIdentityReader());
  const fleetDeps = (): FleetDeps => ({
    db: firestore(),
    now: () => Date.now(),
    affiliations,
    characterNames,
    isOfficer,
  });
  const fleetClaimDeps = (): FleetClaimDeps => ({
    ...fleetDeps(),
    killmails: srpKillmailSource(),
    push: getMessaging(),
    log: logWarn,
  });

  return defineActionGroup('fleet', {
    versioned: false,
    actions: {
      fileFleetClaimCallable: {
        auth: 'signedIn',
        run: ({ caller, data }) =>
          fileFleetClaim(fleetClaimDeps(), caller, parseFileFleetClaimInput(data)),
      },
      addFleetClaimCallable: {
        auth: 'signedIn',
        run: ({ caller, data }) =>
          addFleetClaim(fleetClaimDeps(), caller, parseFileFleetClaimInput(data)),
      },
      decideFleetClaimCallable: {
        auth: 'signedIn',
        run: ({ caller, data }) =>
          decideFleetClaim(fleetClaimDeps(), caller, parseDecideClaimInput(data)),
      },
      publishFleetOpCallable: {
        auth: 'signedIn',
        run: ({ caller, data }) => publishFleetOp(fleetDeps(), caller, parsePublishInput(data)),
      },
      closeFleetOpCallable: {
        auth: 'signedIn',
        run: ({ caller, data }) => closeFleetOp(fleetDeps(), caller, parseCloseInput(data)),
      },
      setFleetEntryCallable: {
        auth: 'signedIn',
        run: ({ caller, data }) => setFleetEntry(fleetDeps(), caller, parseSetEntryInput(data)),
      },
      manageFleetEntryCallable: {
        auth: 'signedIn',
        run: ({ caller, data }) =>
          manageFleetEntry(fleetDeps(), caller, parseManageEntryInput(data)),
      },
      uploadFleetAttendanceCallable: {
        auth: 'signedIn',
        run: ({ caller, data }) =>
          uploadFleetAttendance(fleetDeps(), caller, parseAttendanceUpload(data)),
      },
      listFleetOpsCallable: {
        auth: 'signedIn',
        run: async ({ caller, data }) => {
          const { accessTokens, have } = parseListInput(data);
          return listFleetOps(
            fleetDeps(),
            await fleetViewers(caller, accessTokens, verifyToken),
            have
          );
        },
      },
      readLinkFleetOpCallable: {
        auth: 'optional',
        run: ({ caller, data }) => readLinkFleetOp(fleetDeps(), caller, parseReadInput(data).opId),
      },
      startFleetTrackingCallable: {
        auth: 'signedIn',
        run: ({ caller, data }) =>
          startFleetTracking(
            {
              db: firestore(),
              now: () => Date.now(),
              grants: firestoreAlertGrantStore(firestore()),
            },
            caller,
            parseReadInput(data)
          ),
      },
      stopFleetTrackingCallable: {
        auth: 'signedIn',
        run: ({ caller, data }) =>
          stopFleetTracking(firestore(), caller, parseReadInput(data), releaseGrant),
      },
      getFleetTrackingCallable: {
        auth: 'signedIn',
        run: ({ caller, data }) => getFleetTracking(firestore(), caller, parseReadInput(data)),
      },
      purgeMyFleetOpsCallable: {
        auth: 'signedIn',
        run: async ({ caller: { uid, ownerHash } }) => ({
          removed: await purgeOwnFleetOps(firestore(), uid, Date.now(), ownerHash),
        }),
      },
    },
  });
}
