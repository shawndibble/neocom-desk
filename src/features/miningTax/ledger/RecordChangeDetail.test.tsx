import { describe, expect, it } from 'vitest';
import '@/i18n';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { RecordChangeDetail } from './RecordChangeDetail';

describe('RecordChangeDetail', () => {
  it('lists only what an Assignment change moved', () => {
    const terms = (taxPct: number, quantity: number) => ({
      payeeId: 'p',
      taxPct,
      taxOwed: 100,
      oreLines: [
        { typeId: 1, quantity: 10 },
        { typeId: 2, quantity },
      ],
    });
    render(
      <MemoryRouter>
        <RecordChangeDetail
          change={
            {
              id: 'x',
              reason: 'fixMyRecords',
              date: '2026-11-20',
              at: 0,
              assignments: [{ assignmentId: 'a', before: terms(5, 30), after: terms(8, 20) }],
            } as never
          }
          typeNames={
            new Map([
              [1, 'Zeolites'],
              [2, 'Coesite'],
            ])
          }
        />
      </MemoryRouter>
    );
    expect(screen.getByText('5% → 8%')).toBeInTheDocument();
    expect(screen.getByText('30 → 20')).toBeInTheDocument();
    expect(screen.queryByText('Zeolites')).toBeNull();
    expect(screen.queryByText('Tax')).toBeNull();
  });
});
