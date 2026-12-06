import { describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { InventionDecryptorPanel } from './InventionDecryptorPanel';
import type { InventionDecryptorRow, InventionPlanModel } from './inventionPlanModel';

function row(patch: Partial<InventionDecryptorRow>): InventionDecryptorRow {
  return {
    decryptorTypeID: null,
    name: null,
    chance: 0.35,
    runs: 1,
    me: 2,
    te: 4,
    unitPrice: null,
    attemptCost: 1e6,
    costPerCopy: 3e6,
    costPerRun: 3e6,
    score: 3e6,
    auto: false,
    using: false,
    ...patch,
  };
}

function model(decryptors: InventionDecryptorRow[], picked: boolean): InventionPlanModel {
  return {
    rankFor: 'build',
    decryptors,
    using: decryptors.find((d) => d.using)!,
    decryptorPicked: picked,
  } as InventionPlanModel;
}

describe('InventionDecryptorPanel', () => {
  it('picks by hand: a decryptor by id, no decryptor as null, the Auto row back to Auto', async () => {
    const user = userEvent.setup();
    const onPick = vi.fn();
    const rows = [
      row({ decryptorTypeID: 34201, name: 'Parity Decryptor', auto: true, using: true }),
      row({ decryptorTypeID: 34202, name: 'Process Decryptor' }),
      row({}),
    ];
    render(
      <InventionDecryptorPanel
        model={model(rows, false)}
        productName="Ishtar"
        onRankForChange={() => {}}
        onPick={onPick}
      />
    );
    await user.click(screen.getByRole('button', { name: 'Use Process Decryptor' }));
    await user.click(screen.getByRole('button', { name: 'Use No decryptor' }));
    await user.click(screen.getByText('Parity Decryptor'));
    expect(onPick.mock.calls).toEqual([[34202], [null], [undefined]]);
    expect(screen.queryByRole('button', { name: 'Back to Auto' })).toBeNull();
  });

  it('shows Back to Auto under a hand pick', async () => {
    const user = userEvent.setup();
    const onPick = vi.fn();
    const rows = [
      row({ decryptorTypeID: 34201, name: 'Parity Decryptor', auto: true }),
      row({ decryptorTypeID: 34202, name: 'Process Decryptor', using: true }),
    ];
    render(
      <InventionDecryptorPanel
        model={model(rows, true)}
        productName="Ishtar"
        onRankForChange={() => {}}
        onPick={onPick}
      />
    );
    expect(screen.getByText(/You picked Process Decryptor/)).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Back to Auto' }));
    expect(onPick).toHaveBeenCalledWith(undefined);
  });
});
