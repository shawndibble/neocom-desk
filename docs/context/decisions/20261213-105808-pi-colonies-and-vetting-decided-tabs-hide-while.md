# Scope decisions — PI Colonies and Vetting Decided tabs hide while they have nothing to show

_Recorded 2026-12-13._

- **PI → Colonies is left out of the tab strip, rail and command palette once it is known that no Character on the device has a colony.** The empty tab only linked to Plan. An unread list is not "no colonies", so the tab shows until the active Character's list has been read. An alt with colonies keeps it, because the tab holds the show-other-characters toggle.
- **Corp Vetting → Decided appears once there is a decision, and a queue with only Open has no tab strip.** Reviews are read by the Vetting page, so the rail and command palette list Decided only after that page has loaded this session.
- **Both stay in the strip while they are the open tab**, as Industry → Logs does.
