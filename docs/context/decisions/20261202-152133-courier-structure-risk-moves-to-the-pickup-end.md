# Scope decisions — Courier Structure risk moves to the pickup end (issue #6841)

_Recorded 2026-12-02 · issue #6841._

- **The Structure completion risk flags the pickup end, not the delivery end.**
  Supersedes the "Only the delivery end carries the structure flag" bullet of
  `20260912-172628-courier-risk-flags-state-a-condition-never-a.md`. Upwell
  Cargo Deposit (September 2018) lets a pilot drop cargo into a structure, and
  complete a courier contract there, without docking or tether rights
  ([CCP Fozzie](https://forums.eveonline.com/t/september-upwell-cargo-deposit/101727),
  [CCP update card](https://devtrackers.gg/eveonline/p/90e6d8cc-upwell-cargo-deposit),
  [Haulers Guide](https://github.com/cyramica/haulers-guide/blob/master/docs/contracts.md)).
  Cargo Deposit is deposit-only, so the trap is a pickup: a public courier is
  accepted remotely and the collateral taken then, and a hauler who cannot dock
  at the pickup structure cannot collect the cargo. **Hide risky routes** now
  hides structure pickups and keeps structure deliveries.

- **A delivery to an unplaced J-space structure is no longer hidden.** The
  2026-09-12 decision hid it only through the structure flag: a structure that
  is only a destination has no region, so `no-gate-route` cannot fire for it.
  Accepted: the flag claimed a docking trap that no longer exists, and keeping
  it to stand in for an unknowable gate route would state a condition we cannot
  see. A J-space _pickup_ still reads `no-gate-route` from the contract's
  region.

- **Not done here:** no ESI probe of a structure's access list, and no flag for
  Cargo Deposit's own limits (10 km range, weapons or criminal timer, cloak).
