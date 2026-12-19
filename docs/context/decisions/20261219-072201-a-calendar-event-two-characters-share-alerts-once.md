# Scope decisions — A calendar event two Characters share alerts once

_Recorded 2026-12-19._

- **A corp or alliance calendar event on several Characters' calendars alerts
  once, not once per Character.** The Occurrence Key keeps the Character id, so
  every projection row, feed row and delivered mark is unchanged. The dedupe
  groups by the key with the Character prefix removed (`acrossCharactersKey`).
  This does not reopen `20261023-212249-world-scoped-alerts-share-one-occurrence-key-across.md`:
  a shared key would make two Characters write and sweep one `{deviceId}:{key}`
  document, and would re-fire events already delivered under the old key.
- **Foreground** (`keepOneSharedFire`): one Character delivers it, chosen the
  same way as the nearby alerts: one who has the event on for a live channel,
  then the lowest id. Only fires from one poll cycle are compared.
- **Scheduled Push** (`projectionRebuild`): rows are already filtered to the
  Characters who may project the event, so the lowest Character id among them
  keeps its row and the others upload none. Accepted: if the backend rejects
  that Character's registration, the event does not push for the others until
  the next rebuild.
