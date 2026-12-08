# Scope decisions — Hauling route row: Category and Mode sort after the funnel below xl

_Recorded 2026-12-07._

- **Below xl, Category and Mode carry `order-1` so they wrap alone and the Filters funnel stays on the route row.** Their DOM position is still before the funnel, so tab order differs from visual order at those widths (MarketWideFilterBar already does the same with `max-lg:order-1`). Rules out moving them into a FilterBar slot for now; revisit if more controls need the same treatment.
