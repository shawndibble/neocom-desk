# Scope decisions — A contract opens as a Fitting only when one hull holds every module (issue #7289)

_Recorded 2026-12-10 · issue #7289._

- **"Open as Fitting" is offered only when the included items hold exactly one hull (one line, quantity 1) and every module fits a free slot of its kind on that hull.** The slot counts are the hull's own high, mid, low and rig counts from `shipTree.json`. A module count at or below the slot count passes, so a fit with empty slots is offered; one module too many in any rack removes the action, with no explanation row. Items the contract asks for in return are never read.
- **At least one module is required.** A bare hull, or a hull with only charges and drones, has nothing to infer, so the action is absent.
- **Any subsystem on the contract removes the action, so Strategic Cruisers are not offered.** Their slot counts come from the subsystems, which the hull data does not carry; working them out needs the dogma engine, which the contract detail does not load. A Strategic Cruiser hull with modules fails anyway, because its own high, mid and low counts are zero.
- **A hull missing from the Ship Tree data is not offered** (about 65 of 430 ship types: the Capsule, special-edition hulls such as the Adrestia and Utu). Their slot counts are unknown to the contract detail, and a wrong guess is worse than no action.
- **Slots are the only test.** Hardpoints, rig size, calibration, CPU and powergrid are not checked; the editor's own rule breaks show those once the Fitting is open.
- **Every non-module line goes to cargo with its quantity, drones to the drone bay, fighters to the fighter bay.** No charge is loaded into a module, and a mutated module is placed as its type without its roll, since the contract line carries neither.
- **The editor says "Inferred from contract contents." in a note above the fit,** with one sentence on why (EVE lists what a contract holds, not what was fitted). It stays through the pilot's own edits and a reload, and goes when dismissed or when another Fitting is opened. It rides the navigation's `state` (`fittingOrigin`), not the Fitting Share Code, so a copied link or a saved Fitting does not carry it.
- **The placement reuses the DNA loader's** (`placeLooseItems`, `src/engine/fittings/linkLoader.ts`), the one existing path that fills racks from items with no slot flags.
