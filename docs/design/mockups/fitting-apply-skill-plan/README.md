# Apply a Skill Plan to a Fitting's stats

Story: `src/mockups/FittingSkillPlan.stories.tsx`. Sample data. No issue yet. Dashed outlines mark new components: Plans (the menu group), Applied plan line.

| | Desktop | Phone |
|---|---|---|
| Today | ![](today-1440.png) | ![](today-390.png) |
| Pick a plan | ![](pick-plan-1440.png) | ![](pick-plan-390.png) |
| Plan applied | ![](applied-1440.png) | ![](applied-390.png) |

## Behaviour

- The Pilot panel's **Skills** menu lists the Character's Skill Plans. Hidden with no Character or no plans.
- Stats use, per skill, the higher of the trained level and the plan's level, prerequisites included (`usePlannedLevels`).
- Custom levels still apply on top.
- The Pilot button and panel subtitle name the plan, so hypothetical figures are visible with the panel closed. The missing count stays beside it. Today the button names no override, so All 0 and All V are not named there either; decide whether they should be.
- Missing skills and what the Character can fly still use real skills.
- A plan counts as a skill override, so What to train, and the training suggestions in Make it fit and Improve, are off while it is applied.
- The choice lasts for the session, like the other Skills choices. Nothing is saved on the Fitting or the plan.

## Open questions

- Should What to train rank the skills left after the plan instead of switching off?
- Whole plan only, or also "up to a Plan Milestone"?
- An Alpha clone cannot use every planned level. Should the stats cap at Alpha?
- A fully trained plan changes nothing. List it disabled, or hide it?
