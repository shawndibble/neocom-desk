# Scope decisions — PI colony templates leave out the Command Center (issue #7295)

_Recorded 2026-12-12 · issue #7295._

- **A colony's copied template never lists the Command Center.** Its pin is left out, and so is any
  link or route that touches it. None of the 83 community templates checked holds one, and a player
  reported the client refusing to export a layout linked to it. CCP does not document the format, so
  this rests on that evidence and the owner's in-game check; if the client turns out to carry the
  Command Center, the serializer is the one place to change.
