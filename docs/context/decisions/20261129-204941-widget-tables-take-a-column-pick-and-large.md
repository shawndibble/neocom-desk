# Scope decisions — Widget tables take a column pick, and Large shows six

_Recorded 2026-11-29._

- **A widget whose view draws a table with more than two columns offers Columns in its ⋯ menu: a submenu of checkboxes, one per column after the first, and Default columns.** It is the widget menu's existing filter pattern (the calendar's Types submenu), not the page tables' `ColumnPickerMenu`, which is a standalone button for a `DataTable`. The first column is the row's name and always shows.
- **The pick is an ordered list of column keys on the widget (`columns`), synced with the layout.** Ticking adds a key at the end; the order is the priority when the widget's size cannot show them all. An empty list means the table's own priority order. A key the table no longer has is ignored; if none is left, the default returns.
- **The column budget per size is Small 2, Medium 4, Large 6, Full all, counting the first column.** Large used to show every column; six keeps a half-width card readable, and a pick decides which six. The beside-chart table at Large and Full follows the pick too.
- **The checkboxes show the pick, not what fits.** A hint under them says how many this size shows ("This size shows the first N ticked"), so ticking a column the size cannot fit is never a silent no-op.
- **Sparkline and delta cells wait for the per-kind designs that feed them.** A bar cell (`bar`) and good / caution / bad tones already exist; a sparkline needs a history series per row, which only the Price watch and Market trend redesigns will provide.
