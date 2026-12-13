import { describe, expect, it } from 'vitest';
import type { KillItemGroup, KillItemLine } from '@/engine/losses/killItems';
import type { DoctrineCheckRecord } from '../srpTypes';
import { doctrineMarks, offDoctrineCount } from './killmailFit';

const line = (typeId: number, quantity = 1, charge?: KillItemLine): KillItemLine => ({
  typeId,
  quantity,
  dropped: 0,
  ...(charge && { charge }),
});

const off = (extraModules: number[], extraRigs: number[] = []): DoctrineCheckRecord => ({
  status: 'off-doctrine',
  diff: { missingModules: [], extraModules, missingRigs: [], extraRigs },
});

const launcher = line(1, 3, line(100, 3));
const spare = line(1, 1);
const rig = line(4, 2);
const drone = line(9, 5);
const cargo = line(8, 100);
const GROUPS: KillItemGroup[] = [
  { key: 'high', lines: [launcher, spare] },
  { key: 'rig', lines: [rig] },
  { key: 'drones', lines: [drone] },
  { key: 'cargo', lines: [cargo] },
];

describe('doctrineMarks', () => {
  it('marks nothing without a doctrine check', () => {
    expect(doctrineMarks(GROUPS, undefined).size).toBe(0);
    expect(doctrineMarks(GROUPS, { status: 'not-checked' }).size).toBe(0);
  });

  it('marks fitted modules and rigs only, never charges, drones or cargo', () => {
    const marks = doctrineMarks(GROUPS, { status: 'matched' } as DoctrineCheckRecord);
    expect([...marks]).toEqual([
      [launcher, 0],
      [spare, 0],
      [rig, 0],
    ]);
  });

  it('never marks a charge listed on its own line', () => {
    const loose: KillItemLine = { ...line(100, 20), isCharge: true };
    const marks = doctrineMarks([{ key: 'high', lines: [loose] }], {
      status: 'matched',
    } as DoctrineCheckRecord);
    expect(marks.has(loose)).toBe(false);
  });

  it('spends each extra module once, across lines of the same type', () => {
    const marks = doctrineMarks(GROUPS, off([1, 1, 1, 1], [4]));
    expect(marks.get(launcher)).toBe(3);
    expect(marks.get(spare)).toBe(1);
    expect(marks.get(rig)).toBe(1);
    expect(doctrineMarks(GROUPS, off([1])).get(spare)).toBe(0);
  });
});

describe('offDoctrineCount', () => {
  it('counts extra modules and rigs', () => {
    expect(offDoctrineCount(off([1, 2], [3]))).toBe(3);
    expect(offDoctrineCount({ status: 'not-checked' })).toBe(0);
  });
});
