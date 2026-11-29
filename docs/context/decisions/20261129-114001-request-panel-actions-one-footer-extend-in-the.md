# Scope decisions — Request panel actions: one footer, Extend in the last week, admin Remove on others' Requests

_Recorded 2026-11-29._

- **The Request panel's requester and admin actions sit in one footer bar under a divider.** Edit and Extend on the left, Close or Reopen on the right for the requester; an admin viewing another Member's Request gets only Remove request, on the right. This replaces the three separate button rows the panel had grown.
- **Extend is offered only in a Request's last 7 days, or once it has expired (`offersExtend`, `EXTEND_OFFER_DAYS`).** The callable sets the expiry to the later of the current one and 30 days from now, so pressing it with weeks left adds almost nothing. The rule is UI-only: `extendCommunityRequestCallable` still accepts an early extend. Supersedes the unqualified "the requester can extend" in `20261014-221403`.
- **An admin's Remove request applies to other Members' Requests only.** On their own Request an admin has Close, and a closed Request is swept 7 days after `closedAt`, so a second "end it" button only competed with Close. Supersedes "the admin can remove any Request" in `20261015-005522` for the admin's own Requests; the callable is unchanged.
- **A Pledge's admin removal is a red × `IconButton` on its row**, named "Remove {name}'s Pledge", per DESIGN.md §6c. It still goes through the deferred-commit Undo toast. Supersedes the labelled "Remove…" button in `20261015-005522`.
