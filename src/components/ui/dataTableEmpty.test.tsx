import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { ColumnPickerMenu } from './ColumnPickerMenu';
import { DataTable, type DataTableColumn } from './DataTable';
import { emptyColumnIds } from './dataTableEmpty';

vi.mock('@/features/character/useCharacters', () => ({ useCharacterCount: () => 1 }));

interface Row {
  id: number;
  name: string;
  sold: number;
  note: string;
  region: string;
}

const rows: Row[] = [
  { id: 1, name: 'Tritanium', sold: 0, note: '-', region: 'Forge' },
  { id: 2, name: 'Pyerite', sold: 0, note: '-', region: 'Forge' },
];

const columns: DataTableColumn<Row>[] = [
  { id: 'name', header: 'Name', primary: true, sortValue: (r) => r.name, render: (r) => r.name },
  { id: 'sold', header: 'Sold', align: 'right', sortValue: (r) => r.sold, render: (r) => r.sold },
  { id: 'note', header: 'Note', sortValue: (r) => r.note, render: (r) => r.note },
  { id: 'rank', header: 'Rank', sortValue: () => 0, render: () => 'Open' },
  { id: 'region', header: 'Region', sortValue: (r) => r.region, render: (r) => r.region },
  { id: 'actions', header: 'Actions', render: () => '...' },
];

describe('emptyColumnIds', () => {
  it('flags columns where every row is blank, 0 or a dash', () => {
    expect([...emptyColumnIds(columns, rows)].sort()).toEqual(['note', 'sold']);
  });

  it('keeps a column when any row has a value', () => {
    const mixed = [...rows, { id: 3, name: 'Mexallon', sold: 4, note: '-', region: 'Forge' }];
    expect([...emptyColumnIds(columns, mixed)]).toEqual(['note']);
  });

  it('flags nothing without rows', () => {
    expect(emptyColumnIds(columns, []).size).toBe(0);
  });
});

describe('hideEmptyColumns', () => {
  it('drops all-blank columns only when asked', () => {
    const { rerender } = render(
      <DataTable label="t" columns={columns} rows={rows} rowKey={(r) => r.id} />
    );
    expect(screen.getByRole('columnheader', { name: /sold/i })).toBeInTheDocument();
    rerender(
      <DataTable label="t" columns={columns} rows={rows} rowKey={(r) => r.id} hideEmptyColumns />
    );
    expect(screen.queryByRole('columnheader', { name: /sold/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: /note/i })).not.toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: /region/i })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: /actions/i })).toBeInTheDocument();
  });
});

describe('column picker empty tag', () => {
  it('tags a shown column that has no data', async () => {
    const byId = Object.fromEntries(columns.map((c) => [c.id, c])) as never;
    render(
      <ColumnPickerMenu
        available={['sold', 'region']}
        visible={['sold', 'region']}
        columnsById={byId}
        rows={rows}
        onToggle={() => {}}
        buttonLabel="Columns"
        menuTitle="Columns"
      />
    );
    await userEvent.setup().click(screen.getByRole('button', { name: 'Columns' }));
    expect(screen.getAllByText('No data')).toHaveLength(1);
    expect(screen.getByRole('menuitemcheckbox', { name: /sold/i })).toHaveTextContent('No data');
  });
});
