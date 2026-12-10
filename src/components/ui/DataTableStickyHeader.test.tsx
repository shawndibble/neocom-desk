import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { PHONE_QUERY } from '@/lib/useIsPhone';
import { stubViewport } from '@/test/viewport';
import { DataTable, type DataTableColumn } from './DataTable';
import { tableOffsetInScroller } from './useStickyTableHeader';

interface Row {
  id: number;
  item: string;
}

const rows: Row[] = [
  { id: 1, item: 'Tritanium' },
  { id: 2, item: 'Pyerite' },
];
const columns: DataTableColumn<Row>[] = [
  {
    id: 'item',
    header: 'Item',
    stickyStart: true,
    sortValue: (row) => row.item,
    render: (r) => r.item,
  },
];

const realRect = HTMLElement.prototype.getBoundingClientRect;

function phone(matches: boolean) {
  stubViewport((media) => matches && media === PHONE_QUERY);
}

function headerScrolledAway() {
  HTMLElement.prototype.getBoundingClientRect = function () {
    const rect = (top: number, height: number) =>
      ({ top, height, bottom: top + height, left: 0, right: 300, width: 300 }) as DOMRect;
    if (this.tagName === 'THEAD') return rect(-50, 30);
    if (this.tagName === 'TABLE') return rect(-50, 450);
    return rect(0, 0);
  };
}

describe('DataTable sticky header on a phone', () => {
  beforeEach(headerScrolledAway);
  afterEach(() => {
    HTMLElement.prototype.getBoundingClientRect = realRect;
    document.documentElement.style.scrollPaddingTop = '';
  });

  it('pins a copy of the header of a table-mode table once the real one scrolls away', () => {
    phone(true);
    render(
      <DataTable
        label="Items"
        columns={columns}
        rows={rows}
        rowKey={(r) => r.id}
        responsive="table"
      />
    );
    const copy = screen.getByTestId('dt-sticky-header');
    expect(copy).toHaveAttribute('aria-hidden', 'true');
    expect(copy).toHaveTextContent('Item');
    expect(copy.querySelector('button')).toHaveAttribute('tabindex', '-1');
  });

  it('reserves the header height so a focused row clears the copy', () => {
    phone(true);
    render(
      <DataTable
        label="Items"
        columns={columns}
        rows={rows}
        rowKey={(r) => r.id}
        responsive="table"
      />
    );
    expect(document.documentElement.style.scrollPaddingTop).toBe('30px');
  });

  it('adds nothing to a stacked table: cards have no header row', () => {
    phone(true);
    render(<DataTable label="Items" columns={columns} rows={rows} rowKey={(r) => r.id} />);
    expect(screen.queryByTestId('dt-sticky-header')).toBeNull();
  });

  it('adds nothing at desktop width', () => {
    phone(false);
    render(
      <DataTable
        label="Items"
        columns={columns}
        rows={rows}
        rowKey={(r) => r.id}
        responsive="table"
      />
    );
    expect(screen.queryByTestId('dt-sticky-header')).toBeNull();
  });

  it('adds nothing while the real header is still in view', () => {
    phone(true);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      top: 10,
      height: 30,
      bottom: 500,
      left: 0,
      right: 300,
      width: 300,
    } as DOMRect);
    render(
      <DataTable
        label="Items"
        columns={columns}
        rows={rows}
        rowKey={(r) => r.id}
        responsive="table"
      />
    );
    expect(screen.queryByTestId('dt-sticky-header')).toBeNull();
  });

  it('lays a translucent panel fill over the page colour so rows do not show through', () => {
    phone(true);
    render(
      <div style={{ backgroundColor: 'rgba(10, 20, 30, 0.85)' }}>
        <DataTable
          label="Items"
          columns={columns}
          rows={rows}
          rowKey={(r) => r.id}
          responsive="table"
        />
      </div>
    );
    const background = screen.getByTestId('dt-sticky-header').style.background;
    expect(background).toContain('linear-gradient');
    expect(background).toContain('var(--color-bg)');
  });

  it('keeps an opaque fill whose blue channel is 0 as it is', () => {
    phone(true);
    render(
      <div style={{ backgroundColor: 'rgb(255, 128, 0)' }}>
        <DataTable
          label="Items"
          columns={columns}
          rows={rows}
          rowKey={(r) => r.id}
          responsive="table"
        />
      </div>
    );
    expect(screen.getByTestId('dt-sticky-header').style.background).toContain('rgb(255, 128, 0)');
    expect(screen.getByTestId('dt-sticky-header').style.background).not.toContain(
      'linear-gradient'
    );
  });

  it('offsets the pinned copy by the padding between a scroller and its table', () => {
    phone(true);
    HTMLElement.prototype.getBoundingClientRect = function () {
      const rect = (top: number, left: number, height: number) =>
        ({ top, height, bottom: top + height, left, right: left + 300, width: 300 }) as DOMRect;
      if (this.tagName === 'THEAD') return rect(-50, 14, 30);
      if (this.tagName === 'TABLE') return rect(-50, 14, 450);
      return rect(0, 0, 0);
    };
    render(
      <div style={{ overflowX: 'auto', overflowY: 'auto', padding: 14 }}>
        <DataTable
          label="Items"
          columns={columns}
          rows={rows}
          rowKey={(r) => r.id}
          responsive="table"
        />
      </div>
    );
    const copy = screen.getByTestId('dt-sticky-header');
    expect(copy.style.left).toBe('0px');
    expect(copy.style.paddingLeft).toBe('14px');
    expect(copy.querySelector('table')?.style.marginLeft).toBe('0px');
  });
});

describe('tableOffsetInScroller', () => {
  it('is the padding before the table when the scroller is not scrolled', () => {
    expect(tableOffsetInScroller(34, 20, 0, 0)).toBe(14);
  });

  it('adds back the distance scrolled so the offset is a position in the content', () => {
    expect(tableOffsetInScroller(-46, 20, 0, 80)).toBe(14);
  });

  it('ignores the scroller border, which is outside its scrollport', () => {
    expect(tableOffsetInScroller(35, 20, 1, 0)).toBe(14);
  });
});
