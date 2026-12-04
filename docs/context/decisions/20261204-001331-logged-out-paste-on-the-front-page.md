# Scope decisions — Logged-out paste on the front page (issue #7023)

_Recorded 2026-12-04 · issue #7023._

- **The front page takes a paste with no login, anywhere on the page.** There is no paste box: a page-wide paste listener, as when signed in. A fit opens `/share/fitting?f=<code>` (no write). A cargo list opens `/share/appraisal`, priced live from the public hub prices the signed-in Appraisal uses, with the list carried in history state. A mining scan opens `/survey`, which starts a survey as a scan pasted there already does. A D-Scan opens public `/share/dscan` and a Local list opens public `/share/local`, both reading the paste from history state and storing nothing. Local reuses the Pilot Lookup list with the Standing column and the Here system picker hidden (both need a character); the pilot modal keeps its public Character, Corporation and Employment tabs and has no Interactions tab logged out. Skill plans and blueprint lists show a log-in notice.
- **No stored share link is created logged out.** That would be an anonymous Firebase write. "Log in to keep this" is the way to keep it.
- **A stored appraisal share re-prices live when the visitor changes hub or percent.** It shows the stored view, with its generated and expiry times, until then. The live view drops the stored refine figures and labels its prices "Live prices as of".
- **Price load is held by the existing hub price cache.** There is no extra per-visitor limit; the paste is capped at 20,000 characters.
