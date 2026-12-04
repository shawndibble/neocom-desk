import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { Bullet } from './Bullet';
import { HBars } from './HBars';
import { Sparklines } from './Sparklines';
import { cellWidths, fittedCells } from './richRows';
import type { BulletChartModel, HBarsChartModel, SparkChartModel } from './types';

const cellsOf = (root: ParentNode) =>
  [...root.querySelectorAll('[data-row]')].map((row) =>
    [...row.querySelectorAll('[data-cell]')].map((cell) => cell.textContent)
  );

const hbars: HBarsChartModel = {
  kind: 'hbars',
  summary: '',
  rows: [
    { key: 'a', label: 'Sisters of EVE', share: 1, text: '120K', cells: ['60%'], to: '/lp/1' },
    { key: 'b', label: 'Federal Navy', share: 0.5, text: '60K', cells: ['30%'], to: '/lp/2' },
  ],
};

describe('rich chart rows', () => {
  it('says how many HBars rows the cap hides, and nothing when none are hidden', () => {
    const { rerender } = render(
      <MemoryRouter>
        <HBars model={hbars} maxRows={1} />
      </MemoryRouter>
    );
    expect(screen.getByText('overview.widgets.moreRows')).toBeTruthy();
    rerender(
      <MemoryRouter>
        <HBars model={hbars} maxRows={2} />
      </MemoryRouter>
    );
    expect(screen.queryByText('overview.widgets.moreRows')).toBeNull();
  });

  it('prints each row’s cells after its figure, right-aligned like a table column', () => {
    const { container } = render(
      <MemoryRouter>
        <HBars model={hbars} maxRows={6} />
      </MemoryRouter>
    );
    expect(cellsOf(container)).toEqual([['60%'], ['30%']]);
    const style = container.querySelector<HTMLElement>('[data-row]')!.style.gridTemplateColumns;
    expect(style.split(' ')).toHaveLength(5);
  });

  it('keeps a row that links somewhere clickable, and the list readable once it links', () => {
    const { container } = render(
      <MemoryRouter>
        <HBars model={hbars} maxRows={6} />
      </MemoryRouter>
    );
    expect(screen.getByRole('link', { name: 'Sisters of EVE' })).toHaveAttribute('href', '/lp/1');
    expect(container.firstElementChild).not.toHaveAttribute('aria-hidden');
  });

  it('confines a linked row’s click overlay to the row itself', () => {
    const { container } = render(
      <MemoryRouter>
        <HBars model={hbars} maxRows={6} />
      </MemoryRouter>
    );
    const link = screen.getByRole('link', { name: 'Sisters of EVE' });
    expect(link.closest('[data-row]')).toHaveClass('relative');
    expect(container.firstElementChild).not.toHaveClass('relative');
  });

  it('leaves a plain row list hidden from assistive tech, as every chart drawing is', () => {
    const plain: HBarsChartModel = {
      ...hbars,
      rows: hbars.rows.map(({ key, label, share, text }) => ({ key, label, share, text })),
    };
    const { container } = render(<HBars model={plain} maxRows={6} />);
    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true');
    expect(cellsOf(container)).toEqual([[], []]);
    expect(
      container.querySelector<HTMLElement>('[data-row]')!.style.gridTemplateColumns.split(' ')
    ).toHaveLength(3);
  });

  it('exposes only the link label of a linked row, so the summary stays the text route for the figures', () => {
    const { container } = render(
      <MemoryRouter>
        <HBars model={hbars} maxRows={6} />
      </MemoryRouter>
    );
    const link = screen.getByRole('link', { name: 'Sisters of EVE' });
    expect(link).toHaveClass('truncate');
    const row = container.querySelector('[data-row]')!;
    for (const child of row.children) {
      if (child !== link) expect(child).toHaveAttribute('aria-hidden', 'true');
    }
  });

  it('links a bullet row like a bar row, on the same frame', () => {
    const linked: BulletChartModel = {
      kind: 'bullet',
      summary: '',
      rows: [
        { key: 'a', label: 'Ada', value: 3, max: 30, color: 'accent', text: '3', to: '/a' },
        { key: 'b', label: 'Bo', value: 9, max: 30, color: 'accent', text: '9' },
      ],
    };
    const { container } = render(
      <MemoryRouter>
        <Bullet model={linked} />
      </MemoryRouter>
    );
    expect(screen.getByRole('link', { name: 'Ada' })).toHaveAttribute('href', '/a');
    expect(container.querySelector('[data-layout="rows"]')).not.toHaveAttribute('aria-hidden');
    const [first, second] = [...container.querySelectorAll<HTMLElement>('[data-row]')];
    expect(first!.style.gridTemplateColumns).toBe(second!.style.gridTemplateColumns);
  });

  it('draws cells on sparkline and bullet rows too', () => {
    const spark: SparkChartModel = {
      kind: 'spark',
      summary: '',
      rows: [
        {
          key: 'trit',
          label: 'Tritanium',
          values: [1, 2, 3],
          text: '+4%',
          cells: ['5.1', '4.9–5.3'],
        },
      ],
    };
    const bullet: BulletChartModel = {
      kind: 'bullet',
      summary: '',
      rows: [
        {
          key: 'a',
          label: 'Ada',
          value: 3,
          max: 30,
          color: 'accent',
          text: '1M · 3 days',
          cells: ['4 entries'],
        },
        {
          key: 'b',
          label: 'Bo',
          value: 9,
          max: 30,
          color: 'accent',
          text: '2M · 9 days',
          cells: ['1 entry'],
        },
      ],
    };
    expect(cellsOf(render(<Sparklines model={spark} maxRows={8} />).container)).toEqual([
      ['5.1', '4.9–5.3'],
    ]);
    const { container } = render(<Bullet model={bullet} />);
    expect([...container.querySelectorAll('[data-cell]')].map((c) => c.textContent)).toEqual([
      '4 entries',
      '1 entry',
    ]);
  });
});

describe('fitting rich cells to the width', () => {
  it('measures each cell column by its widest text', () => {
    const [narrow, wide] = cellWidths([{ cells: ['1%', '1.2M–3.4M'] }, { cells: ['12%'] }]);
    expect(narrow).toBeLessThan(wide!);
  });

  it('drops trailing cells that do not fit, never a middle one, and keeps all before the width is known', () => {
    expect(fittedCells([40, 60, 80], 210)).toEqual([40, 60, 80]);
    expect(fittedCells([40, 60, 80], 120)).toEqual([40, 60]);
    expect(fittedCells([40, 60, 80], 30)).toEqual([]);
    expect(fittedCells([40, 60, 80], null)).toEqual([40, 60, 80]);
  });
});
