# Scope decisions — Training on All characters reads every Character's queue

_Recorded 2026-11-29._

- **Training takes the All characters scope, from its own `trainingAll` feed.** It loads each Character's skill queue with the queue scope. The merged calendar board cannot serve it: it lists clocks, so a Character with an empty queue — the one the view is for — is missing from it. A Character whose queue could not be read is left out and named in a note ("N Characters' queues could not be read").
- **A Character needing a login with nothing cached is unknown, not idle.** It sorts last, reads "Log in again to see this", stays out of the not-training count and the ring's fraction, and adds a note to the headline. The widget only blocks for permission when every Character needs a login; otherwise it shows the rest with the stale-data note, as Wallet does.
- **On All characters the headline is the count of Characters not training** (unit "not training", warning when the Not training alert is on), or the count training when none is idle. The second line names the shortest queue and when it runs out. The soonest skill finish feeds the header's next deadline.
- **The Table lists one row per Character: Training (the skill now, or Not training), Skill ends, Queue ends,** not training first, then the shortest queue, unknown last. It is the text route for the chart.
- **Chart sizes on All characters: a ring of Characters training at Small (a true fraction over the Characters whose queue is known), time left in each queue as bars at Medium, a lane per Character at Large (2 days) and Full (7 days).** Each lane names its queue end or "Not training" on a second line.
- **The header Character's Chart gains sizes too: a ring of the level training now at Small, the queue split bar at Medium, the queue as one lane at Large and Full.** The ring is drawn only when ESI gives the level's start, so it is always the share of the level done; a queue entry with no ESI start is a diamond at its finish, never a bar stretched from the previous entry.
- **The header Character's not-training headline now reads "Not training"**, the glossary's Character Not Training, instead of "Idle", which the glossary gives to PI facilities.
- **Accelerators stay on the header-Character view.** They are per Character and the All characters view would need a column for them; that waits for demand.
- **Lane-per-Character timelines share one builder, `entityLanes`** (Industry and Training); Coming up keeps its lane-per-clock-kind packing and shares only `marksAhead`.
