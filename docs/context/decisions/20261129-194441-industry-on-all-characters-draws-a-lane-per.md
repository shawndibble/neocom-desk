# Scope decisions — Industry on All characters draws a lane per Character

_Recorded 2026-11-29._

- **On All characters, Industry's Chart view changes with size: a ring at Small, the free-slot bars at Medium, a lane per Character at Large (12 hours back, 2 days ahead) and Full (1 day back, 7 days ahead).** The question at that scope is "which alt has idle slots", and a lane per Character answers it at a glance: an empty lane is a Character with nothing running. The header-Character Chart is unchanged at every size.
- **Lanes list idle Characters first, then by free slots, most first.** An idle alt is what the chart is for, so it must never be the lane cut by the lane cap ("+N more Characters").
- **Each lane carries its free-slot count on a second line.** A Character running one job with nine free slots is nearly idle; the bars alone cannot show that. The Timeline lane grows to fit its notes, so a one-job lane is two rows tall.
- **The Small ring is the share of job slots in use across every Character, and names how many Characters are idle.** It is a true fraction (slots in use over slots owned), so the ring guardrail holds.
- **Lanes need each Character's own job ids, carried on the slot row (`jobIds`).** The character jobs endpoint's typed shape has no installer, and a cached board from before this change has no `jobIds`, so Industry then keeps one chart at every size until the next load rather than guessing ownership.
- **Corp jobs now carry their ESI start into the board,** so Coming up draws a running corp job as a bar instead of a diamond, like a character job.
- **Every Character lane uses the industry-job colour.** Colouring by activity would need a palette that does not exist yet; that waits for the Industry per-activity design.
