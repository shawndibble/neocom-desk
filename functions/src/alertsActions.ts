import { HttpsError } from 'firebase-functions/v2/https';
import { error as logError } from 'firebase-functions/logger';
import { signedInCharacter } from './actorAuth.js';
import {
  AlertGrantError,
  deleteAlertGrant as deleteAlertGrantFor,
  grantCoversMail,
  grantCoversNearby,
  parseSaveAlertGrantInput,
  saveAlertGrant as saveAlertGrantFor,
  type AlertGrantDeps,
} from './alertGrant.js';
import { defineActionGroup } from './callableRouter.js';
import { firestore } from './firestore.js';
import { writeDeviceRegistration } from './projectionStore.js';
import { buildDeviceRegistration, parseRegisterDeviceInput } from './registerDevice.js';
import type { VerifyOptions } from './verifyEveToken.js';

export interface AlertsActionsDeps {
  alertGrantDeps: () => AlertGrantDeps;
  verifyOptions: VerifyOptions;
}

function alertGrantHttpsError(err: unknown): never {
  if (err instanceof AlertGrantError) throw new HttpsError(err.code, err.message);
  logError('Alerts Grant call failed', { error: err instanceof Error ? err.name : 'unknown' });
  throw new HttpsError('internal', 'Alerts Grant call failed');
}

export function alertsActions({ alertGrantDeps, verifyOptions }: AlertsActionsDeps) {
  return defineActionGroup('alerts', {
    versioned: true,
    actions: {
      registerDevice: {
        auth: 'public',
        run: async ({ data }) => {
          let input;
          try {
            input = parseRegisterDeviceInput(data);
          } catch (err) {
            throw new HttpsError(
              'invalid-argument',
              err instanceof Error ? err.message : 'Invalid request body'
            );
          }

          const {
            registration,
            rejected,
            projections,
            eveTypesByCharacter,
            serverEventsByCharacter,
            serverInputsByCharacter,
          } = await buildDeviceRegistration(input, verifyOptions, logError);

          if (registration.characterIds.length === 0) {
            throw new HttpsError('unauthenticated', 'No character access token could be verified');
          }

          await writeDeviceRegistration(firestore(), {
            deviceId: input.deviceId,
            fcmToken: registration.fcmToken,
            characterIds: registration.characterIds,
            projections,
            eveTypesByCharacter,
            serverEventsByCharacter,
            serverInputsByCharacter,
            routeRules: input.routeRules,
            quietHours: input.quietHours,
          });

          const { store } = alertGrantDeps();
          const seenTypes: Record<string, string[]> = {};
          let nearbyGrants: number[] | undefined = [];
          const mailGrants: number[] = [];
          try {
            const grants = await store.getMany(registration.characterIds);
            for (const characterId of registration.characterIds) {
              const grant = grants.get(characterId);
              seenTypes[String(characterId)] = grant?.seenTypes ?? [];
              if (grant?.status === 'active' && grantCoversNearby(grant))
                nearbyGrants?.push(characterId);
              if (grant?.status === 'active' && grantCoversMail(grant))
                mailGrants.push(characterId);
            }
          } catch (err) {
            nearbyGrants = undefined;
            logError('Device registration: seenTypes read failed', {
              characterIds: registration.characterIds,
              error: String(err),
            });
          }

          return {
            deviceId: input.deviceId,
            registered: registration.characterIds,
            rejected,
            seenTypes,
            ...(nearbyGrants ? { nearbyGrants, mailGrants } : {}),
          };
        },
      },
      saveAlertGrant: {
        auth: 'public',
        run: async ({ data }) => {
          try {
            return await saveAlertGrantFor(alertGrantDeps(), parseSaveAlertGrantInput(data));
          } catch (err) {
            return alertGrantHttpsError(err);
          }
        },
      },
      deleteAlertGrant: {
        auth: 'signedIn',
        run: async ({ caller }) => {
          const characterId = signedInCharacter(caller);
          try {
            return await deleteAlertGrantFor(alertGrantDeps(), characterId);
          } catch (err) {
            return alertGrantHttpsError(err);
          }
        },
      },
    },
  });
}
