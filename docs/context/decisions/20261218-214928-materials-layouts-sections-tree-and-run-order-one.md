# Scope decisions — materials layouts: sections, tree and run order, one shared build and buy state

_Recorded 2026-12-18._

- **The Materials panel has three layouts of one plan: Sections, Tree and Run order.**
  Sections is the default and keeps its layout and controls. It loses Expand all and
  Collapse all, reads "1 run" in the singular, and says why a reaction cannot be built
  while Reactions is off. Tree nests each material under the build
  that uses it; Run order groups the builds into stages of jobs that can run together.
  They are views, not filters: they read the same resolved plan, the same
  `buildHere` set and the same Have and price edits, so a change made in one shows in
  the other two. This supersedes `20260906-225359-industry-materials-table-is-flat-one-row-per.md`
  only for the two new layouts; Sections stays flat, one row per material.
- **The view switch sits inside the panel, which the phone rule allows.**
  `20261013-122802-phones-keep-the-tab-strip-no-view-picker.md` removed the page-level
  view picker and left selects that switch a view inside one panel out of scope; this is
  one of those. It keeps its label and all three options at every width, never a select.
- **In Tree, the caret only folds a section; Build instead and Buy instead change the
  plan.** The caret on a built row shows or hides what goes into it and never changes
  whether it is built, so a section can be tucked away without touching the plan. Build
  instead and Buy instead are separate links on the row, the same toggle as in Sections
  and Run order. Tree opens with every built section open, in whatever state the plan is
  in. The folded state is local to the view and is not remembered or shared. This
  replaces the first design, where opening a row built it and closing it bought it.
- **The layout is a browser-wide view preference, not plan data.** One `materialsLayout`
  setting on this browser applies to every plan, old ones included, until changed. It
  is not synced and not per plan, and "Reset view preferences" clears it.
- **A build several parents use appears under each parent in Tree.** Each copy has that
  parent's own count and recipe, because the engine sizes each parent's share as its own
  job. There is no Shared builds section and no pointer rows. Build and buy are still
  per material, so Buy instead on one copy buys it under every parent. Run order merges
  the copies into one card per stage, with runs and left-over units summed across
  parents, and quotes the longest of its jobs as the card's time, because every job is
  assumed a free slot. The footnote that used to sit under the materials ("Building N of
  this plan's own material(s) here...") is gone from every layout, including Sections;
  its figure is the Costs and Revenue row "Buying the N parts built here instead", more
  or less than building them. This supersedes the footnote wording in
  `20260906-225359`, `20260906-205900` and `20260904-235527`. The sub-jobs' time that it
  also quoted is no longer shown.
- **A hand pick turns the Build Strategy select to "Custom"; picking a strategy resets it.**
  `buildStrategy` records the Build Strategy last applied, or `custom` once the player
  builds or buys a material by hand. The select reads "Custom", a placeholder that is not
  one of its three options, because the plan no longer matches one strategy. Picking
  Cost-effective, Build or Buy, on a plan or on a Build Group, rewrites `buildHere` for
  the whole tree and so replaces every hand pick: the pick is the reset, with no count
  and no Reset link. The Undo toast restores `buildHere` and the strategy. This leaves
  `autoBuildHere` unchanged and `buildHere` the effective set every engine reads.
  Considered and rejected: keeping hand picks through a strategy (a second record beside
  `buildHere`), which made the select claim a strategy the plan was not following and
  needed its own count and Reset link to explain.
- **Craft Scope still wins, and is enforced where the plan is computed.** Before this,
  only the controls and Auto Build respected Craft Scope, so a reaction built while
  Reactions was on stayed built after it was turned off. The plan now ignores any
  built part its Craft Scope does not allow: with Reactions off, reaction items are
  bought and the row says why. The stored build set is kept, not cleared, so turning
  Reactions back on restores the build. A strategy applied while Reactions is off
  rewrites the set, like any other. This is a change to `computeBuildPlan`, so every
  reader of a stored plan prices it that way, not only the Materials panel: the plan
  list's verdicts, break-even, repricing and the Build Group rollup. A plan that kept a
  reaction in its build set while Reactions was off now costs more (or less) than it did.
  `develop` and `main` share one Firebase project, so until the promotion the same plan
  reads differently on dev and production. The Opportunities scan is not affected: it
  builds manufacturing parts only.
- **Tree and Run order carry the skill-gate lock; Tree adds a "used in N" badge.** A built
  item the account cannot install shows an icon-only lock after its name, as Sections'
  chip does; a bought part never shows one. In Tree an item that sits on two or more rows
  has a badge counting those rows, and pressing it marks every one. "Buying saves X" on
  a built row is the row's own total less buying the same quantity, so it agrees with
  the figure beside it, and appears only when buying is cheaper. A hand pick's Undo is
  ignored once a Build Strategy has replaced the picks, and Build all closes the swap
  toast, so neither can replay over a larger change.
- **No Recipe link outside Sections, and no "your choice" label.** Tree shows the inputs
  in place, and Run order's cards list what each job uses, so the Recipe modal is only
  offered in Sections. A hand pick is not marked on its row: the Build Strategy select
  reading "Custom" is the only trace of it.
- **Run order is a board: one column per stage, scrolling sideways when they do not fit.**
  Stages are an order, so they read left to right like a kanban board. Each column has a
  16rem minimum and grows to fill the panel; past that the board scrolls inside the panel
  with the shared edge fade and, on a fine pointer, chevron page buttons (the PI Map
  board's treatment). Wrapping columns onto a second row was rejected: a fifth stage fell
  under a tall first column, out of sight and out of reading order. Below a 48rem panel it
  stacks, one stage band under the next, because a stack fits there.
- **Run order has no header line and each job is its own card.** The title, stage-time
  chain and note above the stages are gone, and so are each stage's "starts from buys" and
  "uses parts from earlier stages" lines: the stage's time bar ends in its time, a dot and
  what the stage buys. Jobs are separate cards with space between them instead of one
  divided column.
- **The field is additive.** `buildStrategy` is optional on the Build Plan record and its
  synced document, so dev and production, which share one Firebase project, keep
  reading each other's plans. A plan with no stored strategy reads "Cost-effective"
  while its build set is empty and "Custom" once it has one, because nothing says what
  chose that set. A client from before this change writes the plan without the field,
  so its next save drops the strategy and the select falls back to that reading;
  no choice is lost, only the label.
- **Out of scope here: a whole-plan "saves X vs buying".** The advice on a row is still
  the existing one-level make-or-buy compare. Recomputing the whole plan per candidate
  toggle is a separate piece of work.
