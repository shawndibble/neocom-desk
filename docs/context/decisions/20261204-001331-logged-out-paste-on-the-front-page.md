# Scope decisions — Logged-out paste on the front page (issue #7023)

_Recorded 2026-12-04 · issue #7023._

- **The front page takes a paste with no login.** A fit opens `/share/fitting?f=<code>` (no write). A cargo list opens `/share/appraisal`, priced live from the public hub prices the signed-in Appraisal uses, with the list carried in history state. Any other kind shows a log-in line; no Local or pilot lookup runs.
- **No stored share link is created logged out.** That would be an anonymous Firebase write. "Log in to keep this" is the way to keep it.
- **A stored appraisal share re-prices live when the visitor changes hub or percent.** It shows the stored view, with its generated and expiry times, until then. The live view drops the stored refine figures and labels its prices "Live prices as of".
- **Price load is held by the existing hub price cache.** There is no extra per-visitor limit; the paste is capped at 20,000 characters.
