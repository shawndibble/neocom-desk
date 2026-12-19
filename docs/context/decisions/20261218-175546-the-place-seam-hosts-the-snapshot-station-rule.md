# Scope decisions — The Place seam hosts the snapshot station rule beside the id-block rule

_Recorded 2026-12-18._

- **`resolvePlace` takes a `stationRule` option: `'idBlock'` (the default, unchanged) or `'snapshot'`.**
  The contract and blueprint location readers (`character/contractLocationName`,
  `bpcContracts/blueprintLocation`) each carried their own station-versus-structure
  dispatch, written in decision 20260909-132712: a station the SDE snapshot lists is a
  station, an id a readable snapshot lacks is a structure whatever its id, and an
  unreadable snapshot probes the station record before the structure. They now ask the
  seam for that rule instead of re-implementing it, through one new `PlaceSource` read
  (`snapshotStation`, the three-valued `lookupNpcStation`). Extending the seam to these
  two callers does not contradict decision 20261015-104813, which scoped it to the callers
  that existed then.

- **This changes no classification.** "Is it a station?" is still decided three ways: the
  id blocks of `esi/locationIds` (the seam's default), the snapshot (these two readers) and
  the private `MAX_NPC_STATION_ID` of `stockTargetsData`. Which is right is the user's to
  rule; until then the seam holds two of the three side by side and the two readers name
  their choice at three call sites, so a ruling is three one-word edits, not a hunt through
  private dispatch.
  `callerStationRule.test.ts` pins both readers' outputs and ESI requests over ids either
  side of every block boundary, a structure only another stored Character can see, and an
  unreadable snapshot.

- **`systemId: false` joins `name: false`, so a name-only reader reads only the name.** The
  structure branch reads name and system together, and a second concurrent structure read
  is a read (and, on a cold cache, a request) that a name-only caller never made. The
  unreadable-snapshot probe stays sequential (name, then system) for the same reason: it
  keeps the order of reads the readers always had.

- **A structure only another stored Character can see resolves its blueprint location to a
  name with no system, region or space; that predates this change and is pinned, not fixed.**
  `loadBlueprintLocation` reads the structure's name and system concurrently, and only the
  name comes back through the Character roster; its contract-name and system-name siblings,
  which read one field each, resolve fully. Fixing it changes what a user sees, so it waits
  for its own ticket.
