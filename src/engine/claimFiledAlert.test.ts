import { describe, expect, it } from 'vitest';
import { claimFiledPathOfKey, type ClaimFiledFire } from './claimFiledAlert';
import { occurrenceKey } from './occurrenceKey';

const srp: ClaimFiledFire = {
  eventId: 'claimFiled',
  characterId: 2,
  kind: 'srp',
  killmailId: 1001,
  pilotName: 'Pilot 5',
  filedAt: 5000,
  corporationId: 98000001,
};

const loss: ClaimFiledFire = {
  eventId: 'claimFiled',
  characterId: 1,
  kind: 'loss',
  killmailId: 42,
  pilotName: 'Pilot 2',
  filedAt: 6000,
  opId: '0f8fad5b-d9cb-469f-a165-70867728950e',
  opName: 'Open roam',
};

describe('claimFiledPathOfKey', () => {
  it('opens an SRP Claim in the officer queue', () => {
    expect(claimFiledPathOfKey(occurrenceKey(srp, 0))).toBe('/corp/srp?claim=1001');
  });

  it('opens a Loss Claim on its Fleet Op’s Summary tab', () => {
    expect(claimFiledPathOfKey(occurrenceKey(loss, 0))).toBe(
      '/fleets/0f8fad5b-d9cb-469f-a165-70867728950e?tab=summary'
    );
  });

  it('gives up on a key it cannot read', () => {
    expect(claimFiledPathOfKey('2:claimFiled')).toBeUndefined();
    expect(claimFiledPathOfKey('2:claimFiled:srp:1:abc:5')).toBeUndefined();
    expect(claimFiledPathOfKey('1:claimFiled:loss::42:6')).toBeUndefined();
  });
});
