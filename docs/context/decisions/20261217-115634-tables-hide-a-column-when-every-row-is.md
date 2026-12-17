# Scope decisions — Tables hide a column when every row is empty; the picker tags it No data

_Recorded 2026-12-17._

- **A table opted in with `hideEmptyColumns` drops a column when every row is blank in it.** Blank is judged from the column's `sortValue`: undefined, `''` or a dash, and `0` only in a right-aligned (numeric) column, because rank and enum columns sort on `0` for a real first value (Member, Open, Out). A column with one real value, or one uniform real value (every row "Jita"), stays. Columns without a `sortValue`, and `primary`, `stickyStart`, `cardCorner` and `cardActions` columns, never hide. Zero rows hides nothing, so loading and empty states keep their headers.
- **Render-only.** The stored column choice is untouched, so the column returns as soon as a row has data.
- **The Columns picker tags a ticked-but-hidden column "No data"** (`emptyColumnIds`, `src/components/ui/dataTableEmpty.ts`, shared with the table) when it is given the same `rows` as the table.
- **Left out on purpose:** Build Plan Compare (a blank there can mean a row is still loading), Characters (its Star column is a control that sorts on a flag, so it would vanish until someone stars a character), the SRP Officer Queue (its Amount input) and the Corp Assets item table (its Target cell): a column that holds the control for entering data must stay even when no row has a value yet.
- **Not wired yet:** Players view, Member Claims, Shared Blueprints, Mining Tax, Contacts across characters and the Hauling loop picker. Their pickers use stub columns apart from the table.
