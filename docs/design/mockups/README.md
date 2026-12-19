# Mockups

## Workflow: a mockup is a story

Hand-written HTML and copied token CSS are not the default. A mockup is a page-level Storybook story built from the real components, so it looks like what will ship.

1. Look up primitives: `npm run ui:catalog` (list) and `npm run ui:catalog <Name>` (props, story ids). Read `docs/DESIGN.md` §6c.
2. Create `src/mockups/<Page>.stories.tsx`. Title `mockups/<Page>`, `tags: ['!manifest']` (keeps it out of `/manifests/components.json`; `src/mockups/mockups.test.ts` enforces both). Add `@summary` to each story.
3. Render the real page: `parameters: { shell: { path: '/wallet/balance' } }` puts it in the real shell with fixtures from `src/storybook/sampleData.ts`. Add proposed pieces in `render`. Example: `src/mockups/Wallet.stories.tsx`.
4. Anything that is not an existing primitive: wrap it in `<NewComponent name="X">` (`src/mockups/NewComponent.tsx`). The dashed "New component: X" label shows in the screenshot. List every such component in the story's JSDoc description, under "New components in this mockup".
5. Phone variant: a second story with `globals: { viewport: { value: 'mobile1', isRotated: false } }`.
6. Screenshots: `npm run ui:shot -- mockups-<page>--<story>` (1440 and 390 by default; PNGs land in `.cache/ui-shot/`). Today: `npm run ui:shot -- pages-<page>--<story>` from the real page story, or an e2e-seeded page if no page story exists.
7. Publish: copy the PNGs to `docs/design/mockups/<name>/` with a README that shows today vs proposed in a table (see `wallet-balance-trend/`). Link that README from the ticket.
8. Mockup stories are excluded from the manifest (`!manifest`) and from coverage (`src/mockups/**` in `vite.config.ts`). They are not smoke-rendered (`src/storybook/smoke/*.test.tsx` skips them: a mockup is a throwaway); typecheck and `src/mockups/mockups.test.ts` still run on them.
9. Delete the mockup story and its folder when the ticket closes; git history keeps it.

## Mockup screenshots

PNG exports of the chosen mockups for ready tickets. Delete a folder (and its row) when its issue closes; git history keeps it. The originals are private Claude artifacts that other accounts cannot read. Read the PNGs from the repo.

| Folder | Issue | Chosen |
|---|---|---|
| [fitting-apply-skill-plan](fitting-apply-skill-plan/README.md) | Owner request (no issue yet) | Built: Skill Plans listed in the Fitting's Skills menu; stats assume the plan is trained |
| [wallet-balance-trend](wallet-balance-trend/README.md) | worked example | story `mockups-wallet--proposed`, today vs proposed |
| fitting-price-breakdown-owned | PR #7444 | Built: Owned select (Spare only / Include items on ships / Hide), Open in Appraisal, split Copy multibuy; screenshots in `implemented/` |
| [moons-add-my-corps](moons-add-my-corps/README.md) | Grilling session (no issue yet) | Add my other corps: picker, one confirm with How far back, guided sign-in, status list with Yours pills, Hidden corps |
| [moon-mining-at-scale](moon-mining-at-scale/README.md) | Review request (no issue yet) | Officer pages for one heavy miner across 57 pops: pops folded by month with bill and owed in each header, payments that filter the pops they cleared, per-pop and per-moon tax adjustments, bulk bills and reminders |
| [mining-tax-resolve](mining-tax-resolve/README.md) | Review request (no issue yet) | Not chosen yet: A (inline button + menu) or B (one Resolve dialog per problem); five outcomes split by who has to agree, a quiet line after answering, left-the-corp notice, officer won't-pay card and tax contact setting |
| [review-member](review-member/README.md) | Owner request (no issue yet) | Not chosen yet: roster autocomplete for Review a member (no-match, already-waiting, picked states), role suggestions, result step with a sent-on-purpose in-game mail and preview, waiting queue rows with mail state and menu, request page before the member shares, the member's page top |
| [vetting-zkill](vetting-zkill/README.md) | Request (no issue yet) | Not chosen yet: Kill history as a seventh Data we read source; three flags (Killed our members, Lost a ship to our members, Flew with the watchlist); empty and could-not-run states; consent row |
| [plan-setup-sidebar](plan-setup-sidebar/README.md) | Owner request (no issue) | Chosen by Shawn (2026-12-03): Edit setup opens the Build Plan setup in a right SlideOver (Build at, Reactions at, Prices) instead of folding open in the hero; closed strip unchanged. Built without the "New plans start with these." line (decision `20261203-154025`) |
| [invention-planning](invention-planning/README.md) | Owner request (no issue yet) | Not chosen yet: a single-page Invention Plan (inputs, costs, decryptor ranked for building or selling, who invents, contract asks, Invention Runs log), a "Your Invention Plan" row in the Build Plan's Blueprint picker, a Plan column on Industry Jobs |
| [fleet-ops](fleet-ops/README.md) | Owner request (no issue yet) | Not chosen yet: a Fleets section (ops, sign-ups, waitlist, attendance, stats, public link) and how Calendar, Ctrl+K, Show Info, Community, Payouts, SRP, alerts and Settings change |
| [get-the-minerals](get-the-minerals/README.md) | Owner request (no issue) | Built: Get the minerals dialog (own ore, then buy the rest); screenshots in `implemented/` |
| [materials-layouts](materials-layouts/README.md) | Owner request (no issue) | Built: Sections, Tree and Run order views of the Build Plan Materials panel, with manual build/buy choices that survive Build Strategy; screenshots in `implemented/` |

First draft mockup; sample data. The ticket's Agent Brief text wins over the picture where they differ.
