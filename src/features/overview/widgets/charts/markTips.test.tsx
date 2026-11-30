import { fireEvent, render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { Agenda } from './Agenda';
import { Donut } from './Donut';
import { HBars } from './HBars';
import { StackRows } from './StackRows';
import type { AgendaChartModel, HBarsChartModel } from './types';

const NOW = Date.UTC(2026, 11, 3, 14, 5);
const HOUR = 3_600_000;
const tipText = () => document.body.querySelector<HTMLElement>('[data-chart-tip]')?.textContent;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});
afterEach(() => vi.useRealTimers());

const rows = (to?: string): HBarsChartModel => ({
  kind: 'hbars',
  summary: '',
  rows: [{ key: 'a', label: 'Sisters of EVE', share: 1, text: '120K', ...(to && { to }) }],
});

describe('a rich row tooltip', () => {
  it('opens a linked row on mouse hover but not on a tap, so the tap only navigates', () => {
    const { container } = render(
      <MemoryRouter>
        <HBars model={rows('/lp/1')} maxRows={6} />
      </MemoryRouter>
    );
    const row = container.querySelector<HTMLElement>('[data-row]')!;
    fireEvent.pointerDown(row, { pointerType: 'touch' });
    fireEvent.pointerEnter(row, { pointerType: 'touch' });
    expect(tipText()).toBeUndefined();
    fireEvent.pointerEnter(row, { pointerType: 'mouse' });
    expect(tipText()).toContain('Sisters of EVE');
  });

  it('opens a row that does not link on a tap', () => {
    const { container } = render(<HBars model={rows()} maxRows={6} />);
    fireEvent.pointerDown(container.querySelector<HTMLElement>('[data-row]')!, {
      pointerType: 'touch',
    });
    expect(tipText()).toContain('120K');
  });

  it('hides the bubble from screen readers, which read the summary and Table instead', () => {
    const { container } = render(<HBars model={rows()} maxRows={6} />);
    fireEvent.pointerEnter(container.querySelector<HTMLElement>('[data-row]')!, {
      pointerType: 'mouse',
    });
    const tip = document.body.querySelector('[data-chart-tip]')!;
    expect(tip.closest('[aria-hidden="true"]')).not.toBeNull();
  });
});

describe('an agenda row tooltip', () => {
  it('gives the row its kind, exact time and countdown', () => {
    const model: AgendaChartModel = {
      kind: 'agenda',
      summary: '',
      days: [
        {
          key: 'd',
          label: 'Tomorrow',
          rows: [
            {
              key: 'fuel',
              label: 'Efa VII - Sotiyo',
              when: '1d 2h',
              clock: 'structureFuel',
              tone: 'watch',
              atMs: NOW + 26 * HOUR,
            },
          ],
        },
      ],
    };
    const { container } = render(<Agenda model={model} maxRows={6} />);
    fireEvent.pointerEnter(container.querySelector<HTMLElement>('[data-tip-mark="fuel"]')!, {
      pointerType: 'mouse',
    });
    const text = tipText()!;
    expect(text).toContain('Efa VII - Sotiyo');
    expect(text).toContain('Structure fuel');
    expect(text).toMatch(/WhenFri, Dec 4, 2026, 4:05\sPM local/);
    expect(text).toContain('In1d 2h');
  });
});

describe('part tooltips', () => {
  it('reads a donut segment as its value and share', () => {
    const { container } = render(
      <Donut
        model={{
          kind: 'donut',
          parts: [
            { key: 'sell', label: 'Sell', value: 3, color: 's1' },
            { key: 'buy', label: 'Buy', value: 1, color: 's2' },
          ],
          centre: '4',
          centreNote: 'open',
          summary: '',
        }}
        size={56}
      />
    );
    fireEvent.pointerEnter(container.querySelector<HTMLElement>('circle[data-tip-mark="sell"]')!, {
      pointerType: 'mouse',
    });
    expect(tipText()).toBe('SellValue3Share75%');
  });

  it('leaves a donut drawn as a glyph, with no legend, without tooltips', () => {
    const { container } = render(
      <Donut
        model={{
          kind: 'donut',
          parts: [{ key: 'done', label: '', value: 0.5, color: 's1' }],
          of: 1,
          centre: '',
          centreNote: '',
          summary: '',
        }}
        size={24}
        legend={false}
      />
    );
    expect(container.querySelector('[data-tip-mark]')).toBeNull();
  });

  it('reads a stacked row as each part’s share, named by the legend', () => {
    const { container } = render(
      <StackRows
        model={{
          kind: 'stackRows',
          summary: '',
          rows: [
            {
              key: 'jita',
              label: 'Jita',
              text: '4',
              parts: [
                { key: 'ok', value: 3, color: 'accent' },
                { key: 'low', value: 1, color: 's4' },
              ],
            },
          ],
          legend: [
            { key: 'ok', label: 'Stocked', value: 3, text: '3', color: 'accent' },
            { key: 'low', label: 'Low', value: 1, text: '1', color: 's4' },
          ],
        }}
        maxRows={6}
      />
    );
    fireEvent.pointerEnter(container.querySelector<HTMLElement>('[data-tip-mark="jita"]')!, {
      pointerType: 'mouse',
    });
    expect(tipText()).toBe('JitaTotal4Stocked75%Low25%');
  });
});
