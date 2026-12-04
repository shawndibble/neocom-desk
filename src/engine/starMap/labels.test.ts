import { describe, expect, it } from 'vitest';
import {
  LABEL_HEIGHT,
  labelMarks,
  labelOrder,
  placeLabels,
  roomForNames,
  type LabelCandidate,
} from './labels';

const label = (id: number, x: number, y: number, strong = false, width = 40) => ({
  id,
  x,
  y,
  width,
  strong,
});

describe('placeLabels', () => {
  it('places every label that fits, skipping one that would overlap a placed one', () => {
    const placed = placeLabels([label(1, 0, 0), label(2, 10, 2), label(3, 0, 100)]);
    expect(placed.map((p) => p.id)).toEqual([1, 3]);
  });

  it('moves a clashing strong label down a line instead of dropping it', () => {
    const placed = placeLabels([label(1, 0, 0, true), label(2, 10, 2, true)]);
    expect(placed).toMatchObject([
      { id: 1, x: 0, y: 0 },
      { id: 2, x: 10, y: 2 + LABEL_HEIGHT - 1 },
    ]);
  });

  it('keeps labels far apart in separate grid cells and checks across cell edges', () => {
    const placed = placeLabels([label(1, 60, 0, false, 10), label(2, 65, 0, false, 10)]);
    expect(placed.map((p) => p.id)).toEqual([1]);
  });

  it('skips a label that would sit under a blocked box', () => {
    const blocked = [{ x: 100, y: -20, w: 50, h: 40 }];
    expect(placeLabels([label(1, 80, 0), label(2, 0, 0)], blocked).map((p) => p.id)).toEqual([2]);
  });

  it('falls back to the short width, marked short, when the full label fits nowhere', () => {
    const blocked = [{ x: 60, y: -30, w: 50, h: 60 }];
    const noted: LabelCandidate = { ...label(1, 0, 0, true, 100), shortWidth: 40 };
    expect(placeLabels([noted], blocked)).toMatchObject([{ id: 1, width: 40, short: true }]);
    expect(placeLabels([noted])).toMatchObject([{ id: 1, width: 100 }]);
    expect(placeLabels([noted])[0].short).toBeUndefined();
  });

  it('collides a tall label by its own height', () => {
    const tall = { ...label(1, 0, 0, false, 80), height: 26 };
    expect(placeLabels([tall, label(2, 10, 18)]).map((p) => p.id)).toEqual([1]);
    expect(placeLabels([label(1, 0, 0, false, 80), label(2, 10, 18)]).map((p) => p.id)).toEqual([
      1, 2,
    ]);
  });
});

describe('roomForNames', () => {
  it('allows names while the systems on screen leave enough area each', () => {
    expect(roomForNames(400, { width: 1440, height: 800 })).toBe(true);
    expect(roomForNames(2000, { width: 1440, height: 800 })).toBe(false);
  });
});

describe('labelOrder', () => {
  const rank = new Map([
    [5, 1],
    [2, 0],
  ]);
  const zoom = new Set([4, 5]);
  const visible = [1, 2, 3, 4, 5];

  it('names ranked systems first, then zoom systems, then the rest when there is room', () => {
    expect(labelOrder(visible, rank, zoom, true)).toEqual({ important: [2, 5], rest: [4, 1, 3] });
  });

  it('drops the rest, zoom systems included, when there is no room for names', () => {
    expect(labelOrder(visible, rank, zoom, false)).toEqual({ important: [2, 5], rest: [] });
  });
});

describe('labelMarks', () => {
  it('ranks the selection, then overlay names, then neighbours and hover, first rank wins', () => {
    const { rank } = labelMarks({
      selectedId: 1,
      neighbourIds: [2, 3],
      hoverId: 4,
      sources: [{ labelIds: [3, 1] }],
    });
    expect([...rank]).toEqual([
      [1, 0],
      [3, 1],
      [2, 2],
      [4, 2],
    ]);
  });

  it('keeps the widest gap per name and every note', () => {
    const { gap, notes } = labelMarks({
      selectedId: null,
      neighbourIds: [],
      hoverId: null,
      sources: [
        { labelIds: [7], labelGap: 4 },
        { labelIds: [7, 8], labelGap: 6, labelNotes: new Map([[8, 'Thera']]) },
      ],
    });
    expect([...gap]).toEqual([
      [7, 6],
      [8, 6],
    ]);
    expect(notes.get(8)).toBe('Thera');
  });

  it('adds a focus note only to the hovered and selected systems, after any label note', () => {
    const { notes } = labelMarks({
      selectedId: 2,
      neighbourIds: [],
      hoverId: 8,
      sources: [
        { labelIds: [8], labelNotes: new Map([[8, 'Thera']]) },
        {
          focusNotes: new Map([
            [2, 'safe spot'],
            [8, 'gate camp'],
            [9, 'unseen'],
          ]),
        },
      ],
    });
    expect([...notes]).toEqual([
      [8, 'Thera · gate camp'],
      [2, 'safe spot'],
    ]);
  });

  it('adds a focus note once when the hovered system is also selected', () => {
    const { notes } = labelMarks({
      selectedId: 2,
      neighbourIds: [],
      hoverId: 2,
      sources: [{ focusNotes: new Map([[2, 'safe spot']]) }],
    });
    expect(notes.get(2)).toBe('safe spot');
  });

  it('leaves ranks and gaps unchanged by focus notes', () => {
    const input = {
      selectedId: 1,
      neighbourIds: [2, 3],
      hoverId: 4,
      sources: [{ labelIds: [3], labelGap: 4 }],
    };
    const without = labelMarks(input);
    const withNotes = labelMarks({
      ...input,
      sources: [
        ...input.sources,
        {
          focusNotes: new Map([
            [4, 'camp'],
            [5, 'x'],
          ]),
        },
      ],
    });
    expect(withNotes.rank).toEqual(without.rank);
    expect(withNotes.gap).toEqual(without.gap);
  });
});

describe('placeLabels kinds', () => {
  it('hands back each placed candidate with its own fields', () => {
    const region = { ...label(10000002, 0, 0), kind: 'region' as const, text: 'THE FORGE' };
    expect(placeLabels([region])[0]).toMatchObject({ kind: 'region', text: 'THE FORGE' });
  });
});
