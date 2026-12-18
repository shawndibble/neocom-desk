import { describe, expect, it } from 'vitest';
import { lossClaimFiledFire, srpClaimFiledFires } from './claimFiledAlert.js';
import { OFFICER_NOTIFY_MAX, OFFICER_NOTIFY_RECENT_DAYS } from './officerNotify.js';
import { buildServerEventPush } from './serverEvents.js';
import { DAY_MS } from './timeConstants.js';

const NOW = Date.parse('2026-12-18T12:00:00Z');
const CORP = 98000001;
const claim = { killmailId: 1001, characterId: 5, pilotName: 'Pilot 5', filedAt: NOW };
const officer = (characterId: number, canEdit: boolean, daysAgo = 1) => ({
  characterId,
  canEdit,
  checkedAt: NOW - daysAgo * DAY_MS,
});

describe('srpClaimFiledFires', () => {
  it('tells recent editors, newest first, never the filer or a viewer', () => {
    const fires = srpClaimFiledFires(
      [
        officer(2, true, 3),
        officer(3, true, 1),
        officer(4, false),
        officer(5, true),
        officer(6, true, OFFICER_NOTIFY_RECENT_DAYS),
        'junk',
      ],
      CORP,
      claim,
      NOW
    );
    expect(fires.map((f) => f.characterId)).toEqual([3, 2]);
    expect(fires[0]).toEqual({
      eventId: 'claimFiled',
      characterId: 3,
      kind: 'srp',
      killmailId: 1001,
      pilotName: 'Pilot 5',
      filedAt: NOW,
      corporationId: CORP,
    });
  });

  it('tells at most the cap', () => {
    const many = Array.from({ length: OFFICER_NOTIFY_MAX + 5 }, (_, i) => officer(100 + i, true));
    expect(srpClaimFiledFires(many, CORP, claim, NOW)).toHaveLength(OFFICER_NOTIFY_MAX);
  });
});

describe('lossClaimFiledFire', () => {
  const op = { id: 'op-1', name: 'Open roam', creatorId: 1 };

  it('tells the op’s creator', () => {
    expect(lossClaimFiledFire(op, claim)).toEqual({
      eventId: 'claimFiled',
      characterId: 1,
      kind: 'loss',
      killmailId: 1001,
      pilotName: 'Pilot 5',
      filedAt: NOW,
      opId: 'op-1',
      opName: 'Open roam',
    });
  });

  it('stays quiet when the creator filed their own loss', () => {
    expect(lossClaimFiledFire({ ...op, creatorId: 5 }, claim)).toBeNull();
  });
});

describe('claimFiled push', () => {
  it('carries readable floor copy for each kind', () => {
    const [srp] = srpClaimFiledFires([officer(2, true)], CORP, claim, NOW);
    expect(buildServerEventPush(srp, NOW)).toMatchObject({
      title: 'New SRP Claim',
      body: 'Pilot 5 filed an SRP Claim for review.',
      occurrenceKey: `2:claimFiled:srp:${CORP}:1001:${NOW}`,
    });
    const loss = lossClaimFiledFire({ id: 'op-1', name: 'Open roam', creatorId: 1 }, claim)!;
    expect(buildServerEventPush(loss, NOW)).toMatchObject({
      title: 'New Loss Claim',
      body: 'Pilot 5 filed a Loss Claim on Open roam.',
      occurrenceKey: `1:claimFiled:loss:op-1:1001:${NOW}`,
    });
  });
});
