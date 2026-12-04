import { describe, expect, it } from 'vitest';
import { CERTIFICATE_PARAMS } from './certificatesUrl';

const grades = CERTIFICATE_PARAMS['certs.grades'];
const sort = CERTIFICATE_PARAMS['certs.sort'];
const group = CERTIFICATE_PARAMS['certs.group'];

describe('certificate URL params', () => {
  it('defaults give a clean URL', () => {
    expect(grades.serialize(grades.parse(null))).toBeNull();
    expect(sort.serialize(sort.parse(null))).toBeNull();
    expect(group.serialize(group.parse(null))).toBeNull();
  });

  it('round-trips a grade subset as numbers', () => {
    const raw = grades.serialize(new Set([0, 3]));
    expect(raw).toBe('0,3');
    expect([...grades.parse(raw)]).toEqual([0, 3]);
  });

  it('round-trips an empty grade set', () => {
    expect(grades.parse(grades.serialize(new Set()))).toEqual(new Set());
  });

  it('falls back on unknown grade or sort values', () => {
    expect(grades.parse('0,9').size).toBe(6);
    expect(sort.parse('bogus')).toBe('grade');
  });

  it('keeps a valid sort and group', () => {
    expect(sort.parse('time')).toBe('time');
    expect(group.parse('Gunnery')).toBe('Gunnery');
  });
});
