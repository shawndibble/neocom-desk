---
description: Pick the next unblocked ready-for-agent issue, work it in an isolated git worktree, open a PR, drive CI green, then merge and close.
argument-hint: '[issue number] (optional — otherwise auto-picks the next unblocked ticket)'
allowed-tools: Bash, Read, Write, Edit, Glob, Grep, Skill, Agent, Task, TodoWrite, WebFetch, WebSearch
---

You are running one iteration of the autonomous ticket loop for **Neocom Desk**
(`neocomdesk/neocom-desk`). Do exactly one ticket, end to end, then stop.

**This run is safe to execute concurrently with other `/next-ticket` runs on the
same machine.** It never touches the checkout it's invoked from — it fetches
`develop`, then does all its work in its own `git worktree`. Ticket selection and
claiming are serialized through a local lock so two concurrent runs can't grab
the same ticket.

Tracker conventions: `docs/agents/issue-tracker.md`. Domain: `GLOSSARY.md`
(glossary), `docs/context/decisions/` (scope decisions — grep, don't read all),
`docs/adr/`. Coding rules: `CLAUDE.md`. Recording a new scope decision: a new
file via `node scripts/new-decision.mjs`, never an append to `GLOSSARY.md` —
concurrent runs of this command conflict on any shared last line.

If `$ARGUMENTS` contains an issue number, use that issue instead of auto-picking
in step 2 (still run every check against it — unblocked, unassigned, no
`in-progress` label; if it fails any, report that and stop).

## Token discipline (applies to every step)

A run costs roughly **turns x context size**: the whole conversation is re-sent
on every turn, so a call made late in a long run costs far more than the same
call made early. A recent 315-turn run spent 58M tokens to produce 75k tokens
of actual tool output. Context, not reading, is the expense.

- **Use the scripts in `scripts/next-ticket/` for every mechanical step below**
  (selection, worktree setup, sync-with-main, PR creation, CI
  driving, CI-failure fetch, merge/cleanup). Each one replaces a multi-call
  sequence with a single Bash call and prints one line of JSON — read that
  JSON, don't re-derive what it already tells you. Measured across 58 real
  runs, models did not reliably batch independent tool calls even with
  explicit prose telling them to (0/58 batched); these scripts remove the
  choice instead of asking for it again.
- **Edit each file once.** Collect every change you intend to make to a file,
  then apply them in a single Edit (or one Write for a rewrite). Nine small
  edits to one file cost nine full context re-reads.
- **Delegate read-heavy phases to sub-agents** (steps 4, 5 and 8 say where). A
  sub-agent reads in its own fresh context and returns only a summary; the
  same work done inline sits in this context for every remaining turn.
  Delegate anything over ~10 turns of reading — below that the sub-agent's own
  startup costs more than it saves.
- **Do not narrate.** Short status lines only; your own output accumulates
  into the context too.

Measured on real runs (2026-09-01, 51 post-batching-fix runs): the mechanical
steps below (1, 2, 3, 7, 9) average well under a minute combined. Step 5
(implement) averages ~28 of an average ~31-minute run. The scripts here cut
token cost and make selection/setup deterministic; they are not primarily a
wall-clock fix — step 5 is where a run's time actually goes.

## Reliability: never background a step you need the result of

This run is not interactive — nobody is watching to notice a stalled
background wait and nudge it back the way a human can in a live session.
Confirmed tonight (2026-09-01): resumed runs repeatedly kicked off a script
(`sync-main.mjs`, etc.) with a backgrounded Bash call or a Monitor, reported
"waiting for it to finish," and then simply stopped — the process ended with
nothing further done, no error, no comment, and the ticket left claimed with
real uncommitted work orphaned in its worktree. This is very likely also
what has been killing plain `/next-ticket` loop iterations: several ran deep
into step 5 (substantial, real diffs) and then went silent with no `RESULT`
line.

Every mechanical script call in this workflow (`sync-main.mjs`,
`open-pr.mjs`, `drive-ci.mjs`, `finish.mjs`, `npm ci`, etc.) is a single
**blocking, foreground** call — issue it and read its result in the same
turn before deciding the next step. Never hand one to `run_in_background` or
a Monitor and end your turn assuming a later notification will resume you;
that resumption is not guaranteed here. `drive-ci.mjs`'s `gh pr checks
--watch` block is expected to take real wall-clock time — that is fine as an
ordinary foreground call, not a reason to background it.

The same caution applies to every sub-agent delegation below (steps 4, 5's
`/code-review`, and 8): a spawned sub-agent reports back asynchronously, in
a later turn, the same way a backgrounded Bash call does. Do not let your
final response — the one that must end with the `RESULT` line — go out
while any sub-agent you spawned is still outstanding. If you are not
confident that outstanding sub-agent results are reliably delivered back to
you in this run's execution mode, prefer doing that step's work inline over
delegating it, even at extra token cost — a completed ticket that cost more
tokens beats a silently abandoned one every time.

## Abandon procedure (referenced by later steps)

Whenever a step below says "abandon": release the claim
(`gh issue edit <n> --remove-assignee @me --remove-label in-progress`), `cd`
back to the main checkout, `git worktree remove "$WORKTREE_PATH" --force`,
`git worktree prune`, then stop per that step's instructions (report and
STOP, or continue to pick a different ticket, as stated).

## Hold for review (a `hold-for-review` ticket)

**Standing rule (Shawn, 2026-12-07): a PR that adds or changes visible UI is held
for his approval.** Bug fixes, refactors and logic-only changes keep auto-merging
after CI and `/code-review`. Triage puts `hold-for-review` on UI tickets; if a
ticket without it turns out to add or change something a user sees (a new
control, text, layout, state or page), add the label yourself
(`gh issue edit <n> --add-label hold-for-review`) and follow this section. A new
string in an existing message slot, or a pure engine change, is not "visible UI".

A ticket carrying the `hold-for-review` label ends with an **open, unmerged PR
with screenshots, after a UI/UX review**, never a merge. Check the label right
after step 2's claim (`gh issue view <n> --json labels`) and again before step 7.
When the ticket names mockups to design, build the stories first (per
`docs/design/mockups/README.md`, 1440 and 390, in the folder the ticket names),
pick one and say why in the PR. What changes:

- Step 7: pass `--hold` to `open-pr.mjs`. It does not arm auto-merge. Use
  `Part of #<n>` in the commit and PR body, never `Closes`, so the issue stays
  open.
- **Screenshots (required, desktop and mobile).** Before opening the PR, capture
  every state the ticket names in the real app at **1440** wide and at **390**
  wide (`page.setViewportSize({ width: 390, height: 844 })`). Use the committed
  video harness, which mocks EVE login, ESI and prices with no real account:
  read `scripts/dev/video/world/README.md`, write
  `scripts/dev/video/captures/t<n>-shots.video.ts` (model it on a `*-smoke`
  spec there; reuse the scene the ticket names, or `openWorld`), then run
  `VIDEO_CHROMIUM=/opt/pw-browsers/chromium VITE_EVE_CLIENT_ID=sandbox VIDEO_VITE_PORT=5197 VIDEO_OUT=.cache/t<n>-shots npm run video:smoke -- t<n>-shots`
  (where no `/opt/pw-browsers`, drop `VIDEO_CHROMIUM`). **An Overview widget**
  is shot in every view it has (Number, Chart, Table) at every size (S, M, L,
  Full) on desktop, plus phone, and its tables must offer the Columns picker
  and sortable columns (`docs/design/overview-widgets.md`, "Standing rule for a
  new or changed Widget Kind"). Pages that need Firebase
  data use the emulators as in `.claude/skills/manual-testing/SKILL.md`. Missing
  mock data goes in the scene, never in app code. Open every PNG: a spinner, a
  blank page or "Something went wrong" is a failed capture.
- **UI/UX review, then revise (mandatory, looped).** This is the pass that
  replaces the "second round to fix the mess" after a UI ticket lands. Spawn one
  read-only reviewer sub-agent with the screenshot paths, the list of changed
  UI files (`git diff --name-only origin/develop...HEAD -- src`), `docs/DESIGN.md`
  (esp. §6c interaction grammar), `PRODUCT.md`,
  `.claude/skills/improve-ui/RUBRIC.md` and the ticket's brief, and the line
  "Read-only review. Read only the screenshots and the files named. Run no
  tests, lint, typecheck, build or scripts. Edit no files. No `gh` writes." Tell
  it to check, at 1440 and 390: hierarchy and grouping, spacing and alignment,
  overflow/clipping/tap size, empty/loading/error/long-text states, reuse of
  `src/components/ui` primitives over hand-rolled markup (`npm run ui:catalog`
  names), §6c cues for every link/menu/row/gesture, restraint (any control the
  row click or detail view already covers), and token use (no raw colours, sizes
  or one-off classes). It returns findings, each `FIX`, `NARROW` or `KILL` with
  the rule it rests on. Fix every `FIX`/`KILL` you do not have a written reason to
  decline, in one pass per file, **re-capture every screenshot**, and run the
  review again on the new shots. Repeat until a round returns no `FIX`/`KILL`,
  at most 3 rounds; list anything still open in the PR body. Do not skip a round
  because the first one found only small things: small spacing and state misses
  are exactly what used to need the second pass. If the fixes touched logic
  rather than classes/layout, re-run `/code-review` on them before the PR.
- Commit the final PNGs (and the capture spec) under
  `docs/design/mockups/<folder>/implemented/`, push, and put them in the PR body
  as a desktop | mobile table per state so they render. Image URL, exactly:
  `https://raw.githubusercontent.com/neocomdesk/neocom-desk/$(git rev-parse HEAD)/docs/design/mockups/<folder>/implemented/<file>.png`
  with the pushed commit SHA. Never `HEAD`, `develop` or a relative path: `HEAD`
  is the default branch (`develop`), which lacks the PNGs until merge, so the
  images 404. After pushing, `curl -sI <url>` must return 200 before you open
  the PR; fix the URL if not. The PR body also lists
  the design choice, the review findings and what was fixed or declined.
- Step 8 still runs (CI green, `/code-review` already done before the PR).
- The UI/UX review above is not optional and not label-dependent: it runs for
  every ticket whose diff adds or changes something a user sees, before the PR is
  opened. If you are unsure whether a diff is visible UI, run it.
- Skip step 9: never run `finish.mjs` and never merge. Instead: release the
  claim (`gh issue edit <n> --remove-assignee @me --remove-label in-progress`),
  comment the PR URL on the issue, remove the worktree
  (`git worktree remove "$WORKTREE_PATH" --force`, `git worktree prune`), and
  report with `status=held`.
- The issue stays open and keeps `hold-for-review`; after the claim is released
  the selector would pick it up again, so also swap `ready-for-agent` for
  `ready-for-human` (the PR is now waiting on a human). A human merges the PR
  and closes the issue.

## Never wait for a human

This run is headless. Nobody answers a question, so a final message that
offers "your options" and stops strands the ticket (the `in-progress` claim
stays, the worktree keeps orphaned work, and no later run can pick it up).
Never end a run on a question or on a choice for the user. When something
blocks you, decide, act, and finish with a `RESULT` line.

When a commit is rejected by the pre-commit hook:

1. If the failure is in a file you did not touch, `develop` is the likely
   cause, and it may already be fixed. Run the sync-with-main procedure
   (`node scripts/next-ticket/sync-main.mjs`), then commit again. A failure
   that reproduces on a clean `origin/develop` is not yours: step 2 applies.
2. If you cannot fix it inside the ticket's scope, follow the abandon
   procedure: comment on the issue with the exact error and the file names,
   then stop with `status=blocked`. Do not leave the claim in place.
3. Never `HUSKY=0`, `--no-verify`, or any other way around the hook. A denied
   attempt is final: do not look for another way around it, and do not ask
   the user to allow it.

The same rule covers any other blocker: pick the recommended path, or abandon
cleanly. Never hand the decision back.

## Resilience: merge conflicts

Merge conflicts are expected, not exceptional — concurrent `/next-ticket`
runs (or a human) can land on `develop` while this one is still working. This
should not kill the run; the procedure below is bounded, so if the bound is
exceeded the run abandons cleanly per the procedure above instead of looping
unboundedly.

### Sync-with-main / conflict resolution procedure

Referenced by steps 6, 7a, and 8 whenever the branch is behind `develop` or a PR
reports `mergeStateStatus: CONFLICTING`/`DIRTY`. Up to **3 attempts**:

1. `node scripts/next-ticket/sync-main.mjs` — fetches and merges
   `origin/develop`. Prints `{"status":"already-up-to-date"}`,
   `{"status":"merged"}`, or `{"status":"conflict","files":[...]}`.
2. On `already-up-to-date`: nothing changed — this procedure is done; return
   to whichever step called it.
3. On `conflict`: invoke the `resolving-merge-conflicts` skill to resolve
   the listed files in place — it resolves and commits; never
   `git merge --abort`.
4. If the merge (or the conflict resolution's commit) left anything
   uncommitted, commit it now. Every commit made here runs through the
   pre-commit hook (lint-staged + typecheck — see "Pre-commit hook, then CI"
   below). If the hook rejects it, fix the reported issue and re-commit —
   never `git commit --no-verify`, and still never `git merge --abort`.

If a 3rd attempt still leaves conflicts (develop moving faster than this run can
converge — very unlikely), abandon and report that `develop` would not settle.

### Pre-commit hook, then CI

A pre-commit hook (`lint-staged`: `eslint --fix` + `prettier --write` on
staged files, then the source-guard tests when `src/` changed, then
`npm run typecheck`) runs on every commit, in every
worktree. Step 3 (`setup-worktree.mjs`) installs it explicitly via
`npx husky` right after `npm ci`, rather than relying on npm's `prepare`
lifecycle script — this agent's sandboxed shell forces `ignore-scripts`,
which silently skips `prepare`. (Confirmed empirically: without that
explicit step, the hook never installs in a linked worktree and a commit
with a real type error sails straight through.)

`npx husky`'s own exit code is not proof it worked, though: husky v9's CLI
exits 0 unconditionally, even on a run that silently installed nothing
(e.g. `.git` not found, or the underlying `git config core.hooksPath` write
itself failing). `setup-worktree.mjs` therefore checks the on-disk result
directly after that call — that `git config core.hooksPath` resolves to an
existing, executable `pre-commit` file — via `verifyHuskyHook()` in
`scripts/verify-husky.mjs`, and fails worktree setup
(`{"status":"error","step":"husky-verify",...}`) if it doesn't. This is
what closes the gap that let #310's worktree run with no hook despite the
install step "succeeding."

No full local gate (format:check/lint/typecheck/`test:run`/build) runs
anywhere in this loop. GitHub Actions' `static` job runs exactly those
checks on every push regardless, so a local pre-PR full run only ever
duplicated a check CI was about to run again — it added ~10 minutes per
ticket for no coverage CI didn't already provide. `npm run test:run` and
`npm run build` never run locally in this loop; a single test _file_ is
still fine to confirm a targeted fix (e.g. `npx vitest run <path>`, as in
step 8). `node scripts/next-ticket/gate.mjs [--build]` still exists as an
optional, manual full-CI-mirror for ad-hoc branches outside this loop —
nothing in this loop calls it automatically anymore.

The trade this makes: a full-suite regression that slips past the
pre-commit hook and past `/implement`'s own typecheck-often /
targeted-test-as-you-go habit (its beat 3) is now caught by CI instead of
locally — costing one of step 8's 5 shared CI-fix rounds rather than a local
retry.

## 1. Prepare

- `gh auth status` must succeed. If not, stop and report.
- `git fetch origin develop:develop` — updates the local `develop` ref to match
  `origin/develop` (fast-forward only) without touching the checked-out branch.
  Git refuses this when `develop` is checked out in the main repo directory (the
  normal setup); then fall back to a plain `git fetch origin develop` — step 6's
  `sync-main.mjs` merges `origin/develop` anyway.
- `git worktree prune` — clears references to worktrees whose directories were
  already deleted (e.g. by a crashed prior run).

Run these as one chained Bash call.

## 2. Pick and claim the ticket (lock-protected)

`node scripts/next-ticket/select-ticket.mjs [issue-number]` does the whole
of this step in one call: acquires a local lock shared by every worktree
(they share one `.git`, so concurrent runs can't select the same ticket),
lists `ready-for-agent` issues, drops any not authored by the authenticated
`gh` user (Shawn) — a repo collaborator opening and self-labelling an issue
under their own account must never be picked up and auto-merged by this
loop — and any with an assignee or an `in-progress` label, resolves each
remaining issue's `## Blocked by` section (unblocked only if every
listed blocker is `CLOSED`; prose after the list, such as a parent idea,
does not count — `scripts/lib/blockedBy.mjs`), picks the lowest-numbered unblocked one (or
checks the given issue number against the same rules, if `$ARGUMENTS` has
one), claims it (`--add-assignee @me --add-label in-progress`), and releases
the lock. It retries lock acquisition internally (12 attempts over ~2
minutes, reclaiming a lock older than 90s as crashed) — that whole wait, if
it happens, is inside this one call.

It prints one line of JSON on stdout:

- `{"status":"claimed","number":<n>,"title":"...","slug":"..."}` → proceed.
- `{"status":"no-ticket"}` → report "no unblocked ready-for-agent tickets"
  and **STOP**.
- `{"status":"lock-timeout"}` → report the lock could not be acquired and
  **STOP** with `RESULT ticket=none pr=none status=blocked`.
- `{"status":"override-unavailable","reason":"not-found|assigned-or-in-progress|blocked|not-own-ticket"}`
  (only when `$ARGUMENTS` gave an issue number) → report the reason and
  **STOP**.

## 3. Create the worktree

`node scripts/next-ticket/setup-worktree.mjs <n> <slug>` does the rest of
this step in one call: removes a stale worktree dir at the target path if one
exists, `git worktree add`s a new one on branch `claude/<n>-<slug>` off
`develop`, copies `.env` from the checkout this session started in (gitignored,
per-directory — the worktree won't have it otherwise) if that file exists
there, and runs `npm ci` inside the new worktree.

It prints `{"status":"ready","worktreePath":"...","branch":"..."}` or
`{"status":"error","step":"worktree-add|npm-ci","message":"..."}`.

- On `ready`: `cd "$WORKTREE_PATH"` (the path from the JSON).
- On `error`: abandon per the procedure above, report the failure, and
  **STOP**.

**Everything from here on runs inside `$WORKTREE_PATH`.**

## 4. Revalidate — `/triage <n>` (revalidation mode)

Run this in a **sub-agent** (`Agent`, `subagent_type: general-purpose`). It
reads the full issue and its comments, `.out-of-scope/*.md`, and searches the
codebase for an existing implementation — all of which would otherwise sit in
this context for the rest of the run.

Instruct the sub-agent to invoke the `triage` skill in revalidation mode (see
its "Revalidation mode" section: redundancy check and prior-rejection check
only — no grilling, no inventing answers), to apply any outcome itself, and to
report back a single line: `PROCEED`, or the outcome it applied
(`wontfix` / `needs-info` / `ready-for-human`) with a one-line reason.

- If triage closes the ticket as `wontfix` (already implemented / prior
  rejection), or hands it back as `needs-info` / `ready-for-human`: it has
  already commented and unassigned — also strip the `in-progress` label
  (`gh issue edit <n> --remove-label in-progress`), then abandon the worktree
  (skip the assignee/label removal in the abandon procedure — already done)
  and **STOP**.
- Otherwise continue.

## 5. Implement — `/implement <n>`

Invoke the `implement` skill against issue `<n>`. It drives `/tdd` at the
seams, runs `/code-review`, and commits to the current branch. During
implementation, confirm the ticket still matches the codebase; if a detail is
stale, adjust to the ticket's **intent** and note the deviation in the PR body.
Use WebFetch / WebSearch for external API facts (ESI, Fuzzwork) if needed.

This is the longest phase, so the token discipline above matters most here:
batch the exploration reads, and make one edit per file rather than a stream of
small ones. `/code-review` runs its axes as parallel sub-agents — do not run them inline. For work that
isn't from a ticket, `/do-it` is the equivalent of steps 5-7.

If the diff adds or changes visible UI, step 5 is not finished at the commit:
run the screenshot capture and the looped UI/UX review from "Hold for review"
now, fix what it finds, and only then go on to step 6. Do not open the PR and
leave UI problems for a follow-up.

## 6. Sync with main

`develop` may have moved since step 3 (another `/next-ticket` run or a human
merge) — catch that now rather than at PR-merge time. Run the sync-with-main
procedure above once, unconditionally. If it produces a commit (`merged`, or
a conflict was resolved), that commit already ran through the pre-commit
hook (see "Pre-commit hook, then CI" above) — nothing further to do here. If
sync reported `already-up-to-date`, there's nothing to commit.

Do **not** run the full `npm run test:e2e` locally — the whole Playwright
suite is CI's job, the same way the full unit suite is. (The clipboard-export
spec that used to fail only on Windows was a CRLF assertion bug in the spec,
fixed in #247 — the suite is cross-platform now.) If you genuinely changed
export/clipboard behaviour, reason about e2e impact from the spec, or run just
that one spec: `npx playwright test e2e/plans.spec.ts -g "<test name>"`.

## 7. Open the PR

- Ensure everything is committed. Conventional Commit subject; body ends with
  `Closes #<n>`. If the PR finishes only part of the ticket, use `Part of #<n>`
  instead (in commit and PR body, never `Closes`): `Closes` makes GitHub close
  the issue on merge, and a partly-done ticket must stay open.
- Write the PR body to a scratch file (what changed and why, `Closes #<n>`,
  any deviations from the ticket, and a "Review notes" section for
  unaddressed judgement-call findings from `/code-review`).
- `node scripts/next-ticket/open-pr.mjs "<type>: <summary> (#<n>)" <body-file>` (add `--hold` for a `hold-for-review` ticket, see above)
  — pushes the branch (`-u origin HEAD`), creates the PR against `develop`, and
  arms auto-merge (`gh pr merge --merge --auto --delete-branch`) so GitHub
  merges it itself the instant it's mergeable and green — no need to
  win a manual race in step 9, and a check-watch hiccup in step 8 can't
  strand an otherwise-green PR. It is a **merge commit, not a squash**:
  squashing rewrites the branch's commits into a new one, which orphans the
  base of any PR stacked on this branch and scrambles its diff. `finish.mjs`
  merges the same way — keep the two in sync. Prints
  `{"status":"open","number":<pr>,"url":"...","autoMergeArmed":true}` or
  `{"status":"error","message":"..."}`. On `error`, follow the abandon
  procedure as appropriate to the failure. If `autoMergeArmed` is
  `false`, note it and continue — step 9 still merges directly as a fallback.

## 7a. Immediate conflict check

Right after `open-pr.mjs` succeeds, before waiting on any CI run: check
locally whether `develop` moved in the gap between step 6's sync and this push
(a race, not the common case — but worth a cheap local check before
spending a full CI run on a PR that couldn't have merged anyway). Run the
sync-with-main / conflict resolution procedure above once, unconditionally.
`already-up-to-date` or `merged`: proceed to step 8. A real conflict:
resolve, commit (runs through the pre-commit hook — see "Pre-commit hook,
then CI"), and push, then proceed to step 8.

## 8. Drive to a mergeable, green PR

Loop up to **5 rounds** (this budget is shared across both triggers below —
it is not 5 conflict rounds plus 5 CI rounds):

- `node scripts/next-ticket/drive-ci.mjs <pr>` — checks mergeability, and if
  clean, blocks on `gh pr checks --watch` until `ci` finishes
  (this is the CI runtime itself, not overhead — nothing to speed up here).
  Prints one of:
  - `{"status":"conflict"}` — follow the sync-with-main / conflict resolution
    procedure above (the commit runs through the pre-commit hook — see
    "Pre-commit hook, then CI"), push, and restart this round.
  - `{"status":"green","mergeable":true}` — proceed to step 9.
  - `{"status":"missing-checks","missing":[<context>, ...]}` — one or more
    contexts the branch ruleset requires (typically `ci`) never reported a check run at all. `drive-ci.mjs` already waits
    out a short internal grace period (~45s) for ordinary registration lag
    before returning this, so seeing it means that grace period already
    elapsed — there's nothing failing to diagnose and nothing to fix on
    the branch. Do not spend a sub-agent diagnosing this — there are no CI
    logs to fetch. Just wait a bit longer and restart this round. If this
    status persists across rounds, GitHub Actions likely never triggered
    for that context (a path filter, a workflow-name mismatch, etc.)
    rather than something actually failing — closing and reopening the PR
    has been observed to make GitHub create the check suite fresh, with no
    new commit needed (re-arm auto-merge afterwards if you do this, since
    closing disarms it). If still missing after 5 rounds, this falls under
    the same "still not green" exhaustion handling below — say explicitly
    in the PR/issue comment that the required check(s) never ran, not that
    they failed.
  - `{"status":"pending"}` — a required context is present but hasn't
    finished (or hadn't registered yet and the internal grace period ran
    out) — genuinely still in flight, not a failure and not a diagnosis
    target. Wait a bit and restart this round, same as `missing-checks`.
    If it persists across rounds with no progress, it may not actually be
    running anymore — check `gh pr checks <pr>` for a `cancel` or
    `skipping` bucket on that context (e.g. a superseding push cancelled
    it); that won't resolve by waiting, so push again or otherwise get a
    fresh run started instead of burning the remaining rounds on it.
  - `{"status":"checks-failed","failedRunIds":[<run-id>, ...]}` — for each
    id, within the same round budget:
    1. Diagnose in a **sub-agent** — CI logs run to tens of thousands of
       tokens and you only need the conclusion. Give it the run id and have
       it run `node scripts/next-ticket/fetch-ci-failure.mjs <run-id>` (one
       call gets the filtered failed-step log, plus a note if the failing
       job looks like `e2e` so it knows to also `gh run download <run-id> -n
playwright-report`), then report back: the failing job and test, the
       error message, the `file:line`, and its best read of the cause. Never
       pull raw CI logs into this context. On rounds 2+, tell it what
       previous rounds already tried — each sub-agent starts fresh and will
       otherwise re-propose a fix you have already ruled out.
    2. Fix it on the branch from that report (code or test, whichever is
       actually wrong — do not delete a failing test to make it pass). If
       the failure was a unit test, you may run that one file locally to
       confirm the fix (`npx vitest run <path>`) — but never the full suite
       or a build locally (`npm run test:run`, `npm run build`); CI is what
       validates the whole tree in this loop (see "Pre-commit hook, then
       CI").
    3. Commit and `git push`.
    4. Restart this round (`drive-ci.mjs` again against the new commit).
- If still not both mergeable and green after 5 rounds: comment on the PR
  **and** the issue with a precise summary of the remaining failure, leave the
  PR open, abandon per the procedure above (this removes the claim so a
  human — or a future run, once someone fixes the blocker — can pick it back
  up), and **STOP**.

## 9. Merge, close, and clean up

A `hold-for-review` ticket skips this step (see "Hold for review").

`cd` back to the checkout this session started in (not the worktree — this
script removes it), then:

`node scripts/next-ticket/finish.mjs <pr> <n> "$WORKTREE_PATH"` —
merges (merge commit, not squash — see step 7) and deletes the branch (a
no-op if auto-merge, armed in step 7, already merged it — the script detects
`state == MERGED` and treats that as success rather than a failure), polls
the issue for auto-close (the PR body carries `Closes #<n>`; closes it
directly if auto-close hasn't landed
after a few seconds). If the PR body has no closing keyword for the issue
("Part of #<n>"), it leaves the issue open — reopening it if GitHub closed it —
and drops the assignee. Then strips the `in-progress` label, then removes and prunes
the worktree. Prints `{"status":"merged","issueClosed":true|false}` or
`{"status":"merge-failed","message":"..."}`.

- On `merge-failed`: this can be a last-second race (something merged to
  `develop` between step 8's check and now) — re-run
  `node scripts/next-ticket/drive-ci.mjs <pr>` once more; if it now reports
  `conflict`, handle it per step 8 and retry `finish.mjs`. If it still won't
  merge, abandon per the procedure above.
- Note in your final report: merging to `develop` deploys the dev site (`dev.neocomdesk.com`) but never production (that ships on a develop → main promotion, which triggers the `deploy` job
  (GitHub Pages)).

## 10. Report

One tight summary: ticket number + title, PR URL, what was built, CI rounds
needed, merge status, and whether the issue closed.

End your final message with exactly one machine-parseable line, so a wrapper
script can extract it — nothing after it:

```
RESULT ticket=#<n> pr=<pr-url|none> status=<merged|held|blocked|no-ticket>
```

- `no-ticket` — step 2 found nothing unblocked (`ticket=none pr=none`).
- `blocked` — step 4 handed the ticket back, step 3's worktree setup failed, or
  step 8 gave up after 5 rounds (`pr=none` if no PR was opened, otherwise the
  PR URL).
- `merged` — step 9 completed.
- `held` — a `hold-for-review` ticket: PR open, CI green, screenshots in the PR, not merged.

Then stop — do not pick up another ticket this run.
