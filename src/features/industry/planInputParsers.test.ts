import { describe, expect, it } from 'vitest';
import {
  parseMaterialPricePct,
  parseOrKeep,
  parseSpreadJobs,
  parseTaxPct,
} from './planInputParsers';

describe('parseOrKeep', () => {
  it('keeps current on blank or garbage input', () => {
    expect(parseOrKeep(5, '', (n) => n)).toBe(5);
    expect(parseOrKeep(5, 'abc', (n) => n)).toBe(5);
  });

  it('transforms a parsed number', () => {
    expect(parseOrKeep(5, '1,200', (n) => n * 2)).toBe(2400);
  });
});

describe('parseTaxPct', () => {
  it('reads a decimal comma', () => {
    expect(parseTaxPct(0, '2,5')).toBe(2.5);
  });

  it('clamps to 0-100', () => {
    expect(parseTaxPct(0, '250')).toBe(100);
  });

  it('keeps current on blank input', () => {
    expect(parseTaxPct(3, '')).toBe(3);
  });
});

describe('parseMaterialPricePct', () => {
  it('reads a percent, with or without the sign', () => {
    expect(parseMaterialPricePct(undefined, '90')).toBe(90);
    expect(parseMaterialPricePct(undefined, '92,5%')).toBe(92.5);
  });

  it('clears on blank or 100', () => {
    expect(parseMaterialPricePct(90, '')).toBeUndefined();
    expect(parseMaterialPricePct(90, '100')).toBeUndefined();
  });

  it('keeps the current value on nonsense', () => {
    expect(parseMaterialPricePct(90, 'abc')).toBe(90);
    expect(parseMaterialPricePct(90, '0')).toBe(90);
    expect(parseMaterialPricePct(90, '5000')).toBe(90);
  });
});

describe('parseSpreadJobs', () => {
  it('reads a whole number of jobs and clears on blank or one', () => {
    expect(parseSpreadJobs(undefined, '5')).toBe(5);
    expect(parseSpreadJobs(5, '')).toBeUndefined();
    expect(parseSpreadJobs(5, '1')).toBeUndefined();
  });

  it('keeps the current value on a fraction or nonsense', () => {
    expect(parseSpreadJobs(5, '2.5')).toBe(5);
    expect(parseSpreadJobs(5, 'x')).toBe(5);
  });
});
