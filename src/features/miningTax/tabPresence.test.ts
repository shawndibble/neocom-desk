import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/db';
import { loadAllCharacterYields } from './ledger';
import { isMiningTabShown, loadMiningTabPresence, miningLandingTab } from './tabPresence';
import { readTrackedCorpBooks } from './corpBook/corpBookSources';
import { collectionsPulled } from './syncReadiness';

vi.mock('./ledger', () => ({ loadAllCharacterYields: vi.fn() }));
vi.mock('./corpBook/corpBookSources', () => ({ readTrackedCorpBooks: vi.fn() }));
vi.mock('./syncReadiness', () => ({ collectionsPulled: vi.fn() }));

const yields = (entryCount: number) =>
  [
    { entries: Array.from({ length: entryCount }, () => ({})), fetchedAt: new Date() },
  ] as unknown as Awaited<ReturnType<typeof loadAllCharacterYields>>;

describe('miningLandingTab', () => {
  it.each([
    { hasLogs: true, hasTaxRecords: true, tab: 'tax' },
    { hasLogs: true, hasTaxRecords: false, tab: 'logs' },
    { hasLogs: false, hasTaxRecords: true, tab: 'tax' },
    { hasLogs: false, hasTaxRecords: false, tab: 'survey' },
  ])(
    'opens $tab with logs=$hasLogs and tax records=$hasTaxRecords',
    ({ hasLogs, hasTaxRecords, tab }) => {
      expect(miningLandingTab({ hasLogs, hasTaxRecords })).toBe(tab);
    }
  );
});

describe('loadMiningTabPresence', () => {
  beforeEach(async () => {
    await db.miningTaxAssignments.clear();
    await db.settings.clear();
    await db.payees.clear();
    vi.mocked(readTrackedCorpBooks).mockResolvedValue({ books: [], failed: [], unreadable: false });
    vi.mocked(collectionsPulled).mockResolvedValue(true);
  });

  it('finds neither when no character has mined or been assigned', async () => {
    vi.mocked(loadAllCharacterYields).mockResolvedValue(yields(0));
    expect(await loadMiningTabPresence()).toEqual({ hasLogs: false, hasTaxRecords: false });
  });

  it('finds logs from any character and tax records from any assignment', async () => {
    vi.mocked(loadAllCharacterYields).mockResolvedValue([...yields(0), ...yields(1)]);
    await db.miningTaxAssignments.put({ id: 'a', characterId: 1 } as never);
    expect(await loadMiningTabPresence()).toEqual({ hasLogs: true, hasTaxRecords: true });
  });

  it('counts days a corp book bills as tax records', async () => {
    vi.mocked(loadAllCharacterYields).mockResolvedValue(yields(1));
    await db.settings.put({ key: 'miningTaxBilledElsewhere', value: { a: 5 } });
    expect((await loadMiningTabPresence()).hasTaxRecords).toBe(true);
  });

  it('assumes tax records until assignments have synced to this device', async () => {
    vi.mocked(loadAllCharacterYields).mockResolvedValue(yields(1));
    vi.mocked(collectionsPulled).mockResolvedValue(false);
    expect((await loadMiningTabPresence()).hasTaxRecords).toBe(true);
  });

  it('does not let one unsynced character hide that there are no tax records', async () => {
    vi.mocked(loadAllCharacterYields).mockResolvedValue([...yields(1), ...yields(0)]);
    vi.mocked(collectionsPulled).mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    expect((await loadMiningTabPresence()).hasTaxRecords).toBe(false);
  });

  it.each([
    ['a saved payee', () => db.payees.put({ id: 'p', characterId: 1 } as never)],
    [
      'a corp book',
      () =>
        vi
          .mocked(readTrackedCorpBooks)
          .mockResolvedValue({ books: [{}] as never, failed: [], unreadable: false }),
    ],
    [
      'a ledger that needs permission',
      () =>
        vi
          .mocked(loadAllCharacterYields)
          .mockResolvedValue([{ entries: [], needsReauth: true, fetchedAt: null }] as never),
    ],
  ])('keeps Tax without logs for %s', async (_reason, arrange) => {
    vi.mocked(loadAllCharacterYields).mockResolvedValue(yields(0));
    await arrange();
    expect((await loadMiningTabPresence()).hasTaxRecords).toBe(true);
  });
});

describe('isMiningTabShown', () => {
  const neither = { hasLogs: false, hasTaxRecords: false };

  it('leaves only Survey with neither logs nor tax records', () => {
    expect(isMiningTabShown(neither, 'tax', false)).toBe(false);
    expect(isMiningTabShown(neither, 'logs', false)).toBe(false);
    expect(isMiningTabShown(neither, 'survey', false)).toBe(true);
  });

  it('keeps a Tax tab that has been opened', () => {
    expect(isMiningTabShown(neither, 'tax', true)).toBe(true);
  });
});
