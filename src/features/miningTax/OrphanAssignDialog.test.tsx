import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@/i18n';
import type { MiningTaxAssignmentRecord } from '@/db';
import { OrphanAssignDialog } from './OrphanAssignDialog';

const entry = (id: string, date: string, groupId?: string): MiningTaxAssignmentRecord => ({
  id,
  characterId: 1,
  date,
  solarSystemId: 30003838,
  payeeId: 'dead',
  oreLines: [],
  taxPct: 7,
  estimatedValue: 1000,
  taxOwed: 70,
  status: 'outstanding',
  updatedAt: 1,
  ...(groupId ? { groupId } : {}),
});

describe('OrphanAssignDialog', () => {
  it('ticks the days of a Combined Entry together and dismisses only the ticked', async () => {
    const user = userEvent.setup();
    const onDismiss = vi.fn().mockResolvedValue({ ok: true, value: undefined });
    render(
      <OrphanAssignDialog
        entries={[
          entry('a1', '2026-10-10', 'g'),
          entry('a2', '2026-10-11', 'g'),
          entry('a3', '2026-10-12'),
        ]}
        names={{ systemNames: new Map([[30003838, 'Efa']]), characterNames: new Map() }}
        payees={[]}
        payments={[]}
        onClose={vi.fn()}
        onChanged={vi.fn()}
        onDismiss={onDismiss}
      />
    );

    await user.click(screen.getByRole('checkbox', { name: 'Include 2026-10-10' }));

    expect(screen.getByRole('checkbox', { name: 'Include 2026-10-11' })).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Include 2026-10-12' })).toBeChecked();
    await user.click(screen.getByRole('button', { name: 'No Payee: dismiss them' }));
    await user.click(screen.getByRole('button', { name: 'Dismiss 1' }));
    expect(onDismiss).toHaveBeenCalledWith([expect.objectContaining({ id: 'a3' })]);
  });
});
