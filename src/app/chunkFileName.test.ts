import { describe, expect, it } from 'vitest';
import { chunkFileName } from './chunkFileName';

describe('chunkFileName', () => {
  it('keeps an ordinary chunk name', () => {
    expect(chunkFileName({ name: 'bookDocs' })).toBe('assets/bookDocs-[hash].js');
  });

  it('drops the word antivirus heuristics read as a crypto miner', () => {
    expect(chunkFileName({ name: 'minerRunningAccount' })).toBe(
      'assets/mnrRunningAccount-[hash].js'
    );
    expect(chunkFileName({ name: 'GroupMinersDialog' })).toBe('assets/GroupmnrsDialog-[hash].js');
  });
});
