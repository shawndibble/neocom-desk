import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';
import type { PayeeRecord } from '@/db';
import { AssignDialog } from './AssignDialog';
import { assign } from './ledgerActions';
import type { MoonMiningTaxRow } from './snapshot';
import { useSurveyPayeeId } from './surveyPayeePref';

vi.mock('./ledgerActions', () => ({
  assign: vi.fn(async () => ({ ok: true, value: {} })),
}));
vi.mock('./payees', () => ({ updatePayee: vi.fn(async () => ({})) }));

const mockedCreate = vi.mocked(assign);

const CHAR = 1;
const SYSTEM = 30000142;
const ZEOLITES = 45490;
const VELDSPAR = 1230;

const PRICES: Record<string, ReadonlyMap<number, number>> = {
  jita: new Map([[ZEOLITES, 1000]]),
  hek: new Map([[ZEOLITES, 400]]),
};
const pricesFor = (hubId: string | undefined) => PRICES[hubId ?? 'jita'] ?? PRICES.jita;

const HEK_HINT = "This Payee's ore is priced at Hek buy orders.";

const row: MoonMiningTaxRow = {
  characterId: CHAR,
  characterName: 'Miner Alt',
  entry: {
    characterId: CHAR,
    date: '2026-09-04',
    solarSystemId: SYSTEM,
    oreLines: [{ typeId: ZEOLITES, quantity: 100 }],
  },
  assignments: [],
  unassignedOreLines: [{ typeId: ZEOLITES, quantity: 100 }],
};

function payee(overrides: Partial<PayeeRecord> = {}): PayeeRecord {
  return {
    id: 'p-hek',
    characterId: CHAR,
    name: 'Hek landlord',
    defaultTaxPct: 10,
    defaultSystems: [{ systemId: SYSTEM, from: '2026-01-01' }],
    hubId: 'hek',
    updatedAt: 1,
    ...overrides,
  };
}

function renderDialog(
  payees: PayeeRecord[],
  onAddPayee?: () => void,
  targetRow: MoonMiningTaxRow = row,
  onAssigned = vi.fn(),
  extra: {
    unreachableHubs?: ReadonlySet<string>;
    pricesFor?: typeof pricesFor;
    alsoRows?: MoonMiningTaxRow[];
    payeeIdFor?: (payeeId: string, characterId: number) => string;
  } = {}
) {
  render(
    <MemoryRouter>
      <AssignDialog
        row={targetRow}
        payees={payees}
        systemName="Jita"
        typeNames={
          new Map([
            [ZEOLITES, 'Zeolites'],
            [VELDSPAR, 'Veldspar'],
          ])
        }
        pricesFor={extra.pricesFor ?? pricesFor}
        unreachableHubs={extra.unreachableHubs}
        alsoRows={extra.alsoRows}
        payeeIdFor={extra.payeeIdFor}
        busy={false}
        onAssigned={onAssigned}
        onCancel={vi.fn()}
        onAddPayee={onAddPayee}
      />
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('AssignDialog — no Payees yet', () => {
  it('offers an Add Payee button that hands off to the Payee manager', async () => {
    const onAddPayee = vi.fn();
    renderDialog([], onAddPayee);

    await userEvent.click(screen.getByRole('button', { name: 'Add Payee' }));

    expect(onAddPayee).toHaveBeenCalledTimes(1);
  });

  it('shows only the hint when there is no way to open the manager', () => {
    renderDialog([]);

    expect(screen.queryByRole('button', { name: 'Add Payee' })).not.toBeInTheDocument();
  });
});

describe('AssignDialog — ore line checkbox and Market link', () => {
  const twoLineRow: MoonMiningTaxRow = {
    ...row,
    entry: {
      ...row.entry,
      oreLines: [
        { typeId: ZEOLITES, quantity: 100 },
        { typeId: VELDSPAR, quantity: 50 },
      ],
    },
    unassignedOreLines: [
      { typeId: ZEOLITES, quantity: 100 },
      { typeId: VELDSPAR, quantity: 50 },
    ],
  };

  it('links each ore name to its Market listing', () => {
    renderDialog([payee()], undefined, twoLineRow);

    const link = screen.getByRole('link', { name: 'Zeolites' });
    expect(link.getAttribute('href')).toContain(`type=${ZEOLITES}`);
  });

  it('keeps the checkbox independently operable, unchecking a line without following the nested link', async () => {
    renderDialog([payee()], undefined, twoLineRow);

    await userEvent.click(screen.getByRole('checkbox', { name: 'Include Veldspar' }));
    await userEvent.click(screen.getByRole('button', { name: /^Assign( to |$)/ }));

    expect(mockedCreate).toHaveBeenCalledWith(
      expect.objectContaining({ oreLines: [{ typeId: ZEOLITES, quantity: 100 }] })
    );
  });
});

describe('AssignDialog — other Characters in the same session', () => {
  const alt: MoonMiningTaxRow = {
    ...row,
    characterId: 2,
    characterName: 'Second Alt',
    entry: { ...row.entry, characterId: 2, oreLines: [{ typeId: ZEOLITES, quantity: 50 }] },
    unassignedOreLines: [{ typeId: ZEOLITES, quantity: 50 }],
  };

  it('assigns their ore too, each valued on its own quantity, in one call', async () => {
    renderDialog([payee()], undefined, row, vi.fn(), { alsoRows: [alt] });

    expect(screen.getByRole('checkbox', { name: 'Also assign for Second Alt' })).toBeChecked();
    await userEvent.click(screen.getByRole('button', { name: /^Assign( to |$)/ }));

    expect(mockedCreate.mock.calls.map(([input]) => input)).toEqual([
      expect.objectContaining({ characterId: CHAR, taxOwed: 4_000 }),
      expect.objectContaining({
        characterId: 2,
        payeeId: 'p-hek',
        oreLines: [{ typeId: ZEOLITES, quantity: 50 }],
        estimatedValue: 20_000,
        taxOwed: 2_000,
      }),
    ]);
  });

  it("stores the open row under its own Character's record of the Payee", async () => {
    renderDialog([payee()], undefined, row, vi.fn(), { payeeIdFor: () => 'own-record' });

    await userEvent.click(screen.getByRole('button', { name: /^Assign( to |$)/ }));

    expect(mockedCreate).toHaveBeenCalledWith(expect.objectContaining({ payeeId: 'own-record' }));
  });

  it('shows the ore it would assign for each of them', () => {
    renderDialog([payee()], undefined, row, vi.fn(), { alsoRows: [alt] });

    expect(screen.getByText('Zeolites 50')).toBeInTheDocument();
  });

  it('still assigns the others when the open row was already assigned', async () => {
    mockedCreate.mockResolvedValueOnce({ ok: false, reason: 'already-assigned', cause: null });
    renderDialog([payee()], undefined, row, vi.fn(), { alsoRows: [alt] });

    await userEvent.click(screen.getByRole('button', { name: /^Assign( to |$)/ }));

    expect(mockedCreate).toHaveBeenCalledTimes(2);
  });

  it('keeps warning about an unpriced alt after a value is typed for the open row', async () => {
    renderDialog([payee()], undefined, row, vi.fn(), {
      alsoRows: [alt],
      unreachableHubs: new Set(['hek']),
      pricesFor: () => new Map(),
    });

    await userEvent.type(screen.getByRole('textbox', { name: 'Estimated value' }), '5');

    expect(screen.getByRole('button', { name: 'Assign anyway' })).toBeInTheDocument();
  });

  it('leaves out a Character the pilot unticks', async () => {
    renderDialog([payee()], undefined, row, vi.fn(), { alsoRows: [alt] });

    await userEvent.click(screen.getByRole('checkbox', { name: 'Also assign for Second Alt' }));
    await userEvent.click(screen.getByRole('button', { name: /^Assign( to |$)/ }));

    expect(mockedCreate).toHaveBeenCalledTimes(1);
  });
});

describe('AssignDialog — the money path', () => {
  it('snapshots the value computed at the selected Payee’s hub, not at Jita', async () => {
    renderDialog([payee()]);

    await userEvent.click(screen.getByRole('button', { name: /^Assign( to |$)/ }));

    expect(mockedCreate).toHaveBeenCalledWith(
      expect.objectContaining({ estimatedValue: 40_000, taxOwed: 4_000, payeeId: 'p-hek' })
    );
  });

  it('prices at Jita for a Payee that names no hub of its own', async () => {
    renderDialog([payee({ hubId: undefined })]);

    await userEvent.click(screen.getByRole('button', { name: /^Assign( to |$)/ }));

    expect(mockedCreate).toHaveBeenCalledWith(
      expect.objectContaining({ estimatedValue: 100_000, taxOwed: 10_000 })
    );
  });

  it('names the Payee’s hub only when it is not the default', () => {
    renderDialog([payee()]);
    expect(screen.getByText(HEK_HINT)).toBeInTheDocument();
  });

  it('puts the Survey hand-off Payee ahead of the system’s Default Payee', () => {
    useSurveyPayeeId.setState({ value: 'p-jita' });
    const jitaPayee = payee({
      id: 'p-jita',
      name: 'Jita landlord',
      hubId: undefined,
      defaultSystems: undefined,
    });
    renderDialog([payee(), jitaPayee]);
    expect(screen.queryByText(HEK_HINT)).not.toBeInTheDocument();
    expect(screen.getByLabelText('Estimated value')).toHaveValue('100,000');
    useSurveyPayeeId.setState({ value: null });
  });

  it('says nothing about the hub for a Payee priced at the default', () => {
    renderDialog([payee({ hubId: undefined })]);
    expect(screen.queryByText(/priced at .* buy orders./)).not.toBeInTheDocument();
  });

  it('re-prices when the pilot changes the Payee selection', async () => {
    const jitaPayee = payee({
      id: 'p-jita',
      name: 'Jita landlord',
      hubId: undefined,
      defaultSystems: [{ systemId: 1, from: '2026-01-01' }],
    });
    renderDialog([payee(), jitaPayee]);

    expect(screen.getByText(HEK_HINT)).toBeInTheDocument();
    const estimated = screen.getByLabelText('Estimated value');
    expect(estimated).toHaveValue('40,000');

    await userEvent.click(screen.getByRole('combobox', { name: 'Payee' }));
    await userEvent.click(screen.getByRole('option', { name: 'Jita landlord' }));

    expect(screen.queryByText(HEK_HINT)).not.toBeInTheDocument();
    expect(screen.getByLabelText('Estimated value')).toHaveValue('100,000');
  });
});

describe('AssignDialog — saving', () => {
  it('shows the failure and stays open when the save fails', async () => {
    mockedCreate.mockResolvedValueOnce({ ok: false, reason: 'save-failed', cause: null });
    const onAssigned = vi.fn();
    renderDialog([payee()], undefined, row, onAssigned);

    await userEvent.click(screen.getByRole('button', { name: /^Assign( to |$)/ }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t save');
    expect(onAssigned).not.toHaveBeenCalled();
  });

  it('closes and reloads when the ore was claimed meanwhile', async () => {
    mockedCreate.mockResolvedValueOnce({ ok: false, reason: 'already-assigned', cause: null });
    const onAssigned = vi.fn();
    renderDialog([payee()], undefined, row, onAssigned);

    await userEvent.click(screen.getByRole('button', { name: /^Assign( to |$)/ }));

    expect(onAssigned).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('AssignDialog — prices unreachable (offline)', () => {
  const unpriced = () => new Map<number, number>([[ZEOLITES, 0]]);

  it('warns before saving a 0 ISK line that is unpriced because the fetch failed, and still allows Assign', async () => {
    const onAssigned = vi.fn();
    renderDialog([payee()], undefined, row, onAssigned, {
      unreachableHubs: new Set(['hek']),
      pricesFor: unpriced,
    });

    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(/Prices couldn't be loaded.*Zeolites/)
    );
    await userEvent.click(screen.getByRole('button', { name: 'Assign anyway' }));

    expect(mockedCreate).toHaveBeenCalledWith(expect.objectContaining({ estimatedValue: 0 }));
    expect(onAssigned).toHaveBeenCalledTimes(1);
  });

  it('does not warn when every line has a price', async () => {
    renderDialog([payee()], undefined, row, vi.fn(), { unreachableHubs: new Set(['hek']) });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it("does not warn when only another hub is unreachable (the Payee's own hub answered)", () => {
    renderDialog([payee()], undefined, row, vi.fn(), {
      unreachableHubs: new Set(['jita']),
      pricesFor: unpriced,
    });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('stops warning once the pilot types a value of their own', async () => {
    renderDialog([payee()], undefined, row, vi.fn(), {
      unreachableHubs: new Set(['hek']),
      pricesFor: unpriced,
    });
    await userEvent.type(screen.getByLabelText('Estimated value'), '5000');
    expect(screen.queryByText(/Prices couldn't be loaded/)).not.toBeInTheDocument();
  });
});
