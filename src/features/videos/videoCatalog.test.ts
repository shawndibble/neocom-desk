import { describe, expect, it } from 'vitest';
import en from '@/i18n/locales/en.json';
import {
  PAGE_VIDEOS,
  TOUR_VIDEOS,
  VIDEO_GROUPS,
  pageVideoFor,
  videoEmbedUrl,
} from './videoCatalog';

describe('videoEmbedUrl', () => {
  it('uses the no-cookie host and autoplays, since the press was the play', () => {
    expect(videoEmbedUrl('abc123')).toBe(
      'https://www.youtube-nocookie.com/embed/abc123?autoplay=1&rel=0&playsinline=1'
    );
  });

  it('starts at a chapter when given one', () => {
    expect(videoEmbedUrl('abc123', 85)).toBe(
      'https://www.youtube-nocookie.com/embed/abc123?autoplay=1&rel=0&playsinline=1&start=85'
    );
  });
});

describe('VIDEO_GROUPS', () => {
  it('lists the promo and every tour video exactly once', () => {
    const listed = VIDEO_GROUPS.flatMap((group) => [...group.videos]);
    expect([...listed].sort()).toEqual(['promo', ...Object.keys(TOUR_VIDEOS)].sort());
  });

  it('names and describes every listed video', () => {
    for (const id of VIDEO_GROUPS.flatMap((group) => [...group.videos])) {
      expect(en.videos.library[id].name).toBeTruthy();
      expect(en.videos.library[id].summary).toBeTruthy();
    }
  });
});

describe('pageVideoFor', () => {
  it.each([
    ['/ships', 'fittings'],
    ['/ships/fittings/edit', 'fittings'],
    ['/skills', 'skills'],
    ['/industry', 'industry'],
    ['/industry/logs', 'industry'],
    ['/planetary-industry/map', 'pi'],
    ['/assets/move', 'move'],
    ['/wallet/lp-store', 'lpStore'],
    ['/corp/moons/miners', 'moons'],
    ['/communities', 'communities'],
    ['/settings/notifications', 'notifications'],
    ['/communities/', 'communities'],
  ])('links %s to the %s chapter', (path, chapter) => {
    expect(pageVideoFor(path)?.chapter).toBe(chapter);
  });

  it.each(['/market', '/ships/tree', '/skills/trained', '/assets', '/wallet', '/settings', '/'])(
    'leaves %s without a video',
    (path) => {
      expect(pageVideoFor(path)).toBeUndefined();
    }
  );

  it('names every chapter it links to', () => {
    for (const entry of PAGE_VIDEOS) {
      expect(
        en.videos.page.chapters[entry.chapter as keyof typeof en.videos.page.chapters]
      ).toBeTruthy();
    }
  });
});
