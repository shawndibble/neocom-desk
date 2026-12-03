import { describe, expect, it } from 'vitest';
import { characterIdFromAccessToken, emulatorPorts, mintFirebaseToken } from './firebase';

const jwt = (payload: object) =>
  `h.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.s`;
const decode = (token: string) =>
  JSON.parse(Buffer.from(token.split('.')[1]!, 'base64url').toString('utf8')) as Record<
    string,
    unknown
  >;

describe('emulatorPorts', () => {
  it('defaults to the video ports', () => {
    expect(emulatorPorts({})).toEqual({ firestore: '8191', auth: '9191' });
  });

  it('reads overrides so two captures can run side by side', () => {
    expect(emulatorPorts({ VIDEO_FIRESTORE_PORT: '8192', VIDEO_AUTH_PORT: '9192' })).toEqual({
      firestore: '8192',
      auth: '9192',
    });
  });
});

describe('characterIdFromAccessToken', () => {
  it('takes the character id off the SSO subject', () => {
    expect(characterIdFromAccessToken(jwt({ sub: 'CHARACTER:EVE:90000021' }), 1)).toBe(90_000_021);
  });

  it('falls back when the token has no usable subject', () => {
    expect(characterIdFromAccessToken('', 7)).toBe(7);
    expect(characterIdFromAccessToken(jwt({ sub: 'nope' }), 7)).toBe(7);
  });
});

describe('mintFirebaseToken', () => {
  it('signs an emulator token carrying uid and ownerHash', () => {
    const { token, uid, ownerHash } = mintFirebaseToken(90_000_021, 'WORLD-RHEA', 1_000);
    expect(uid).toBe('char:90000021');
    expect(ownerHash).toBe('WORLD-RHEA');
    expect(decode(token)).toMatchObject({
      uid,
      iat: 1_000,
      exp: 4_600,
      claims: { ownerHash: 'WORLD-RHEA' },
    });
    expect(token.endsWith('.')).toBe(true);
  });
});
