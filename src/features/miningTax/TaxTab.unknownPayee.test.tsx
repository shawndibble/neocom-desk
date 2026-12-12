import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';
import { db, type MiningTaxAssignmentRecord, type PayeeRecord } from '@/db';
import type { DatedUnitPrices } from '@/features/miningTax/pricing';
import type { MadePayment } from './paymentLinks';
import type { MoonMiningTaxRow } from './snapshot';
import { loadDeclinedReconnects } from './orphanRecoveryStore';

const ME = 90000001;
const ZEO = 45490;
const SYSTEM = 30003838;
const POLICE = 98000001;
const STRANGER = 98000005;

const payee = (id: string, name: string, over: Partial<PayeeRecord> = {}): PayeeRecord => ({
  id,
  characterId: ME,
  name,
  defaultTaxPct: 10,
  updatedAt: 1,
  ...over,
});
const ASHFALL = payee('p1', 'Ashfall Prospecting', {
  entityId: POLICE,
  entityKind: 'corporation',
});
const BRIMSTONE = payee('p2', 'Brimstone Holdings');

const oreLines = [{ typeId: ZEO, quantity: 1000 }];
const record = (date: string, payeeId: string): MiningTaxAssignmentRecord => ({
  id: `a-${date}`,
  characterId: ME,
  date,
  solarSystemId: SYSTEM,
  payeeId,
  oreLines,
  taxPct: 7,
  estimatedValue: 1000,
  taxOwed: 70,
  status: 'outstanding',
  updatedAt: 1,
});
const rowOf = (a: MiningTaxAssignmentRecord): MoonMiningTaxRow => ({
  characterId: ME,
  characterName: 'Kestrel Vane',
  entry: { characterId: ME, date: a.date, solarSystemId: SYSTEM, oreLines },
  assignments: [a],
  unassignedOreLines: [],
});

const ORPHANS = [
  { ...record('2026-10-10', 'dead'), label: 'Efa - Moon 4' },
  record('2026-10-11', 'dead'),
];
const LIVE = record('2026-10-17', 'p1');
const DEAD_LINK = {
  payeeId: 'dead',
  kind: 'journal' as const,
  refId: 41,
  amount: 140,
  paidOn: '2026-10-12',
  source: 'auto' as const,
  characterId: ME,
};

const state = vi.hoisted(() => ({
  payments: [] as MadePayment[],
  pulled: true,
  bookOwned: new Set<string>(),
  namesDown: false,
}));

const snapshot = {
  entries: [rowOf(LIVE), ...ORPHANS.map(rowOf)],
  characters: [{ characterId: ME, characterName: 'Kestrel Vane' }],
  payeesByCharacter: new Map([[ME, [ASHFALL, BRIMSTONE]]]),
  paymentLinks: [DEAD_LINK],
  billedElsewhere: new Map(),
  unclassified: [],
  reauthCharacters: [],
  fetchedAt: new Date(),
  fromCache: false,
  systemNames: new Map([[SYSTEM, 'Efa']]),
  systemSecurity: new Map([[SYSTEM, -0.1]]),
  typeNames: new Map([[ZEO, 'Zeolites']]),
  datedPrices: {
    byHubAndDate: new Map(),
    sellFallbackByHubAndDate: new Map(),
  } satisfies DatedUnitPrices,
};

vi.mock('@/lib/useRouteSnapshot', () => ({
  useRouteSnapshot: () => ({
    data: { ...snapshot, bookOwned: state.bookOwned, payeesPulled: state.pulled },
    error: null,
    loading: false,
    activeCharacterId: 90000001,
    refresh: vi.fn(),
  }),
}));
vi.mock('./corpBook/useCorpBookView', () => ({
  useCorpBookView: () => ({
    booksRead: true,
    rowsSettled: true,
    booksKnown: state.bookOwned.size === 0,
    view: null,
    reload: vi.fn(),
    shownBooks: [],
    corpNameOf: (id: number) => `Corp ${id}`,
    hiddenLeft: [],
  }),
}));
vi.mock('@/features/miningTax/madePayments', () => ({
  loadMadePaymentsWithStatus: async () => ({ payments: state.payments, sources: [] }),
}));
vi.mock('@/features/character/names', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/character/names')>()),
  resolveNames: async (ids: readonly number[]) =>
    state.namesDown
      ? new Map<number, string>()
      : new Map(ids.map((id) => [id, id === STRANGER ? 'Plenitude Highsec Police' : `#${id}`])),
  resolveCategories: async (ids: readonly number[]) =>
    new Map(ids.map((id) => [id, 'corporation' as const])),
}));
vi.mock('./payeeLookup', async (importOriginal) => {
  const mod = await importOriginal<typeof import('./payeeLookup')>();
  return {
    ...mod,
    lookupPayeeNames: async (names: readonly string[]) =>
      new Map(names.map((name) => [mod.payeeNameKey(name), { status: 'none' as const }])),
  };
});

const { TaxTab } = await import('./TaxTab');

const payment = (counterpartyId: number): MadePayment => ({
  key: 'journal:41',
  kind: 'journal',
  refId: 41,
  characterId: ME,
  date: '2026-10-12T00:00:00Z',
  amount: 140,
  method: 'donation',
  counterpartyId,
  label: 'Player donation',
});

const tab = () => (
  <MemoryRouter initialEntries={['/mining/tax?tax.character=all']}>
    <TaxTab tabBar={null} tabsId="t" />
  </MemoryRouter>
);

let reloadTab = () => {};

function renderTab() {
  const user = userEvent.setup();
  const { rerender } = render(tab());
  reloadTab = () => rerender(tab());
  return user;
}

async function openAttention(user: ReturnType<typeof userEvent.setup>) {
  const toggle = screen.getByRole('button', { name: /things? needs? attention/ });
  if (toggle.getAttribute('aria-expanded') !== 'true') await user.click(toggle);
}

const storedPayees = async () =>
  Object.fromEntries((await db.miningTaxAssignments.toArray()).map((a) => [a.id, a.payeeId]));

beforeEach(async () => {
  state.payments = [];
  state.pulled = true;
  state.bookOwned = new Set();
  state.namesDown = false;
  await db.miningTaxAssignments.clear();
  await db.miningTaxPaymentLinks.clear();
  await db.payees.clear();
  await db.settings.clear();
  await db.payees.bulkPut([ASHFALL, BRIMSTONE]);
  await db.miningTaxAssignments.bulkPut([LIVE, ...ORPHANS]);
  await db.miningTaxPaymentLinks.put({ ...DEAD_LINK, id: 'journal:41', updatedAt: 1 });
});

describe('TaxTab: entries of a deleted Payee', () => {
  it('filters to Unknown Payee, takes paid rows into a selection only for Change Payee, and moves them', async () => {
    const user = renderTab();
    expect(
      await screen.findByText(
        "2 entries point to a deleted Payee, and their payments don't say who it was."
      )
    ).toBeInTheDocument();

    await user.click(await screen.findByRole('button', { name: 'All Payees' }));
    await user.click(screen.getByRole('menuitem', { name: 'Select none' }));
    await user.click(screen.getByRole('menuitemcheckbox', { name: 'Unknown Payee' }));
    await user.keyboard('{Escape}');

    const boxes = await screen.findAllByRole('checkbox', { name: /^Select / });
    expect(boxes).toHaveLength(2);
    await user.click(boxes[0]!);
    await user.click(screen.getByRole('button', { name: 'Select all' }));

    const bar = within(screen.getByText('2 selected').parentElement!);
    for (const name of ['Settle up 0', 'Link payment', 'Combine 2', 'Dismiss 0']) {
      expect(bar.getByRole('button', { name })).toHaveAttribute('aria-disabled', 'true');
    }
    const change = bar.getByRole('button', { name: 'Change Payee' });
    expect(change).not.toHaveAttribute('aria-disabled');

    await user.click(change);
    const dialog = await screen.findByRole('dialog', { name: 'Change the Payee of 2 entries' });
    await user.click(within(dialog).getByRole('combobox', { name: 'Payee' }));
    await user.click(screen.getByRole('option', { name: 'Brimstone Holdings' }));
    await user.click(within(dialog).getByRole('button', { name: 'Change Payee' }));

    expect(
      (await screen.findAllByText('Moved 2 entries to Brimstone Holdings.'))[0]
    ).toBeInTheDocument();
    expect(await storedPayees()).toEqual({
      'a-2026-10-10': 'p2',
      'a-2026-10-11': 'p2',
      'a-2026-10-17': 'p1',
    });
    expect((await db.miningTaxPaymentLinks.get('journal:41'))?.payeeId).toBe('p2');
    expect((await db.miningTaxAssignments.get('a-2026-10-10'))?.taxPct).toBe(7);
  });

  it('reconnects on its own when the payments went to an existing Payee, and Undo sticks', async () => {
    state.payments = [payment(POLICE)];
    const user = renderTab();

    expect(
      await screen.findByText('2 entries of a deleted Payee are back on Ashfall Prospecting.')
    ).toBeInTheDocument();
    await waitFor(async () =>
      expect(await storedPayees()).toMatchObject({ 'a-2026-10-10': 'p1', 'a-2026-10-11': 'p1' })
    );

    await user.click(screen.getByRole('button', { name: 'Undo' }));

    await waitFor(async () =>
      expect(await storedPayees()).toMatchObject({ 'a-2026-10-10': 'dead', 'a-2026-10-11': 'dead' })
    );
    expect([...(await loadDeclinedReconnects())]).toEqual(['dead']);
    expect((await db.miningTaxPaymentLinks.get('journal:41'))?.payeeId).toBe('dead');
  });

  it('keeps owed rows of a deleted Payee out of Settle up and Combine', async () => {
    await db.miningTaxPaymentLinks.clear();
    const user = renderTab();
    await screen.findByText(
      "2 entries point to a deleted Payee, and their payments don't say who it was."
    );

    await user.click(await screen.findByRole('button', { name: 'All Payees' }));
    await user.click(screen.getByRole('menuitem', { name: 'Select none' }));
    await user.click(screen.getByRole('menuitemcheckbox', { name: 'Unknown Payee' }));
    await user.keyboard('{Escape}');
    await user.click((await screen.findAllByRole('checkbox', { name: /^Select / }))[0]!);
    await user.click(screen.getByRole('button', { name: 'Select all' }));

    const bar = within(screen.getByText('2 selected').parentElement!);
    for (const name of ['Settle up 0', 'Link payment', 'Combine 2']) {
      expect(bar.getByRole('button', { name })).toHaveAttribute('aria-disabled', 'true');
    }
  });

  it('says nothing and moves nothing until Payees and payments are pulled, then reconnects once', async () => {
    state.payments = [payment(POLICE)];
    state.pulled = false;
    const user = renderTab();

    await screen.findByRole('button', { name: /things? needs? attention/ });
    await openAttention(user);
    expect(await screen.findByText("1 Payee isn't linked to anyone in EVE")).toBeInTheDocument();
    expect(screen.queryByText(/deleted Payee/)).not.toBeInTheDocument();
    expect(await storedPayees()).toMatchObject({ 'a-2026-10-10': 'dead' });

    state.pulled = true;
    reloadTab();

    expect(
      await screen.findByText('2 entries of a deleted Payee are back on Ashfall Prospecting.')
    ).toBeInTheDocument();
    await waitFor(async () =>
      expect(await storedPayees()).toMatchObject({ 'a-2026-10-10': 'p1', 'a-2026-10-11': 'p1' })
    );
  });

  it('asks before moving entries onto a Payee a Corp Tax Book keeps', async () => {
    state.payments = [payment(POLICE)];
    state.bookOwned = new Set(['p1']);
    const user = renderTab();

    expect(
      await screen.findByText(
        '2 entries point to a deleted Payee. Their payments went to Ashfall Prospecting.'
      )
    ).toBeInTheDocument();
    expect(await storedPayees()).toMatchObject({ 'a-2026-10-10': 'dead' });

    await openAttention(user);
    await user.click(
      await screen.findByRole('button', { name: 'Reassign to Ashfall Prospecting' })
    );
    await waitFor(async () =>
      expect(await storedPayees()).toMatchObject({ 'a-2026-10-10': 'p1', 'a-2026-10-11': 'p1' })
    );
    expect(
      (await screen.findAllByText('Moved 2 entries to Ashfall Prospecting.'))[0]
    ).toBeInTheDocument();
  });

  it('lists each entry in the warning and dismisses them all in one click, with Undo', async () => {
    const user = renderTab();
    await screen.findByText(
      "2 entries point to a deleted Payee, and their payments don't say who it was."
    );
    await openAttention(user);

    const list = await screen.findByRole('list', { name: 'Entries of the deleted Payee' });
    const lines = within(list).getAllByRole('listitem');
    expect(lines.map((li) => li.textContent)).toEqual([
      '2026-10-10Efa · Moon 4Kestrel Vane70 ISK',
      '2026-10-11EfaKestrel Vane70 ISK',
    ]);

    await user.click(screen.getByRole('button', { name: 'Dismiss 2' }));

    expect((await screen.findAllByText('Dismissed 2 entries.'))[0]).toBeInTheDocument();
    await waitFor(async () => {
      const rows = await db.miningTaxAssignments.toArray();
      expect(rows.filter((a) => a.payeeId === 'dead')).toEqual([]);
      expect(
        rows
          .filter((a) => a.status === 'dismissed')
          .map((a) => a.date)
          .sort()
      ).toEqual(['2026-10-10', '2026-10-11']);
    });

    await user.click(screen.getByRole('button', { name: 'Undo' }));

    await waitFor(async () =>
      expect(await storedPayees()).toEqual({
        'a-2026-10-10': 'dead',
        'a-2026-10-11': 'dead',
        'a-2026-10-17': 'p1',
      })
    );
  });

  it('assigns the ticked entries and dismisses the rest from the Assign dialog', async () => {
    const user = renderTab();
    await screen.findByText(
      "2 entries point to a deleted Payee, and their payments don't say who it was."
    );
    await openAttention(user);
    await user.click(await screen.findByRole('button', { name: 'Assign' }));

    const dialog = await screen.findByRole('dialog', { name: 'Entries of a deleted Payee' });
    await user.click(within(dialog).getByRole('checkbox', { name: 'Include 2026-10-11' }));
    await user.click(within(dialog).getByRole('combobox', { name: 'Payee' }));
    await user.click(screen.getByRole('option', { name: 'Brimstone Holdings' }));
    await user.click(within(dialog).getByRole('button', { name: 'Change Payee' }));

    expect(
      (await screen.findAllByText('Moved 1 entry to Brimstone Holdings.'))[0]
    ).toBeInTheDocument();
    expect(await storedPayees()).toMatchObject({ 'a-2026-10-10': 'p2', 'a-2026-10-11': 'dead' });
  });

  it('dismisses only the ticked entries from the Assign dialog', async () => {
    const user = renderTab();
    await screen.findByText(
      "2 entries point to a deleted Payee, and their payments don't say who it was."
    );
    await openAttention(user);
    await user.click(await screen.findByRole('button', { name: 'Assign' }));
    const dialog = await screen.findByRole('dialog', { name: 'Entries of a deleted Payee' });
    await user.click(within(dialog).getByRole('checkbox', { name: 'Include 2026-10-10' }));
    await user.click(within(dialog).getByRole('button', { name: 'No Payee: dismiss them' }));
    await user.click(within(dialog).getByRole('button', { name: 'Dismiss 1' }));

    expect((await screen.findAllByText('Dismissed 1 entry.'))[0]).toBeInTheDocument();
    const rows = await db.miningTaxAssignments.toArray();
    expect(rows.find((a) => a.id === 'a-2026-10-10')?.payeeId).toBe('dead');
    expect(rows.find((a) => a.id === 'a-2026-10-11')).toBeUndefined();
    expect(rows.filter((a) => a.status === 'dismissed').map((a) => a.date)).toEqual(['2026-10-11']);
  });

  it('offers to recreate the Payee the payments went to', async () => {
    state.payments = [payment(STRANGER)];
    const user = renderTab();

    expect(
      await screen.findByText(
        '2 entries point to a deleted Payee. Their payments went to Plenitude Highsec Police.'
      )
    ).toBeInTheDocument();
    await openAttention(user);
    await user.click(await screen.findByRole('button', { name: 'Recreate Payee and reassign' }));
    const dialog = await screen.findByRole('dialog', { name: 'Recreate Plenitude Highsec Police' });
    expect(within(dialog).getByRole('spinbutton', { name: 'Default tax %' })).toHaveValue(7);
    await user.click(within(dialog).getByRole('button', { name: 'Recreate and reassign' }));

    expect(
      await screen.findByText('Recreated Plenitude Highsec Police with 2 entries.')
    ).toBeInTheDocument();
    const created = (await db.payees.toArray()).find((p) => p.entityId === STRANGER);
    expect(created).toMatchObject({
      name: 'Plenitude Highsec Police',
      defaultTaxPct: 7,
      entityKind: 'corporation',
      characterId: ME,
    });
    expect(await storedPayees()).toMatchObject({
      'a-2026-10-10': created!.id,
      'a-2026-10-11': created!.id,
    });
  });

  it('never recreates the Payee under a placeholder name when the name lookup fails', async () => {
    state.payments = [payment(STRANGER)];
    state.namesDown = true;
    const user = renderTab();

    await openAttention(user);
    expect(
      await screen.findByText("Couldn't look up the name, so the Payee can't be recreated yet.")
    ).toBeInTheDocument();
    const recreate = screen.getByRole('button', { name: 'Recreate Payee and reassign' });
    expect(recreate).toHaveAttribute('aria-disabled', 'true');
    await user.click(recreate);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect((await db.payees.toArray()).find((p) => p.entityId === STRANGER)).toBeUndefined();

    state.namesDown = false;
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(recreate).not.toHaveAttribute('aria-disabled'));
    await user.click(recreate);
    expect(
      await screen.findByRole('dialog', { name: 'Recreate Plenitude Highsec Police' })
    ).toBeInTheDocument();
  });
});
