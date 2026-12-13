# Fleets

`/fleets` (nav: Social group). Plan a Fleet Op, take sign-ups, track Attendance while the boss is in fleet, and split a payout. Plan and mockups: `docs/design/mockups/fleet-ops/README.md`.

Code: `src/routes/{Fleets,FleetOpPage,FleetStats,FleetPayouts,SharedFleetOp}.tsx`, `src/features/fleets`, pure rules in `src/engine/fleets`.

## Summary

| Feature                 | What                                                          | Where                                                        |
| ----------------------- | ------------------------------------------------------------- | ------------------------------------------------------------ |
| Ops list and op page    | Plan, sign up, waitlist, track, summarise                     | `Fleets.tsx`, `FleetOpPage.tsx`                              |
| Tracking                | The boss's open tab reads the fleet                           | `FleetTracker.tsx`                                           |
| Ctrl+K                  | Live and upcoming ops, New op, Start tracking                 | `commandPalette/fleetOpsProvider.ts`, `FleetCommandHost.tsx` |
| Calendar                | Ops as their own kind; make or link one from an in-game event | `fleetBoardSources.ts`, `CalendarEventFleetOp.tsx`           |
| Overview and Corp Board | Fleet ops, corp fleet ops and roles widgets                   | `overview/widgets/data/fleetModels.ts`                       |
| Community               | Fleet ops tab                                                 | `CommunityFleetOpsTab.tsx`                                   |
| SRP                     | Pilot picks an op; officer sees an untracked flag             | `useSrpFleetOps.ts`, `engine/fleets/lossOp.ts`               |
| Show Info               | Ops flown together, in Interactions                           | `interactions/fleetSource.ts`                                |
| Alert                   | "Fleet op starting", 30 minutes ahead, while the app is open  | `engine/fleets/fleetAlert.ts`                                |

## Persistence

Ops live in the Dexie table `fleetOps` and pilot notes in `fleetPilots`, and ops are kept 1 year after they end. The UI reads Dexie only.

A Private op never leaves the device. Every other audience is mirrored to Firestore `fleetOps/{id}`, written only by the `fleetCall` actions (`functions/src/fleetOps*.ts`; rules deny all client access). `fleetSync.ts` pushes what differs from the last server copy (`engine/fleets/sync.ts`) and pulls what the signed-in Characters may see. A closed op, with its attendance and sign-ups, leaves the server 30 days after it ends. Pilot notes and alliance or link payouts stay on the device. A pilot who picks an op on their own SRP claim stores its id and name on the claim.

## Settings

`features/fleets/fleetSettings.ts`, edited from the Fleets page cog or Settings, Fleets. Both are synced settings.

- Payout defaults (`sync.fleetPayoutDefaults`): split rule, hold-back %, and the hub and price basis for pasted loot. A new payout starts from them and each payout can change them.
- Reimbursement Rule Sets (`sync.fleetReimbursement`): percentage of the loss, optional most per claim, claim window (1 to 30 days) and optional hull or hull class rules, priced by the corp SRP rule engine.

## Loss reimbursement

Community and public-link ops only; corp ops use corp SRP. The creator picks a rule set in the op dialog (last used preselected) and it is copied onto the op, so later edits don't change it. The terms show on the op, the sign-up dialog and the public page.

A pilot on the op files a killmail link for their own loss. The creator sees every claim with flags (not seen on the op, different hull, outside the window, lost outside the op's time), approves or rejects with a reason, then pays in game and marks it paid. A wallet journal match is shown but never ticks Paid. A live op shows claims on its Overview, a past op on its Summary.

Pure rules: `functions/src/fleetReimbursement.ts`, re-exported and extended by `engine/fleets/reimbursement.ts`. Server: the `fileFleetClaimCallable` and `decideFleetClaimCallable` actions of `fleetCall` (`fleetClaimsStore.ts`), stored under `fleetOps/{id}/claims`. Only the claimant files their own claim; only the creator decides. Once the server has dropped an op, the creator's device decides locally.

## Scopes

`esi-fleets.read_fleet.v1`, a default Permission. It only answers while the Character is fleet boss.

## Not built

Fleet invites, setting contact standings, server push for fleet alerts, and payouts for corp, alliance or public-link ops.
