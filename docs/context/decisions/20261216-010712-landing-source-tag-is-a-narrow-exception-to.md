# Scope decisions — Landing source tag is a narrow exception to no campaign keys

_Recorded 2026-12-16._

- **Our own outbound links carry `?src=<word>`, and the first `$pageview` of a visit sends it as `landing_source`.** The word must be on the `LANDING_SOURCES` allowlist in `src/app/landingSource.ts` (youtube, instagram, reddit, forums, discord, uni, email, creator); anything else is dropped. The parameter is stripped from the address before the app renders, so it never reaches `$current_url`, a share link or a bookmark. This narrows, not reverses, 20261209-064756: referrers, `utm_*` and click IDs are still scrubbed, and no free-text campaign value is ever sent. It exists so we can tell which channel brings visitors who go on to add a character. Adding a channel means adding a word to the allowlist and to the privacy page's example list only if the meaning changes.
