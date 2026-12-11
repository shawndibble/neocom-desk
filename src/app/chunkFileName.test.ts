import { describe, expect, it } from 'vitest';
import { antivirusFlaggedCode, antivirusFlaggedUrls, chunkFileName } from './chunkFileName';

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

describe('antivirusFlaggedCode', () => {
  it('lists a chunk with an unquoted miner key holding an array', () => {
    expect(
      antivirusFlaggedCode({
        'assets/a.js': { code: 'var S={feeder:[`f`],miner:[`minerId`,`string`]}' },
        'assets/b.js': { code: 'var S=new Map([[`miner`,[`minerId`]]])' },
        'assets/c.js': { code: 'f({miner:e,minerId:t,miner:{a:1}})' },
        'assets/d.css': {},
      })
    ).toEqual(['assets/a.js']);
  });
});
