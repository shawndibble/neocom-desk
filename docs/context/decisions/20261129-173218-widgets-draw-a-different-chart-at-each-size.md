# Scope decisions — Widgets draw a different chart at each size; Coming up is a ring, an agenda, then a timeline

_Recorded 2026-11-29._

- **A kind may draw a different chart at each size (`KindView.charts`, picked by `chartFor`).** A bigger widget shows a wider slice of the same question rather than the small chart stretched, following Apple's and SAP Fiori's widget guidance. `chart` stays the fallback, so a kind that gives no per-size chart keeps its single chart everywhere. A Full widget on a phone draws its Large chart, since a phone is no wider than Large.
- **Coming up gains a Chart view: a ring at Small, an agenda at Medium, a timeline from Large up (48 hours at Large, 7 days at Full).** The default view stays Table, so stored layouts are unchanged. A Gantt below half width is too thin to read, so Small and Medium don't get one.
- **On the timeline a clock is a bar only when ESI gives it a start** (skill level, industry job, PI extractor program). Every other clock is a diamond at its deadline, so no duration is invented. Clocks that overlap stack onto up to three rows of their lane, and the lane says "+N more" for the rest. Lanes are ordered by their soonest clock, and EVE downtime (11:00 to 11:15) is shaded.
- **The Small ring is a true fraction:** the share of the run done when the clock has a start, otherwise how far into the last 24 hours before the deadline we are. The line beside the ring says which it is.
- **A chart marked `wide` takes the full width at Large and Full.** It has no table beside it, because a timeline squeezed to 55% loses its time axis.
