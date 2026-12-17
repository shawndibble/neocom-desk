# Scope decisions — Tables hide a column when every row is empty; the picker tags it No data

_Recorded 2026-12-17._

- **A table opted in with `hideEmptyColumns` drops a column when every row is blank in it.** Blank is judged from the column's `sortValue`: undefined, `''` or a dash, and `0` only in a right-aligned (numeric) column, because rank and enum columns sort on `0` for a real first value (Member, Open, Out). A column with one real value, or one uniform real value (every row "Jita"), stays. Columns without a `sortValue`, and `primary`, `stickyStart`, `cardCorner` and `cardActions` columns, never hide. Zero rows hides nothing, so loading and empty states keep their headers.
- **Render-only.** The stored column choice is untouched, so the column returns as soon as a row has data.
- **The Columns picker tags a ticked-but-hidden column "No data"** (`emptyColumnIds`, `src/components/ui/dataTableEmpty.ts`, shared with the table) when it is given the same `rows` as the table.
- **Not yet wired:** tables whose picker lives apart from the table with stub columns (Corp Roster, Shared Blueprints, Member Claims), and the pickers in ProductionColumnPicker, TaxColumnPicker, Loyalty, Hauling, Appraisal, Characters and Contacts. They keep their columns until the picker can see the rows.
