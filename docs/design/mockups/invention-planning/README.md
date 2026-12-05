# Invention planning

Story: `mockups-inventionplanning--*` (`src/mockups/InventionPlanning.stories.tsx`). Scope: `docs/context/decisions/20261205-153740-invention-jobs-are-planned-inside-the-t2-build.md`. Sample data: Ishtar ×10, with one owned 2-run copy, Optimized Augmentation, and two inventing pilots.

| | |
|---|---|
| Plan, before any job runs | ![](plan-planned-1440.png) |
| Blueprint picker: owned runs first, one invent row per decryptor | ![](blueprint-picker-1440.png) |
| Mid-way, enough copies: build is ready | ![](plan-enough-copies-1440.png) |
| Every attempt failed: short 1 copy | ![](plan-short-of-copies-1440.png) |
| Industry Jobs, Active, grouped by plan | ![](jobs-active-1440.png) |
| Industry Jobs, History, with invention results | ![](jobs-history-1440.png) |
| Phone: plan | ![](plan-phone-390.png) |
| Phone: jobs | ![](jobs-phone-390.png) |
| Phone: picker | ![](blueprint-picker-390.png) |

**Today:** invention is only a priced row in the Blueprint picker. Nothing sizes the attempts, buys the datacores or follows the jobs.

**Proposed:**

- **Hero:**
  - Invention attempts sit beside Runs, with "87% to get the 1 copy needed".
  - Invention luck appears as a profit band next to the expected profit.
  - The setup strip names the blueprint source ("2 runs owned + Invent · Optimized Augmentation · ME 4 / TE 4", which opens the picker) and the Invent at location.
- **Blueprint picker** (the existing modal):
  - Owned T2 runs are used first.
  - Each decryptor is a row ranked by cost per run for the shortfall, on whole copies with spare runs charged.
  - The columns are Chance, Copies × runs, Attempts, Spare runs, ME / TE and Cost / run.
- **Invention panel:**
  - One sizing sentence.
  - Steps (Copy, Hand over, Invent, Build), each with its status and its next action ("Plan 5 more attempts" when short).
  - Who invents: per-Character chance, free science slots, attempts, and a skill hint.
  - Cost per attempt, folded.
- **Materials:** a new Invention inputs group lists the datacores and decryptors for the planned attempts, with Need, Owned and To buy. Their cost reads "in blueprint", because the blueprint line already carries it.
- **Industry Jobs:**
  - Jobs are grouped under the plan they feed. The plan link and its next step are in the group header.
  - A Character column is added, and free science slots show per Character.
  - History keeps "1 of 1 succeeded" on the runs cell.

New components: `AttemptsControl`, `InventionPanel`, `InventionSteps`, `JobPlanGroupHeader`; the Invention inputs group is a new `PlanMaterialsPanel` group.

`v1/` holds the first draft, which three reviewers (EVE industry, design system, architecture) changed. It had the decryptor table on the plan, an outcome histogram, stage progress cards and an Up next tab.
