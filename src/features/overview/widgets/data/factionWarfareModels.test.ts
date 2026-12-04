import { describe, expect, it } from 'vitest';
import type {
  FactionWarfareWidgetData,
  FwCharacterStatus,
  FwWidgetCharacter,
  FwWidgetRow,
} from '@/features/character/factionWarfare';
import { factionWarfare } from './factionWarfareModels';
import type { BuildContext, Feeds } from './types';

const t = ((key: string, values?: Record<string, unknown>) =>
  values ? `${key}${JSON.stringify(values)}` : key) as BuildContext['t'];

const ctx = (over: Partial<BuildContext> = {}) =>
  ({
    t,
    now: 0,
    activeCharacterId: 1,
    scopeAll: false,
    notTrainingAlert: false,
    range: 30,
    ...over,
  }) as BuildContext;

const row = (id: number, vpWeek: number, killsWeek: number): FwWidgetRow => ({
  key: String(id),
  characterId: id,
  characterName: `Pilot ${id}`,
  factionName: 'Caldari State',
  factionId: 500001,
  enlistedOnMs: Date.UTC(2026, 4, 1),
  currentRank: 3,
  highestRank: 4,
  kills: { yesterday: 1, lastWeek: killsWeek, total: 100 },
  victoryPoints: { yesterday: 10, lastWeek: vpWeek, total: 5000 },
});

const pilot = (id: number, status: FwCharacterStatus = 'enlisted'): FwWidgetCharacter => ({
  characterId: id,
  name: `Pilot ${id}`,
  status,
});

function feeds(over: Partial<FactionWarfareWidgetData> = {}): Feeds {
  const data: FactionWarfareWidgetData = {
    characters: [pilot(1), pilot(2)],
    rows: [row(1, 300, 9), row(2, 120, 2)],
    fetchedAt: new Date(0),
    fromCache: false,
    ...over,
  };
  return { factionWarfare: { data, error: false, loading: false } };
}

describe('factionWarfare builder', () => {
  it('shows the header Character: victory points last week, kills beside it', () => {
    const view = factionWarfare(feeds(), ctx());
    expect(view.number.value).toBe('300');
    expect(view.number.secondary?.text).toContain('"kills":"9"');
    expect(view.table!.rows.map((r) => r.key)).toEqual(['1']);
    expect(view.fetchedAt).toEqual(new Date(0));
  });

  it('sums across enlisted Characters on All and names each in the note', () => {
    const view = factionWarfare(feeds(), ctx({ scopeAll: true }));
    expect(view.number.value).toBe('420');
    expect(view.number.notes?.[0]).toBe('Pilot 1 300 · Pilot 2 120');
    expect(view.table!.rows.map((r) => r.key)).toEqual(['1', '2']);
  });

  it('draws one table cell per column and keeps every figure in the row detail', () => {
    const view = factionWarfare(feeds(), ctx());
    const table = view.table!;
    expect(table.columns).toHaveLength(10);
    expect(table.rows[0]!.cells).toHaveLength(table.columns.length);
    expect(table.rows[0]!.cells.slice(0, 3)).toEqual(['Pilot 1', '300', '9']);
    expect(table.rows[0]!.detail!.facts).toHaveLength(8);
  });

  it('gives the chart a size ladder: comparison, per-Character bars, grouped bars', () => {
    const solo = factionWarfare(feeds(), ctx()).charts!;
    expect(solo.S!.kind).toBe('hbars');
    expect(solo.M!.kind).toBe('hbars');
    expect(solo.L!.kind).toBe('multiples');
    expect(solo.F).toBe(solo.L);
    const across = factionWarfare(feeds(), ctx({ scopeAll: true })).charts!;
    const m = across.M as { rows: { label: string }[] };
    expect(m.rows.map((r) => r.label)).toEqual(['Pilot 1', 'Pilot 2']);
  });

  it('notes a not-enlisted Character in the footer, without a row', () => {
    const view = factionWarfare(
      feeds({ characters: [pilot(1), pilot(2, 'notEnlisted')], rows: [row(1, 300, 9)] }),
      ctx({ scopeAll: true })
    );
    expect(view.table!.rows).toHaveLength(1);
    expect(view.table!.footer).toContain('notEnlisted');
  });

  it('is empty, not broken, when no Character is enlisted', () => {
    const view = factionWarfare(feeds({ characters: [pilot(1, 'notEnlisted')], rows: [] }), ctx());
    expect(view.status.isEmpty).toBe(true);
    expect(view.status.needsPermission).toBe(false);
    expect(view.status.error).toBe(false);
    expect(view.emptyMessage).toContain('emptyMessage');
  });

  it('keeps the unread note on the empty state', () => {
    const view = factionWarfare(
      feeds({ characters: [pilot(1, 'notEnlisted'), pilot(2, 'failed')], rows: [] }),
      ctx({ scopeAll: true })
    );
    expect(view.status.isEmpty).toBe(true);
    expect(view.emptyHint).toContain('unread');
  });

  it('draws zero-valued bullets with a positive max', () => {
    const zero = { ...row(1, 0, 0), kills: { yesterday: 0, lastWeek: 0, total: 0 } };
    zero.victoryPoints = { yesterday: 0, lastWeek: 0, total: 0 };
    const view = factionWarfare(feeds({ rows: [zero] }), ctx());
    const wide = view.charts!.L as { panels: { rows: { max: number }[] }[] };
    for (const p of wide.panels) for (const r of p.rows) expect(r.max).toBeGreaterThan(0);
  });

  it('needs permission when no Character in scope has it, naming the Character to grant', () => {
    const view = factionWarfare(
      feeds({
        characters: [pilot(1, 'needsPermission'), pilot(2, 'needsPermission')],
        rows: [],
      }),
      ctx({ scopeAll: true })
    );
    expect(view.status.needsPermission).toBe(true);
    expect(view.grantCharacterId).toBe(1);
  });

  it('partly granted: the granted rows and one header mark naming the rest', () => {
    const view = factionWarfare(
      feeds({
        characters: [pilot(1), pilot(2, 'needsPermission'), pilot(3, 'needsPermission')],
        rows: [row(1, 300, 9)],
      }),
      ctx({ scopeAll: true })
    );
    expect(view.status.needsPermission).toBe(false);
    expect(view.headerMark).toMatchObject({
      characterId: 2,
      count: 2,
      permission: 'factionWarfare',
    });
    expect(view.headerMark!.why).toContain('whyMarkSeveral');
  });

  it('fails, never empty, when every granted read failed', () => {
    const view = factionWarfare(feeds({ characters: [pilot(1, 'failed')], rows: [] }), ctx());
    expect(view.status.error).toBe(true);
    expect(view.status.hasData).toBe(false);
  });

  it('notes a Character whose read failed beside the figures that did load', () => {
    const view = factionWarfare(
      feeds({ characters: [pilot(1), pilot(2, 'failed')], rows: [row(1, 300, 9)] }),
      ctx({ scopeAll: true })
    );
    expect(view.table!.footer).toContain('unread');
  });

  it('is still loading with no feed data', () => {
    const view = factionWarfare({}, ctx());
    expect(view.status.hasData).toBe(false);
  });
});
