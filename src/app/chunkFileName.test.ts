import { describe, expect, it } from 'vitest';
import { antivirusFlaggedUrls, chunkFileName } from './chunkFileName';

describe('chunkFileName', () => {
  it('keeps an ordinary chunk name', () => {
    expect(chunkFileName({ name: 'bookDocs' })).toBe('assets/bookDocs-[hash].js');
  });

  it('replaces the word antivirus heuristics read as a crypto miner with mnr', () => {
    expect(chunkFileName({ name: 'minerRunningAccount' })).toBe(
      'assets/mnrRunningAccount-[hash].js'
    );
    expect(chunkFileName({ name: 'GroupMinersDialog' })).toBe('assets/GroupmnrsDialog-[hash].js');
  });
});

describe('antivirusFlaggedUrls', () => {
  it('passes a bundle whose files and import map are clean', () => {
    expect(
      antivirusFlaggedUrls(['assets/mnrRunningAccount-a.js'], {
        '/assets/mnrRunningAccount-S.js': '/assets/mnrRunningAccount-a.js',
      })
    ).toEqual([]);
  });

  it('lists a flagged file name and a flagged import map key once each', () => {
    expect(
      antivirusFlaggedUrls(['assets/Miners-a.js', 'assets/bookDocs-b.js'], {
        '/assets/minerRunningAccount-S.js': '/assets/mnrRunningAccount-a.js',
        '/assets/Miners-S.js': 'assets/Miners-a.js',
      })
    ).toEqual(['assets/Miners-a.js', '/assets/minerRunningAccount-S.js', '/assets/Miners-S.js']);
  });
});
