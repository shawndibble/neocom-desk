# Scope decisions — materials layouts: sections, tree and run order, one shared build and buy state

_Recorded 2026-12-18._

- **The Materials panel has three layouts of one plan: Sections, Tree and Run order.**
  Sections is the default and is unchanged. Tree nests each material under the build
  that uses it; Run order groups the builds into stages of jobs that can run together.
  They are views, not filters: they read the same resolved plan, the same
  `buildHere` set and the same Have and price edits, so a change made in one shows in
  the other two. This supersedes `20260906-225359-industry-materials-table-is-flat-one-row-per.md`
  only for the two new layouts; Sections stays flat, one row per material.
- **The view switch sits inside the panel, which the phone rule allows.**
  `20261013-122802-phones-keep-the-tab-strip-no-view-picker.md` removed the page-level
  view picker and left selects that switch a view inside one panel out of scope; this is
  one of those. It keeps its label and all three options at every width, never a select.
- **Open a build in Tree to build it; close it to buy it.** The caret on a row is the same
  build-or-buy toggle as "Build instead" and "Buy instead" in Sections and Run order.
  Tree opens in whatever state the plan is in, as Sections does. There is no separate
  expanded-or-collapsed state to remember.
- **The layout is a browser-wide view preference, not plan data.** One `materialsLayout`
  setting on this browser applies to every plan, old ones included, until changed. It
  is not synced and not per plan, and "Reset view preferences" clears it.
- **A build several parents use appears once.** Tree lists it under "Shared builds"
  with a "built below" pointer under each parent; a build with one parent nests under
  it. The engine sizes each parent's share as its own job, so a shared build's runs and
  left-over units are the sum across parents. Tree and Run order show those real sums.
  Run order merges a shared build into one card per stage and quotes the longest of its
  jobs as the card's time, because every job is assumed a free slot.
- **A strategy sets the base; manual choices survive it.** `buildChoices` records each
  build or buy the player picks by hand (true builds, false buys), and `buildStrategy`
  records the Build Strategy last applied. Auto Build, single plan or group, honours the
  choices and decides only the materials the player has not touched. This supersedes
  `20260909-153528-auto-make-or-buy-depth-reuses-buildhere-decided.md` where it says the
  pass result simply replaces `buildHere`: `buildHere` is still the effective set every
  engine reads, but it is now computed from strategy plus choices. "Reset" clears the
  choices and re-applies the saved strategy. A chosen build recurses into its inputs by
  the strategy; a chosen buy stops there.
- **Craft Scope still wins, and is enforced where the plan is computed.** Before this,
  only the controls and Auto Build respected Craft Scope, so a reaction built while
  Reactions was on stayed built after it was turned off. The plan now ignores any
  built part its Craft Scope does not allow: with Reactions off, reaction items are
  bought and the row says why. The stored build set and the manual choice are kept,
  not cleared, so turning Reactions back on restores the build. Auto Build keeps a
  chosen build outside Craft Scope in the set for the same reason, so a strategy applied
  while Reactions is off does not erase the pick.
- **Both fields are additive.** `buildChoices` and `buildStrategy` are optional on the
  Build Plan record and its synced document, so dev and production, which share one
  Firebase project, keep reading each other's plans.
- **Out of scope here: a whole-plan "saves X vs buying".** The advice on a row is still
  the existing one-level make-or-buy compare. Recomputing the whole plan per candidate
  toggle is a separate piece of work.
