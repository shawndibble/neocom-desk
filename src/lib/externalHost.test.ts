import { describe, expect, it } from 'vitest';
import { knownHostOf } from './externalHost';

describe('knownHostOf', () => {
  it.each([
    ['https://zkillboard.com/character/9/', 'zkillboard.com'],
    ['https://www.youtube.com/watch?v=x', 'youtube.com'],
    ['https://wiki.eveuniversity.org/Mining', 'eveuniversity.org'],
  ])('keeps the host of an app link %s', (href, host) => {
    expect(knownHostOf(href)).toBe(host);
  });

  it.each([
    'https://pastebin.example/abc',
    'https://my-corp.example.org',
    'mailto:pilot@example.org',
    'javascript:void(0)',
    'not a url',
  ])('reports %s as other, so a third-party host never leaves', (href) => {
    expect(knownHostOf(href)).toBe('other');
  });
});
