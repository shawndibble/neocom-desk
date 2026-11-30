import { describe, expect, it } from 'vitest';
import en from '@/i18n/locales/en.json';
import {
  LOGIN_VIDEOS,
  PAGE_VIDEOS,
  TIP_VIDEOS,
  TOUR_VIDEOS,
  VIDEO_GROUPS,
  libraryVideo,
  pageVideosFor,
  videoEmbedUrl,
  videoTitleKey,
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
  it('lists the promo, every tour video and every quick tip exactly once', () => {
    const listed = VIDEO_GROUPS.flatMap((group) => [...group.videos]);
    expect([...listed].sort()).toEqual(
      ['promo', ...Object.keys(TOUR_VIDEOS), ...Object.keys(TIP_VIDEOS)].sort()
    );
  });

  it('puts the quick tips in a group of their own', () => {
    const tips = VIDEO_GROUPS.find((group) => group.id === 'tips');
    expect([...(tips?.videos ?? [])].sort()).toEqual(Object.keys(TIP_VIDEOS).sort());
  });

  it('names and describes every listed video', () => {
    for (const id of VIDEO_GROUPS.flatMap((group) => [...group.videos])) {
      expect(en.videos.library[id].name).toBeTruthy();
      expect(en.videos.library[id].summary).toBeTruthy();
    }
  });

  it('heads every group', () => {
    for (const group of VIDEO_GROUPS) {
      expect(en.videos.groups[group.id]).toBeTruthy();
    }
  });
});

describe('LOGIN_VIDEOS', () => {
  it('keeps the login list to the promo and the long walkthroughs', () => {
    expect([...LOGIN_VIDEOS].sort()).toEqual(['promo', ...Object.keys(TOUR_VIDEOS)].sort());
  });
});

describe('libraryVideo', () => {
  it('finds a quick tip by its id', () => {
    expect(libraryVideo('compareFits')).toBe(TIP_VIDEOS.compareFits);
  });

  it('titles a quick tip by its name', () => {
    expect(videoTitleKey('npcStandings')).toBe('videos.library.npcStandings.name');
  });
});

describe('pageVideosFor', () => {
  const chaptersAt = (path: string) => pageVideosFor(path).map((entry) => entry.chapter);

  it.each([
    ['/ships', ['fittings', 'improveFit']],
    ['/ships/fittings/edit', ['fittings', 'improveFit']],
    ['/ships/fittings/compare', ['compareFits']],
    ['/skills/plans', ['skills']],
    ['/skills/plans/abc', ['skills']],
    ['/industry', ['industry']],
    ['/industry/logs', ['industry']],
    ['/planetary-industry/map', ['pi']],
    ['/assets/move', ['move']],
    ['/wallet/lp-store', ['lpStore']],
    ['/corp/moons/miners', ['moons']],
    ['/communities', ['communities']],
    ['/settings/notifications', ['notifications']],
    ['/communities/', ['communities']],
    ['/market', ['nearestSeller']],
    ['/market/browser', ['nearestSeller']],
    ['/contacts/standings', ['npcStandings']],
    ['/clones', ['fastestClone']],
  ])('links %s to %j', (path, chapters) => {
    expect(chaptersAt(path)).toEqual(chapters);
  });

  it.each([
    '/market/orders',
    '/market/appraisal',
    '/ships/tree',
    '/skills/trained',
    '/assets',
    '/wallet',
    '/contacts',
    '/settings',
    '/',
  ])('leaves %s without a video', (path) => {
    expect(pageVideosFor(path)).toEqual([]);
  });

  it('starts the planetary industry video at its beginning', () => {
    expect(pageVideosFor('/planetary-industry/colonies')[0]?.start).toBe(0);
  });

  it('starts every quick tip at its beginning', () => {
    const tips = PAGE_VIDEOS.flatMap((page) => page.videos).filter(
      (entry) => entry.video in TIP_VIDEOS
    );
    expect(tips.length).toBeGreaterThan(0);
    for (const entry of tips) expect(entry.start).toBe(0);
  });

  it('names every chapter it links to', () => {
    for (const entry of PAGE_VIDEOS.flatMap((page) => page.videos)) {
      expect(en.videos.page.chapters[entry.chapter]).toBeTruthy();
    }
  });
});
