import { uidForCharacter } from '../../../../src/sync/uid';

export interface EmulatorPorts {
  firestore: string;
  auth: string;
}

export const emulatorPorts = (env: Record<string, string | undefined>): EmulatorPorts => ({
  firestore: env.VIDEO_FIRESTORE_PORT ?? '8191',
  auth: env.VIDEO_AUTH_PORT ?? '9191',
});

export const b64 = (value: unknown): string =>
  Buffer.from(JSON.stringify(value)).toString('base64url');

export const characterIdFromAccessToken = (accessToken: string, fallback: number): number => {
  const payload = JSON.parse(
    Buffer.from(accessToken.split('.')[1] ?? 'e30', 'base64url').toString('utf8')
  ) as { sub?: string };
  const id = /(\d+)$/.exec(payload.sub ?? '')?.[1];
  return id ? Number(id) : fallback;
};

export const mintFirebaseToken = (characterId: number, ownerHash: string, nowSeconds: number) => {
  const uid = uidForCharacter(characterId);
  const token = `${b64({ alg: 'none', typ: 'JWT' })}.${b64({
    iss: 'firebase-auth-emulator@example.com',
    sub: 'firebase-auth-emulator@example.com',
    aud: 'https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit',
    iat: nowSeconds,
    exp: nowSeconds + 3600,
    uid,
    claims: { ownerHash },
  })}.`;
  return { token, uid, ownerHash };
};
