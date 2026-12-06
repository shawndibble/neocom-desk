# Invention planning

Story: `mockups-inventionplanning--*` (`src/mockups/InventionPlanning.stories.tsx`). Scope: `docs/context/decisions/20261205-155955-an-invention-plan-is-its-own-single-page.md`. Sample data: Ishtar Blueprint copies invented from a Vexor Blueprint by two pilots, feeding an Ishtar ×10 Build Plan.

| | |
|---|---|
| Invention Plan, one page | ![](invention-plan-1440.png) |
| Edit setup: sidebar with Copy from, Invent at, Prices | ![](invention-plan-setup-1440.png) |
| Decryptor picked by hand: Auto / Using / Use, Back to Auto | ![](decryptor-overridden-1440.png) |
| Edit a logged run | ![](edit-invention-run-1440.png) |
| Invention Plan, nothing logged yet | ![](invention-plan-new-1440.png) |
| Log invention (prefilled from delivered jobs) | ![](log-invention-1440.png) |
| New plan search: Build Plan vs Invention Plan | ![](new-plan-1440.png) |
| Build Plan's Blueprint picker: "Your Invention Plan" row, "Plan it" | ![](build-plan-picker-1440.png) |
| Industry Jobs, Active, Plan column | ![](jobs-active-1440.png) |
| Industry Jobs, History, invention results | ![](jobs-history-1440.png) |
| Phone: Invention Plan | ![](invention-plan-phone-390.png) |
| Phone: jobs | ![](jobs-phone-390.png) |

**Proposed:** invention is its own plan, laid out like a Build Plan, all on one page:

- **Hero:** copies wanted, attempts with "87% to get 1+ · expect 1.7", cost per copy and per run, buy-instead and sell value, time; a strip with the source blueprint, invent location, prices and the Build Plan it feeds.
- **Inputs:** datacores, decryptor, copy and invention job fees: Need, editable Have and Price (market price as placeholder), To buy, Cost, and a shopping-list copy.
- **Setup:** the hero's facts line (Copy from, Invent at, Prices, Feeds) and Edit setup open the same `SlideOver` as the Build Plan, reusing `PlanBuildLocationFields` and `PlanPricingFields`, plus a Copy from section.
- **Costs:** per attempt, total, expected per copy, and what one copy costs if luck is bad.
- **Decryptor:** every decryptor, ranked for Building (cost per run plus the ME effect on the product) or Selling (margin per run vs contract asks). A Pick column like the Blueprint picker: Using, Auto, and a Use button; a hand pick shows Back to Auto.
- **Who invents:** per-Character chance, free science slots, attempts.
- **If you sell the copies:** your price, margin, and comparable public contract asks.
- **Invention Runs:** the record, like Production Runs: attempts, successes, spent, per copy, where the copies went; "Log invention" prefills from delivered jobs; a row opens an edit dialog.
- **Tabs:** no new Industry tab. Invention Plans list under Plans, Invention Runs under Logs.

Mechanics research (fees, durations, rigs, chance, contract data): `docs/research/invention-mechanics.md`.
- **Elsewhere:** new-plan search labels the two plan kinds; the Build Plan's existing Blueprint picker gains the plan as a source; Industry Jobs gains a Plan column.

`v2/` is the reversed design (invention as steps inside the Build Plan). `v1/` was the first draft before reviewer feedback.
