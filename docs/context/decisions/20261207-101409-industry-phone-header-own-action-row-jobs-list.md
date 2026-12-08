# Scope decisions — Industry phone header: own action row, jobs list open on load (issue #7208)

_Recorded 2026-12-07 · issue #7208._

- **On a phone, a `scope` header may pass `actionsOwnRow`.** The picker and buttons then take their own row under the title, so the `<h1>` reads in full. This is the one exception to decision `20261022-123837`'s one-line lock, and Industry uses it; the cluster still never wraps.
- **On a phone, Active Jobs opens its list on load when there are jobs.** The pilot opens Industry to check jobs, so the rows come first; a tap on the caret still wins, and with no jobs the compact card stays. Desktop is unchanged.
