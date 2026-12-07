import { describe, expect, it } from 'vitest';
import { helpVideoGroups, parseHelpVideoFeed } from './helpVideoFeed';
import { TIP_VIDEOS, TOUR_VIDEOS, VIDEO_GROUPS } from './videoCatalog';

const t = (key: string) => `t(${key})`;

const video = (youtubeId: string, extra: Record<string, unknown> = {}) => ({
  youtubeId,
  title: `YouTube ${youtubeId}`,
  name: null,
  summary: null,
  duration: '1:00',
  ...extra,
});

describe('parseHelpVideoFeed', () => {
  it('keeps well-formed sections and drops broken entries', () => {
    expect(
      parseHelpVideoFeed({
        sections: [
          { title: 'Fly', videos: [video('a'), { youtubeId: 'b' }] },
          { title: 'Empty', videos: [] },
          { videos: [video('c')] },
        ],
      })
    ).toEqual({ sections: [{ title: 'Fly', videos: [video('a')] }] });
  });

  it.each([null, 'x', {}, { sections: [] }, { sections: [{ title: 'Fly', videos: [] }] }])(
    'reads %j as no feed',
    (body) => {
      expect(parseHelpVideoFeed(body)).toBeNull();
    }
  );
});

describe('helpVideoGroups', () => {
  it('falls back to the curated groups without a feed', () => {
    const groups = helpVideoGroups(null, t);
    expect(groups.map((group) => group.title)).toEqual(
      VIDEO_GROUPS.map((group) => `t(videos.groups.${group.id})`)
    );
    expect(groups[0].videos[0]).toMatchObject({ name: 't(videos.library.promo.name)' });
  });

  it('names a video by its App name line, then its curated name, then its YouTube title', () => {
    const [group] = helpVideoGroups(
      {
        sections: [
          {
            title: 'Fly',
            videos: [
              video('a', { name: 'Short name', summary: 'Summary' }),
              video(TOUR_VIDEOS.skills.youtubeId),
              video(TIP_VIDEOS.starMap.youtubeId),
              video('c'),
            ],
          },
        ],
      },
      t
    );
    expect(group.title).toBe('Fly');
    expect(group.videos.map(({ name, summary }) => ({ name, summary }))).toEqual([
      { name: 'Short name', summary: 'Summary' },
      { name: 't(videos.library.skills.name)', summary: 't(videos.library.skills.summary)' },
      { name: 't(videos.library.starMap.name)', summary: 't(videos.library.starMap.summary)' },
      { name: 'YouTube c', summary: null },
    ]);
  });
});
