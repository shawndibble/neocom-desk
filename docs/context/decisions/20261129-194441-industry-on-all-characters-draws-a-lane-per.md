# Scope decisions — Industry on All characters draws a lane per Character

_Recorded 2026-11-29._

- **On All characters, Industry's Chart view changes with size: a ring at Small, the free-slot bars at Medium, a lane per Character at Large (12 hours back, 2 days ahead) and Full (1 day back, 7 days ahead).** The question at that scope is "which alt has nothing running", and a lane per Character answers it at a glance. The header-Character Chart is unchanged at every size.
- **A Character with no job running is named on its lane ("No jobs · 8 free"), not left to an empty track.** A job delivered in the last day still draws its bar, so an empty lane alone would not mean the Character has nothing running. The wording avoids "idle", which the glossary gives to PI facilities.
- **Lanes list Characters with nothing running first, then by free slots, most first.** They are what the chart is for, so the lane cap ("+N more Characters") never cuts one while a busy Character is shown.
- **Every lane carries its free-slot count on a second line.** A Character running one job with nine free slots is nearly free; bars alone cannot show that. The Timeline lane grows to fit its notes, so a one-job lane is two rows tall.
- **The Small ring is the share of job slots in use across every Character, and names how many have no job running.** Slots in use over slots owned is a true fraction, so the ring guardrail holds.
- **Lanes need each Character's own job ids, carried on the slot row (`jobIds`).** The typed character jobs shape has no installer (only the corporation shape does), and a cached board from before this change has no `jobIds`, so Industry then keeps one chart at every size until the next load rather than guessing ownership.
- **Corp jobs now carry their ESI start into the board,** so Coming up draws a running corp job as a bar instead of a diamond, like a character job.
- **Deferred: Full split by activity, and activity colours.** The design's Full is lanes per Character × activity; this slice draws one lane per Character in the industry-job colour, because an activity palette does not exist yet. Both wait for the Industry per-kind design slice.
- **The All-characters Table stays the free/max slot table per pool.** It is the text route for free slots; which Characters have nothing running reaches screen readers through the chart summary.
