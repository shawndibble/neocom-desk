# Scope decisions — Calendar gains the This character / All characters filter (issue #7031)

_Recorded 2026-12-04 · issue #7031._

- **Personal events no longer stay on the active Character.** This supersedes the personal-events line of `20261112-062106-calendar-shows-corporation-deadlines-for-every-readable-corporation.md`. The Calendar header carries the standard character filter (page key `calendar`, starting from the shared "Default characters shown" setting); All characters loads `loadAllCalendarBoard`, the loader the Overview already used. This character is unchanged.
- **A row names its owner in its dim line** only in the All characters view; each own clock carries `characterId` and `characterName`. Corporation rows carry neither and stay de-duplicated across Characters.
- **An RSVP is sent as the row's owner.** `EventDetailModal` takes the owner's id and name, says "Answering as {name}", and PUTs with that id. When the owner lacks the RSVP Permission the buttons are disabled and the owner-named grant banner is the reason. It is never sent as another Character.
- **An event two Characters were both invited to stays one row**, owned by the Character with the most committed answer (the existing merge rule). Not decided against splitting it per Character; open follow-up.
- **Following a row link makes its owner the active Character first**, since the target pages read the active Character.
- **The export gains a Character column**, blank in the This character view.
