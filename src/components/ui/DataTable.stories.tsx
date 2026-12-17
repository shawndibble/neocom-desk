import type { Meta, StoryObj } from '@storybook/react-vite';
import { DataTable, DataTableSortPicker, type DataTableColumn } from './DataTable';
import { ColumnPickerMenu } from './ColumnPickerMenu';
import { TableScroll } from './TableScroll';
import { userEvent, within } from 'storybook/test';

interface Row {
  name: string;
  quantity: number;
}

const columns: DataTableColumn<Row>[] = [
  { id: 'name', header: 'Item', render: (r) => r.name, sortValue: (r) => r.name },
  {
    id: 'quantity',
    header: 'Quantity',
    align: 'right',
    render: (r) => r.quantity.toLocaleString('en'),
    sortValue: (r) => r.quantity,
  },
];

const rows: Row[] = [
  { name: 'Tritanium', quantity: 120000 },
  { name: 'Pyerite', quantity: 45000 },
  { name: 'Mexallon', quantity: 8200 },
];

const meta = {
  title: 'ui/DataTable',
  component: DataTable,
  tags: ['autodocs'],
  args: { columns, rows, rowKey: (r: Row) => r.name, label: 'Materials' },
} satisfies Meta<typeof DataTable<Row>>;

export default meta;
type Story = StoryObj<typeof meta>;

/** @summary Rows with sortable columns. */
export const Sortable: Story = {};

/** @summary Opens already sorted by quantity, largest first. */
export const DefaultSorted: Story = {
  args: { defaultSort: { columnId: 'quantity', direction: 'desc' } },
};

const groupedRows: Row[] = [
  { name: 'Tritanium', quantity: 120000 },
  { name: 'Tritanium', quantity: 3000 },
  { name: 'Pyerite', quantity: 45000 },
  { name: 'Mexallon', quantity: 8200 },
  { name: 'Mexallon', quantity: 700 },
  { name: 'Mexallon', quantity: 50 },
];

/** @summary Groups ranked by `groupCompare` (most rows first) while the rows inside each stay in the column sort. */
export const GroupsOrderedByCompare: Story = {
  args: {
    rows: groupedRows,
    rowKey: (r: unknown) => `${(r as Row).name}:${(r as Row).quantity}`,
    defaultSort: { columnId: 'quantity', direction: 'desc' },
    groupBy: {
      key: (r: unknown) => (r as Row).name,
      renderHeader: (group: readonly unknown[]) =>
        `${(group[0] as Row | undefined)?.name} · ${group.length} rows`,
      defaultExpanded: () => true,
      allWidths: true,
      minSize: 1,
      groupCompare: (a: readonly unknown[], b: readonly unknown[]) => b.length - a.length,
    },
  },
};

const denseColumns = [
  { id: 'name', header: 'Item', render: (r: Row) => r.name, primary: true },
  {
    id: 'quantity',
    header: 'Quantity',
    render: (r: Row) => r.quantity.toLocaleString('en'),
    cardCorner: true,
  },
] as DataTableColumn<Row>[] as unknown as DataTableColumn<unknown>[];

const phone = { globals: { viewport: { value: 'phone390', isRotated: false } } } as const;

/** @summary Tighter rows for a long list. */
export const Compact: Story = { args: { density: 'compact' } };

/** @summary Phone cards: one labelled field per line, with a phone sort picker. */
export const PhoneCards: Story = {
  args: { stacked: true, mobileSort: true, stackSummary: '3 materials' },
  ...phone,
};

/** @summary Icon-only sort picker: a 36px icon button with the OS picker laid over it. */
export const SortPickerIconOnly: Story = {
  render: () => (
    <DataTableSortPicker
      iconOnly
      columns={columns}
      rows={rows}
      sort={{ columnId: 'quantity', direction: 'desc' }}
      onSortChange={() => {}}
    />
  ),
  ...phone,
};

/** @summary Phone cards with two short figures side by side, label above the value. */
export const PhoneCardsTwoColumns: Story = {
  args: { stacked: true, stackColumns: 2 },
  ...phone,
};

/** @summary Phone dense cards: two-line rows for scanning a long list. */
export const PhoneDenseCards: Story = {
  args: {
    stacked: true,
    stackLayout: 'dense',
    columns: denseColumns,
  },
  ...phone,
};

/** @summary Phone cards that open in place: a trailing chevron says so and turns when open. */
export const PhoneCardsExpandable: Story = {
  args: {
    stacked: true,
    expandableRow: {
      leadingIcon: true,
      initialKey: 'Pyerite',
      renderDetail: (r: unknown) => {
        const { name, quantity } = r as Row;
        return `${name}: ${quantity.toLocaleString('en')} units in stock.`;
      },
    },
  },
  ...phone,
};

/** @summary Keeps real columns on a phone and scrolls sideways; right when comparing across columns is the point. */
export const TableOnPhone: Story = { args: { responsive: 'table' }, ...phone };

const wideColumns = [
  ...columns,
  { id: 'unit', header: 'Unit price', align: 'right', render: () => '4.12 ISK' },
  {
    id: 'total',
    header: 'Total value',
    align: 'right',
    render: (r) => `${(r.quantity * 4.12).toLocaleString('en')} ISK`,
  },
  {
    id: 'hub',
    header: 'Trade hub',
    render: () => 'Jita IV - Moon 4 - Caldari Navy Assembly Plant',
  },
] as DataTableColumn<Row>[] as unknown as DataTableColumn<unknown>[];

/** @summary `TableScroll` around the table: a right-edge band shows while columns lie past it (§6c). */
export const TableOnPhoneEdgeFade: Story = {
  args: { responsive: 'table', columns: wideColumns },
  decorators: [
    (Story) => (
      <TableScroll>
        <Story />
      </TableScroll>
    ),
  ],
  ...phone,
};

interface SoldRow {
  name: string;
  quantity: number;
  sold: number;
}

const soldRows: SoldRow[] = [
  { name: 'Tritanium', quantity: 120000, sold: 0 },
  { name: 'Pyerite', quantity: 45000, sold: 0 },
  { name: 'Mexallon', quantity: 8200, sold: 0 },
];

const soldColumns: DataTableColumn<SoldRow>[] = [
  { id: 'name', header: 'Item', primary: true, render: (r) => r.name, sortValue: (r) => r.name },
  {
    id: 'quantity',
    header: 'Quantity',
    align: 'right',
    render: (r) => r.quantity.toLocaleString('en'),
    sortValue: (r) => r.quantity,
  },
  { id: 'sold', header: 'Sold', align: 'right', render: (r) => r.sold, sortValue: (r) => r.sold },
];

/** @summary `hideEmptyColumns`: Sold is 0 on every row so its column is dropped, and the Columns menu tags it "No data". */
export const HideEmptyColumns: Story = {
  args: {
    columns: soldColumns as unknown as DataTableColumn<unknown>[],
    rows: soldRows,
    rowKey: (r: unknown) => (r as SoldRow).name,
    hideEmptyColumns: true,
  },
  decorators: [
    (Story) => (
      <div className="flex flex-col items-end gap-2">
        <ColumnPickerMenu
          available={['quantity', 'sold']}
          visible={['quantity', 'sold']}
          columnsById={{ quantity: soldColumns[1], sold: soldColumns[2] }}
          rows={soldRows}
          onToggle={() => {}}
          buttonLabel="Columns"
          menuTitle="Columns"
        />
        <div className="w-full">
          <Story />
        </div>
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Columns' }));
  },
};
