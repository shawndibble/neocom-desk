# Scope decisions — Training on All characters reads every Character's queue

_Recorded 2026-11-29._

- **Training takes the All characters scope, from its own `trainingAll` feed.** It loads each Character's skill queue with the queue scope. The merged calendar board cannot serve it: it lists clocks, so a Character with an empty queue — the one the view is for — is missing from it. A Character whose queue could not be read at all is left out; one needing a login is kept and flags the widget.
- **On All characters the headline is the count of Characters not training** (unit "not training", warning when the Not training alert is on), or every Character's count with unit "training" when none is idle. The second line names the shortest queue and when it runs out.
- **The Table lists one row per Character: Training (the skill now, or Not training), Skill ends, Queue ends,** with Characters not training first, then the shortest queue. It is the text route for the chart.
- **Chart sizes on All characters: a ring of Characters training at Small (a true fraction), time left in each queue as bars at Medium, a lane per Character at Large (2 days) and Full (7 days).** Each lane names its queue end or "Not training" on a second line, so the state is never the bar alone.
- **The header Character's Chart gains sizes too: a ring for the level training now (share of the level done, from its ESI start) at Small, the queue split bar at Medium, the queue as one lane at Large and Full.** A queue entry with no ESI start draws from the previous entry's finish; that is the same queue order the client shows, not an invented time.
- **Accelerators stay on the header-Character view.** They are per Character and the All characters view would need a column for them; that waits for demand.
