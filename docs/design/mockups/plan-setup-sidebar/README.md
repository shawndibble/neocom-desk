# Plan setup in a side panel

Story: `mockups-plansetupsidebar--*` (`src/mockups/PlanSetupSidebar.stories.tsx`). The page behind the panel is a stand-in; the closed setup strip and every control in the panel are the real components (`PlanSetupStrip`, `PlanBuildLocationFields`, `PlanReactionFields`, `PlanPricingFields`) on a sample plan.

| | |
|---|---|
| Closed: unchanged from today | ![](closed-1440.png) |
| Edit setup opens the panel | ![](open-1440.png) |
| Panel scrolled to Prices | ![](open-scrolled-to-prices-1440.png) |
| Phone: full-height sheet | ![](phone-390.png) |

**Today:** Edit setup folds one long block of every control open inside the plan's hero, pushing the materials down.

**Proposed:**

- **The closed state doesn't change.** The setup facts strip and the Edit setup link stay as they are.
- **Edit setup opens a right `SlideOver`** (Plan setup) instead of folding the form open in the hero. It is non-modal: the plan stays visible and its figures update as a setting changes. From 80rem wide the page makes room for it (`body:has([data-slide-over=right])`, as the Fitting editor does); on a phone it is a full-height sheet.
- **The same fields, unchanged,** in three sections: Build at (build location search with Override, rigs, tax, trade hub), Reactions at (include toggle, reaction location search with Override, rigs, tax) and Prices (material prices, material price %, sale price, original spread).
- **Each section header shows its current value** at the right, so the panel reads at a glance without opening any Override.
- **"New plans start with these."** once under each section, since all three carry to the next new plan.
- **No Blueprint section:** the blueprint row in the materials table and its picker already own that.

New component: `PlanSetupSection` (eyebrow title, current value, carries note).
