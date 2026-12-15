# Scope decisions — Fleet tracking runs in the boss tab, server optional

_Recorded 2026-12-13._

- **Tracking runs in the boss's browser tab by default.** A hidden or covered window can read late or not at all, so the op shows its gaps.
- **The boss can choose server tracking for one op, to cover the whole fleet.** It needs a new narrow grant (fleet read only). CLAUDE.md names the only refresh tokens that may leave the device, so this needs its own ADR before it is built.
