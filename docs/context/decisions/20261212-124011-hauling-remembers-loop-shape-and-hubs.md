# Scope decisions — Hauling remembers Loop shape and hubs (issue #7375)

_Recorded 2026-12-12 · issue #7375._

- **The next visit to Hauling reopens in the last Loop shape with the last Loop hubs.** This changes the next-visit default, so the owner picked it. A bare `/market/hauling` link, the Overview widget's included, now opens in the remembered shape.
- **A visit that opens on a link naming a lane (`from` or `to`) is One way.** `shape=one` is the URL default and is never written, so a shared lane link cannot say it; without this rule a remembered Loop would hide the lane it names. Explicit `shape` and `hubs` params still win. A link carrying only `hubs` follows the reader's own remembered shape, and a lane equal to the reader's default hubs is absent from the URL, so it cannot force One way.
- **The Loop's fill and route switches stay per visit.** They were not stored before and the ticket asked for shape and hubs only.
