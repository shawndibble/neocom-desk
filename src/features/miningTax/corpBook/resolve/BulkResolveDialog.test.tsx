import { beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { BookRowView } from '@/engine/corpTaxBook/personal';

const submit = vi.hoisted(() => ({
  tellNotPaying: vi.fn(async () => ({ status: 'sent', to: [9], fellBackToCeo: false })),
  tellNotOwed: vi.fn(async () => ({ status: 'no-scope' })),
  sendProof: vi.fn(),
  countHeldDonations: vi.fn(async () => undefined),
}));
vi.mock('./resolveSubmit', () => submit);

import { BulkResolveDialog } from './BulkResolveDialog';
import { conflictTarget, type ResolveTarget } from './targets';

const day = (date: string, corporationId = 1, over: Partial<BookRowView> = {}) =>
  ({
    state: 'conflict',
    date,
    corporationId,
    corpName: corporationId === 1 ? 'Bureau' : 'Brass',
    characterId: 7,
    recordKey: `${corporationId}:7:${date}`,
    oreLines: [{ typeId: 45490, quantity: 100 }],
    billed: 1_000_000,
    ...over,
  }) as unknown as BookRowView;

const targets = [
  conflictTarget(day('2026-11-06'), 'Rock Hound'),
  conflictTarget(day('2026-11-07', 2), 'Marta'),
  conflictTarget(day('2026-11-08')),
];
const mailOf = (target: ResolveTarget) => ({
  characterId: target.problem.characterId,
  memberName: 'Kestrel',
  corporationId: target.problem.corporationId,
  corpName: target.problem.corpName,
  contact: undefined,
});

function open(list: readonly ResolveTarget[] = targets) {
  const props = {
    targets: list,
    mailOf,
    onHide: vi.fn<(key: string) => Promise<undefined>>(async () => undefined),
    onSent: vi.fn(),
    onClose: vi.fn(),
  };
  render(<BulkResolveDialog {...props} />);
  return props;
}

describe('BulkResolveDialog', () => {
  beforeEach(() => vi.clearAllMocks());

  it('lists every day and offers the choices each day offers, telling the corporation first', () => {
    open();
    expect(screen.getByRole('heading', { name: 'Resolve 3 Conflicts the same way' })).toBeVisible();
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      expect.stringMatching(/^2026-11-06 · Bureau · 1M/),
      expect.stringMatching(/^2026-11-07 · Brass · 1M/),
      expect.stringMatching(/^2026-11-08 · Bureau · 1M/),
    ]);
    expect(
      screen.getByRole('radio', { name: /It went to another Payee — tell each corporation/ })
    ).toBeChecked();
    expect(screen.getByRole('radio', { name: /Not paying/ })).not.toBeChecked();
    expect(screen.queryByRole('radio', { name: /Fix my records/ })).toBeNull();
  });

  it('tells each day its own corporation and Payee, through the one-day path', async () => {
    const user = userEvent.setup();
    const props = open();
    await user.type(screen.getByRole('textbox', { name: /Add a note/ }), 'Gave it to my Payee');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByText('Done for all 3 days.')).toBeInTheDocument();
    expect(submit.tellNotOwed).toHaveBeenCalledTimes(3);
    expect(submit.tellNotOwed).toHaveBeenNthCalledWith(
      2,
      mailOf(targets[1]),
      targets[1].problem.row,
      'Gave it to my Payee',
      'Marta'
    );
    expect(submit.tellNotOwed).toHaveBeenNthCalledWith(
      3,
      mailOf(targets[2]),
      targets[2].problem.row,
      'Gave it to my Payee',
      undefined
    );
    expect(props.onSent).toHaveBeenCalledOnce();
  });

  it('hides every day without sending anything', async () => {
    const user = userEvent.setup();
    const props = open();
    await user.click(screen.getByRole('radio', { name: /Not paying/ }));
    await user.click(screen.getByRole('button', { name: 'Hide it' }));
    expect(await screen.findByText('Done for all 3 days.')).toBeInTheDocument();
    expect(props.onHide.mock.calls.map(([key]) => key)).toEqual(targets.map((x) => x.hideKey));
    expect(submit.tellNotPaying).not.toHaveBeenCalled();
    expect(props.onSent).not.toHaveBeenCalled();
  });

  it('keeps the days that went through and names the ones that failed', async () => {
    const user = userEvent.setup();
    submit.tellNotOwed.mockRejectedValueOnce(new Error('offline'));
    const props = open();
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(
      await screen.findByText(/Done for 2 of 3 days\. These didn't reach the book/)
    ).toBeInTheDocument();
    expect(screen.getByRole('listitem')).toHaveTextContent(/^2026-11-06 · Bureau · 1M/);
    expect(submit.tellNotOwed).toHaveBeenCalledTimes(3);
    expect(props.onSent).toHaveBeenCalledOnce();
  });

  it('cannot be cancelled while the days are going through', async () => {
    const user = userEvent.setup();
    let release = () => {};
    submit.tellNotOwed.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          release = () => resolve({ status: 'no-scope' });
        })
    );
    const props = open();
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByText('0 of 3 done')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(props.onClose).not.toHaveBeenCalled();
    release();
    expect(await screen.findByText('Done for all 3 days.')).toBeInTheDocument();
  });

  it('offers only hiding when one day has no book record to name', () => {
    open([...targets, conflictTarget(day('2026-11-09', 1, { recordKey: undefined }))]);
    expect(screen.getByRole('radio', { name: /Not paying/ })).toBeChecked();
    expect(screen.queryByRole('radio', { name: /tell each corporation/ })).toBeNull();
    expect(screen.queryByRole('checkbox', { name: /Tell each corporation why/ })).toBeNull();
  });

  describe('leaving with typed mail text', () => {
    const close = () => screen.getByRole('button', { name: 'Close' });
    const prompt = () => screen.queryByText('Discard what you typed?');

    it('asks first, keeps the text on Keep editing and closes on Discard', async () => {
      const user = userEvent.setup();
      const props = open();
      const note = screen.getByRole('textbox', { name: /Add a note/ });
      await user.type(note, 'Gave it to my Payee');
      await user.click(close());
      expect(prompt()).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Keep editing' }));
      expect(props.onClose).not.toHaveBeenCalled();
      expect(note).toHaveValue('Gave it to my Payee');
      await user.click(close());
      await user.click(screen.getByRole('button', { name: 'Discard' }));
      expect(props.onClose).toHaveBeenCalledTimes(1);
    });

    it('closes at once when nothing was typed', async () => {
      const user = userEvent.setup();
      const props = open();
      await user.click(close());
      expect(prompt()).toBeNull();
      expect(props.onClose).toHaveBeenCalledTimes(1);
    });

    it('neither asks nor closes while sending', async () => {
      const user = userEvent.setup();
      submit.tellNotOwed.mockReturnValueOnce(new Promise(() => {}));
      const props = open();
      await user.type(screen.getByRole('textbox', { name: /Add a note/ }), 'x');
      await user.click(screen.getByRole('button', { name: 'Send' }));
      await user.click(close());
      expect(prompt()).toBeNull();
      expect(props.onClose).not.toHaveBeenCalled();
    });
  });
});
