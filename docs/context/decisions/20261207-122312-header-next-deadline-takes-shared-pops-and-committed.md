# Scope decisions — Header next deadline takes shared pops and committed events

_Recorded 2026-12-07._

- **The header's next deadline takes the Calendar widget's soonest Shared Pop as well as its soonest committed calendar event.** A Shared Pop has no widget of its own to put a deadline forward, so it never reached the header while skills, jobs and planets did. Other Calendar kinds stay out, since their own widgets already contribute and would be listed twice. Only the pop itself counts, not the muted expiry row that follows it, and the widget's Types filter still does not narrow the header.
