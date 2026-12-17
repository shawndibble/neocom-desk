import { DAY_MS, HOUR_MS, MINUTE_MS } from '@/lib/age';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';
import { db } from '@/db';
import { useActiveCharacter } from '@/stores/activeCharacter';
import type { BoardStructureSource } from '@/engine/corp/board';
import * as boardData from '@/features/overview/data/boardData';
import * as fuelBayData from '@/features/corp/structures/fuelBays';
import { formatDateTime } from '@/lib/exportCells';
import * as download from '@/lib/download';
import {
  STRUCTURE_COLUMN_IDS,
  useVisibleStructureColumns,
} from '@/features/corp/structures/structureColumns';
import { configureClipboard } from '@/lib/clipboard';
import { formatCount } from '@/lib/formatCount';
import { LocationProbe } from '@/test/LocationProbe';
import { useFuelRates } from '@/features/corp/structures/fuelRatePref';
import { CorpStructures } from './CorpStructures';

vi.mock('@/features/overview/data/boardData', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/overview/data/boardData')>()),
  loadAllStructuresBoard: vi.fn(),
  loadAllMoonChunksBoard: vi.fn(),
}));
vi.mock('@/features/corp/structures/fuelBays', () => ({
  loadStructureFuelBays: vi.fn(),
}));
vi.mock('@/features/character/typeNames', () => ({
  loadTypeNames: vi.fn(async () => new Map([[35832, 'Astrahus']])),
}));
vi.mock('@/features/route/useSolarSystems', () => ({
  useSolarSystemIndex: () =>
    new Map([
      [30001, { id: 30001, name: 'Efa', security: -0.2, regionId: 1 }],
      [30002, { id: 30002, name: 'Amarr', security: 1, regionId: 2 }],
    ]),
}));

const corpAccess = vi.hoisted(() => ({ missingScopes: [] as string[] }));
vi.mock('@/features/corp/useCorpAccess', () => ({
  useCorpAccess: () => ({ missingScopes: corpAccess.missingScopes }),
}));

const mocked = vi.mocked(boardData);
const mockedBays = vi.mocked(fuelBayData.loadStructureFuelBays);
const now = Date.now();

function structure(over: Partial<BoardStructureSource> & { structureId: number }) {
  return {
    name: `Efa - Keep ${over.structureId}`,
    fuelExpiresMs: now + 20 * DAY_MS,
    state: 'shield_vulnerable',
    stateTimerEndMs: null,
    unanchorsAtMs: null,
    services: [],
    systemId: 30001,
    typeId: 35832,
    ...over,
  } satisfies BoardStructureSource;
}

const ALPHA = structure({
  structureId: 1,
  name: 'Efa - Alpha',
  corporationId: 10,
  services: [{ name: 'Clone Bay', state: 'online' }],
});
const BETA = structure({
  structureId: 2,
  name: 'Amarr - Beta',
  systemId: 30002,
  corporationId: 20,
  fuelExpiresMs: now + 2 * HOUR_MS,
  services: [
    { name: 'Market', state: 'offline' },
    { name: 'Clone Bay', state: 'online' },
  ],
});
const GAMMA = structure({ structureId: 3, name: 'Efa - Gamma', corporationId: 20 });

function feed(structures: BoardStructureSource[], corps: [number, string, string][]) {
  mocked.loadAllStructuresBoard.mockResolvedValue({
    structures,
    structureCount: structures.length,
    needsReauth: false,
    fetchedAt: new Date(now),
    expiresAtByCorp: new Map(corps.map(([id]) => [id, new Date(now + HOUR_MS)])),
    corporations: new Map(corps.map(([id, ticker, name]) => [id, { ticker, name }])),
  });
}

function renderPage(entry = '/corp/structures') {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <CorpStructures />
      <LocationProbe />
    </MemoryRouter>
  );
}

async function table() {
  return waitFor(() => screen.getByRole('table', { name: 'Structures' }));
}

function names(tableEl: HTMLElement): string[] {
  return within(tableEl)
    .getAllByRole('row')
    .slice(1)
    .map((row) => within(row).getAllByRole('cell')[0]?.textContent ?? '')
    .filter(Boolean);
}

function columnHeaders(tableEl: HTMLElement): string[] {
  return within(tableEl)
    .getAllByRole('columnheader')
    .map((cell) => cell.textContent ?? '');
}

beforeEach(async () => {
  vi.clearAllMocks();
  corpAccess.missingScopes = [];
  await useFuelRates.getState().setValue({});
  useVisibleStructureColumns.setState({ value: STRUCTURE_COLUMN_IDS, hydrated: false });
  useActiveCharacter.setState({ activeCharacterId: 42, hydrated: true });
  mockedBays.mockResolvedValue(new Map());
  configureClipboard(null);
  mocked.loadAllMoonChunksBoard.mockResolvedValue({
    chunks: null,
    needsReauth: false,
    fetchedAt: null,
    loadedAt: now,
  });
});

const NO_HANGAR = {
  total: 0,
  byLocation: new Map<number, number>(),
  byType: new Map<number, number>(),
};

describe('CorpStructures', () => {
  it('offers the grant when the active Director has not granted the starbases scope', async () => {
    await db.characters.put({ characterId: 42, name: 'Kestrel', ownerHash: 'oh', addedAt: 1 });
    await db.tokens.put({
      characterId: 42,
      accessToken: 'a',
      refreshToken: 'r',
      expiresAt: Date.now() + 3_600_000,
      scopes: ['esi-corporations.read_structures.v1'],
    });
    feed([ALPHA], [[10, 'AAA', 'Alpha Corp']]);
    corpAccess.missingScopes = ['esi-corporations.read_starbases.v1'];
    renderPage();
    await table();
    expect(await screen.findByText(/Control towers are not listed/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Grant in EVE' })).toBeInTheDocument();
  });

  it('says nothing when only an unrelated scope is missing', async () => {
    feed([ALPHA], [[10, 'AAA', 'Alpha Corp']]);
    corpAccess.missingScopes = ['esi-corporations.read_structures.v1'];
    renderPage();
    await table();
    expect(screen.queryByText(/Control towers are not listed/)).not.toBeInTheDocument();
  });

  it('shows no towers note when nothing is missing', async () => {
    feed([ALPHA], [[10, 'AAA', 'Alpha Corp']]);
    renderPage();
    await table();
    expect(screen.queryByText(/Control towers are not listed/)).not.toBeInTheDocument();
  });

  it('lists two corporations’ structures together with a Corporation column', async () => {
    feed(
      [ALPHA, BETA],
      [
        [10, 'HOLD1', 'Holding One'],
        [20, 'MAIN', 'Main Corp'],
      ]
    );
    renderPage();
    const el = await table();
    expect(columnHeaders(el)[0]).toMatch(/Corporation/);
    expect(within(el).getByText('HOLD1')).toBeInTheDocument();
    expect(within(el).getByText('MAIN')).toBeInTheDocument();
  });

  it('shows no Corporation column for one corporation, and a system for every row', async () => {
    feed([ALPHA, { ...GAMMA, corporationId: 10 }], [[10, 'HOLD1', 'Holding One']]);
    renderPage();
    const el = await table();
    expect(columnHeaders(el).some((header) => /Corporation/.test(header))).toBe(false);
    expect(within(el).getAllByText('Efa')).toHaveLength(2);
    expect(within(el).getByText('Alpha')).toBeInTheDocument();
  });

  it('opens soonest problem first, and a header click sorts', async () => {
    feed(
      [ALPHA, BETA, GAMMA],
      [
        [10, 'HOLD1', 'Holding One'],
        [20, 'MAIN', 'Main Corp'],
      ]
    );
    renderPage();
    const el = await table();
    expect(names(el).slice(0, 1)).toEqual(['MAIN']);
    expect(within(el).getAllByRole('row')[1]).toHaveTextContent('Beta');
    await userEvent.click(within(el).getByRole('button', { name: /^Structure/ }));
    expect(within(el).getAllByRole('row')[1]).toHaveTextContent('Alpha');
  });

  it('narrows by corporation, Problems only and search', async () => {
    feed(
      [ALPHA, BETA, GAMMA],
      [
        [10, 'HOLD1', 'Holding One'],
        [20, 'MAIN', 'Main Corp'],
      ]
    );
    const rows = async () => within(await table()).getAllByRole('row').length - 1;

    const first = renderPage('/corp/structures?corp=20');
    expect(await rows()).toBe(2);
    first.unmount();

    const second = renderPage('/corp/structures?problems=1');
    expect(await rows()).toBe(1);
    expect(screen.getByRole('table')).toHaveTextContent('Beta');
    second.unmount();

    renderPage();
    await userEvent.type(screen.getByPlaceholderText(/Search structure/), 'amarr');
    await waitFor(async () => expect(await rows()).toBe(1));
    expect(screen.getByRole('table')).toHaveTextContent('Beta');
  });

  it('opens a row’s detail with every service', async () => {
    feed([BETA], [[20, 'MAIN', 'Main Corp']]);
    renderPage();
    const el = await table();
    await userEvent.click(within(el).getByText('Beta'));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Market')).toBeInTheDocument();
    expect(within(dialog).getByText('Clone Bay')).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent('structure=2');
  });

  it('says so when no corporation’s structures can be read', async () => {
    mocked.loadAllStructuresBoard.mockResolvedValue({
      structures: null,
      structureCount: 0,
      needsReauth: false,
      fetchedAt: null,
    });
    renderPage();
    expect(await screen.findByText("No corporation's structures to show")).toBeInTheDocument();
  });

  describe('fuel plan', () => {
    function column(tableEl: HTMLElement, header: string): string[] {
      const index = columnHeaders(tableEl)
        .map((text) => text.replace(/\?$/, ''))
        .indexOf(header);
      return within(tableEl)
        .getAllByRole('row')
        .slice(1)
        .map((row) => within(row).getAllByRole('cell')[index]?.textContent ?? '');
    }
    const count = (text: string) => Number(text.replace(/[^0-9]/g, ''));

    it('shows time left and says why when a corporation’s assets cannot be read', async () => {
      feed(
        [ALPHA, GAMMA],
        [
          [10, 'ALP', 'Alpha Corp'],
          [20, 'GAM', 'Gamma Corp'],
        ]
      );
      mockedBays.mockResolvedValue(
        new Map([
          [10, { bays: new Map([[1, 400]]), gas: new Map(), hangar: NO_HANGAR, readAtMs: now }],
        ])
      );
      renderPage();
      const tableEl = await table();
      await waitFor(() => expect(column(tableEl, 'Fuel blocks')).toContain('Not readable'));
      const rows = column(tableEl, 'Structure');
      const gamma = rows.indexOf('Gamma');
      const alpha = rows.indexOf('Alpha');
      expect(column(tableEl, 'Fuel blocks')[gamma]).toBe('Not readable');
      expect(column(tableEl, 'Needed')[gamma]).toBe('—');
      expect(column(tableEl, 'Fuel')[gamma]).toMatch(/\d/);
      expect(column(tableEl, 'Fuel blocks')[alpha]).toBe('40020/day');
      expect(screen.getByText(/which only a Director can see/)).toBeInTheDocument();
      expect(screen.getByTestId('fuel-hangar').textContent).toMatch(/Not readable/);
      expect(screen.queryByTestId('fuel-to-buy')).toBeNull();
    });

    it('subtracts corp hangar stock from Needed and copies the shortfall as a multibuy line', async () => {
      const writes: string[] = [];
      configureClipboard(async (text) => {
        writes.push(text);
      });
      feed([ALPHA], [[10, 'ALP', 'Alpha Corp']]);
      mockedBays.mockResolvedValue(
        new Map([
          [
            10,
            {
              bays: new Map([[1, 400]]),
              gas: new Map(),
              hangar: {
                total: 10,
                byLocation: new Map([[1, 10]]),
                byType: new Map([[4312, 10]]),
              },
              readAtMs: now,
            },
          ],
        ])
      );
      renderPage();
      await waitFor(() => expect(screen.getByTestId('fuel-total').textContent).toMatch(/Total/));
      const needed = count(screen.getByTestId('fuel-total').textContent!.split('·')[0]!);
      expect(screen.getByTestId('fuel-hangar').textContent).toMatch(/In corp hangars 10/);
      expect(count(screen.getByTestId('fuel-to-buy').textContent!.split('·')[0]!)).toBe(
        needed - 10
      );
      await userEvent.click(screen.getByRole('button', { name: 'Copy what to buy' }));
      expect(writes).toEqual([`Oxygen Fuel Block ${needed - 10}`]);
      expect(screen.queryByTestId('fuel-hangar-places')).toBeNull();
      await userEvent.click(screen.getByRole('button', { name: /Show hangar stock by place/ }));
      expect(screen.getByTestId('fuel-hangar-places').textContent).toMatch(/10/);
    });

    it('states no total when no row’s bay is readable', async () => {
      feed(
        [ALPHA, GAMMA],
        [
          [10, 'ALP', 'Alpha Corp'],
          [20, 'GAM', 'Gamma Corp'],
        ]
      );
      mockedBays.mockResolvedValue(new Map());
      renderPage();
      await table();
      await waitFor(() => expect(screen.getByTestId('fuel-total').textContent).toMatch(/unknown/));
      expect(screen.getByTestId('fuel-total').textContent).not.toMatch(/Total/);
    });

    it('totals the visible rows and copies the same list', async () => {
      const writes: string[] = [];
      configureClipboard(async (text) => {
        writes.push(text);
      });
      const done = structure({
        structureId: 4,
        name: 'Efa - Done',
        corporationId: 10,
        fuelExpiresMs: now + 90 * DAY_MS,
      });
      feed(
        [ALPHA, GAMMA, done],
        [
          [10, 'ALP', 'Alpha Corp'],
          [20, 'GAM', 'Gamma Corp'],
        ]
      );
      mockedBays.mockResolvedValue(
        new Map([
          [
            10,
            {
              bays: new Map([
                [1, 400],
                [4, 900],
              ]),
              gas: new Map(),
              hangar: NO_HANGAR,
              readAtMs: now,
            },
          ],
          [20, { bays: new Map([[3, 100]]), gas: new Map(), hangar: NO_HANGAR, readAtMs: now }],
        ])
      );
      renderPage();
      const tableEl = await table();
      await waitFor(() => expect(column(tableEl, 'Fuel blocks')).not.toContain('Not readable'));
      const needed = column(tableEl, 'Needed').map(count);
      expect(needed[column(tableEl, 'Structure').indexOf('Done')]).toBe(0);
      const sum = needed.reduce((a, b) => a + b, 0);
      expect(sum).toBeGreaterThan(0);
      expect(count(screen.getByTestId('fuel-total').textContent!.split('·')[0]!)).toBe(sum);

      await userEvent.click(screen.getByRole('button', { name: 'Copy list' }));
      await waitFor(() => expect(writes).toHaveLength(1));
      const lines = writes[0]!.split('\n');
      const rows = column(tableEl, 'Structure');
      const listed = rows.filter((_, i) => needed[i]! > 0);
      expect(lines.slice(0, -1)).toEqual(
        listed.map((name) => `${name} (Efa): ${needed[rows.indexOf(name)]} fuel blocks`)
      );
      expect(lines.at(-1)).toContain(`${sum} fuel blocks, ${formatCount(sum * 5)} m³`);
    });

    describe('after a refuel EVE has shown in the fuel time but not yet in the bay', () => {
      function refuelled() {
        feed([ALPHA], [[10, 'ALP', 'Alpha Corp']]);
        mockedBays.mockResolvedValue(
          new Map([
            [
              10,
              {
                bays: new Map([[1, 400]]),
                gas: new Map(),
                hangar: NO_HANGAR,
                readAtMs: now - 20 * MINUTE_MS,
              },
            ],
          ])
        );
      }

      it('waits for EVE rather than showing a rate that is too low', async () => {
        refuelled();
        renderPage();
        const tableEl = await table();
        await waitFor(() => expect(column(tableEl, 'Fuel blocks')).toEqual(['400Rate updating']));
        expect(column(tableEl, 'Needed')).toEqual(['—']);
      });

      it('uses the rate last measured for the structure', async () => {
        await useFuelRates.getState().setValue({ 1: 30 });
        refuelled();
        renderPage();
        const tableEl = await table();
        await waitFor(() => expect(column(tableEl, 'Fuel blocks')).toEqual(['400~30/day']));
        expect(count(column(tableEl, 'Needed')[0]!)).toBeGreaterThan(0);
      });
    });

    it('lists a Metenox’s magmatic gas on hand and needed, and copies it', async () => {
      const writes: string[] = [];
      configureClipboard(async (text) => {
        writes.push(text);
      });
      const metenox = structure({
        structureId: 7,
        name: 'Efa - Drill',
        corporationId: 10,
        typeId: 81826,
        fuelExpiresMs: now + 90 * DAY_MS,
      });
      feed([metenox], [[10, 'ALP', 'Alpha Corp']]);
      mockedBays.mockResolvedValue(
        new Map([
          [
            10,
            {
              bays: new Map([[7, 9000]]),
              gas: new Map([[7, 1000]]),
              hangar: NO_HANGAR,
              readAtMs: now,
            },
          ],
        ])
      );
      renderPage();
      const tableEl = await table();
      await waitFor(() => expect(column(tableEl, 'Fuel blocks')[0]).toContain('1,000 gas'));
      expect(count(column(tableEl, 'Needed')[0]!.split('gas')[0]!)).toBeGreaterThan(0);
      expect(screen.getByTestId('gas-total').textContent).toMatch(/magmatic gas · .* m³/);
      await userEvent.click(screen.getByRole('button', { name: 'Copy list' }));
      await waitFor(() => expect(writes).toHaveLength(1));
      expect(writes[0]).toMatch(/Drill \(Efa\): .* magmatic gas/);
    });

    it('remembers a rate measured from a same-time pair', async () => {
      feed([ALPHA], [[10, 'ALP', 'Alpha Corp']]);
      mockedBays.mockResolvedValue(
        new Map([
          [10, { bays: new Map([[1, 400]]), gas: new Map(), hangar: NO_HANGAR, readAtMs: now }],
        ])
      );
      renderPage();
      await table();
      await waitFor(() => expect(useFuelRates.getState().value[1]).toBe(20));
    });
  });

  describe('columns and export', () => {
    const TWO_CORPS: [number, string, string][] = [
      [10, 'HOLD1', 'Holding One'],
      [20, 'MAIN', 'Main Corp'],
    ];

    it('hides and shows a column from the Columns picker', async () => {
      feed([ALPHA, BETA, GAMMA], TWO_CORPS);
      renderPage();
      const el = await table();
      expect(columnHeaders(el).some((header) => /^Services/.test(header))).toBe(true);
      const user = userEvent.setup();
      await user.click(screen.getByRole('button', { name: 'Columns' }));
      await user.click(await screen.findByRole('menuitemcheckbox', { name: 'Services' }));
      await user.keyboard('{Escape}');
      const after = await table();
      expect(columnHeaders(after).some((header) => /^Services/.test(header))).toBe(false);
      expect(columnHeaders(after).some((header) => /^Structure/.test(header))).toBe(true);
    });

    it('exports every structure and column, ignoring search, filters and hidden columns', async () => {
      const spy = vi.spyOn(download, 'downloadTextFile').mockImplementation(() => {});
      feed([ALPHA, BETA, GAMMA], TWO_CORPS);
      await useVisibleStructureColumns.getState().setValue(['system']);
      renderPage('/corp/structures?problems=1');
      const el = await table();
      expect(within(el).getAllByRole('row')).toHaveLength(2);

      const user = userEvent.setup();
      fireEvent.pointerDown(screen.getByRole('button', { name: 'Export Structures' }), {
        button: 0,
        pointerType: 'mouse',
      });
      (await screen.findByRole('menuitem', { name: 'Download CSV' })).focus();
      await user.keyboard('{Enter}');

      await waitFor(() => expect(spy).toHaveBeenCalledTimes(1));
      const [filename, content] = spy.mock.calls[0];
      expect(filename).toMatch(/^neocom-corp-structures-\d{4}-\d{2}-\d{2}\.csv$/);
      const lines = content.trim().split(/\r?\n/);
      expect(lines).toHaveLength(4);
      expect(lines[0]).toContain('Services offline');
      expect(content).toContain('Alpha');
      expect(content).toContain('Beta');
      expect(content).toContain('Gamma');
      expect(content).toContain('Astrahus');
      expect(content).toContain(formatDateTime(new Date(ALPHA.fuelExpiresMs ?? 0)));
    });
  });
});
