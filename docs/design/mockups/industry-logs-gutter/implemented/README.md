# Sold action buttons below sm (dense phone cards)

Production Runs and the Logs tab's runs table use `stackLayout="dense"` (#7130). In a
dense card the Sold split button is a `stackEdge: 'below'` cell: a full-width third line
at the card's left edge, no label gutter (docs/DESIGN.md section 4a). The product is
unchanged by this PR; only the e2e assertion was stale. These are the current renders.

| Surface | 390 | 1440 |
| --- | --- | --- |
| Logs tab, Production runs | ![](logs-390.png) | ![](logs-1440.png) |
| Build Plan, Production Runs | ![](runs-390.png) | ![](runs-1440.png) |
