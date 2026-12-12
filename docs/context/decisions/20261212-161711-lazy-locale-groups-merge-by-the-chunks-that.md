# Scope decisions — Lazy locale groups merge by the chunks that load them (issue #7419)

_Recorded 2026-12-12 · issue #7419._

- **Lazy locale keys are grouped by the dynamically imported chunks that reach them, then merged while that is cheaper than another file.** This replaces the "exactly the same files" grouping in `20260928-165955`; the rest of that decision stands. That rule made 335 locale groups for `/corp` (309 files measured in the browser, 2.34 s on a cold load, #7377).

- **Plain per-route grouping does not help.** The bundler already puts modules with the same set of loading chunks in one file, so only merging groups with _different_ sets reduces files. Grouping by section instead reached about 40 files but loaded several times the bytes.

- **The price of one file is `FILE_COST_BYTES` = 4096 raw bytes** (`src/i18n/localeSplit.ts`). Measured cost was about 6 ms per file; at the throttled 1.47 Mbps that is about 1.1 KB gzipped, about 4 KB raw. Two groups merge when the files saved are worth more than the bytes a chunk would load without needing them. On `/corp` the split plan gives 30 groups, for about 45 KB more raw strings.

- **The chunk graph only picks what to merge, never who imports.** A group is imported by every file that names any of its keys, so a dynamic import the scan misses costs efficiency, not a raw key.

- **Group ids are less stable.** Ids still come from the importing files, but one new key can now move a neighbouring group, so a release may re-download more locale files.
