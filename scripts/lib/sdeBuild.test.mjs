import { describe, it, expect } from 'vitest';
import { ccpSdeFromJsonl, fuzzworkDumpFromListing, sdeUpdateDecision } from './sdeBuild.mjs';

describe('fuzzworkDumpFromListing', () => {
  it("reads the dump's build-numbered name from the /dump/latest/ index", () => {
    const html = `<a href="csv/">csv/</a>
      <a href="sdeyaml_mysql_3607705_20261012_133001.sql.gz">x</a>
      <a href="eve_3607705_20261012_133001.db.gz">y</a>`;
    expect(fuzzworkDumpFromListing(html)).toEqual({
      dir: '3607705_20261012_133001',
      build: 3607705,
    });
  });

  it('throws when the index names no dump, or two different ones', () => {
    expect(() => fuzzworkDumpFromListing('<a href="csv/">csv/</a>')).toThrow(/no build-numbered/);
    expect(() =>
      fuzzworkDumpFromListing('eve_3607705_20261012_133001.db.gz eve_3586130_20261011_230457.db.gz')
    ).toThrow(/more than one/);
  });
});

const SDE_LINE = '{"_key": "sde", "buildNumber": 3607705, "releaseDate": "2026-10-12T11:08:38Z"}\n';
const ccp = { build: 3607705, release: '20261012T110838Z' };

describe('ccpSdeFromJsonl', () => {
  it("reads build and release id from the export's _sde.jsonl", () => {
    expect(ccpSdeFromJsonl(SDE_LINE)).toEqual(ccp);
  });

  it('throws when it has no build or no release date', () => {
    expect(() => ccpSdeFromJsonl('{"_key": "sde"}')).toThrow(/buildNumber/);
    expect(() => ccpSdeFromJsonl('{"_key": "sde", "buildNumber": 1}')).toThrow(/releaseDate/);
  });
});

describe('sdeUpdateDecision', () => {
  const baked = { build: 3586130, release: '20261011T100000Z' };

  it('updates when CCP and Fuzzwork agree on a build newer than the baked one', () => {
    expect(sdeUpdateDecision({ ccp, fuzzwork: 3607705, baked })).toEqual({
      update: true,
      allowMismatch: false,
      reason: 'build 3607705 release 20261012T110838Z replaces build 3586130',
    });
  });

  it('updates when nothing has been stamped yet', () => {
    expect(sdeUpdateDecision({ ccp, fuzzwork: 3607705, baked: null }).update).toBe(true);
  });

  it('updates on a new release of the baked build, and not on the same release', () => {
    const same = { build: 3607705, release: '20261012T090000Z' };
    expect(sdeUpdateDecision({ ccp, fuzzwork: 3607705, baked: same }).update).toBe(true);
    expect(
      sdeUpdateDecision({ ccp, fuzzwork: 3607705, baked: { ...same, release: ccp.release } })
    ).toMatchObject({ update: false, reason: expect.stringMatching(/already baked/) });
  });

  it('reads a stamp with no release as current for its build', () => {
    expect(
      sdeUpdateDecision({ ccp, fuzzwork: 3607705, baked: { build: 3607705, release: null } }).update
    ).toBe(false);
  });

  it('waits while Fuzzwork lags CCP', () => {
    expect(sdeUpdateDecision({ ccp, fuzzwork: 3586130, baked, ccpAgeDays: 1 })).toEqual({
      update: false,
      allowMismatch: false,
      reason: 'Fuzzwork is on 3586130, CCP on 3607705: waiting for them to agree',
    });
  });

  it('bakes from CCP, allowing the mismatch, once Fuzzwork has lagged over 3 days', () => {
    expect(sdeUpdateDecision({ ccp, fuzzwork: 3586130, baked, ccpAgeDays: 4 })).toMatchObject({
      update: true,
      allowMismatch: true,
    });
  });

  it('never acts on a lag when the baked release is current', () => {
    const current = { build: ccp.build, release: ccp.release };
    expect(
      sdeUpdateDecision({ ccp, fuzzwork: 3586130, baked: current, ccpAgeDays: 9 }).update
    ).toBe(false);
  });
});
