# Scope decisions — Permission counts count every Permission

_Recorded 2026-11-28._

- **The "n of N" Permission count (Settings › Permissions Character strip, the rail's Character switcher) counts every Permission the app can ask for: N is the length of `SCOPE_GROUPS`, so a Permission added later raises N with no other change.** The count left out Corporation, Military Campaigns and the six Write to EVE Permissions, so it read "of 18" while the app asks for 26, and a player could not square the number with the rows on the page. Supersedes the count parts of `20261022-190018` (Corporation left out) and `20261123-173531` (Military Campaigns left out). Accepted cost: a Character missing an opt-in Write to EVE Permission, Corporation without a Corp Role, or Military Campaigns from before it shipped now reads incomplete, and most rosters turn amber until those are granted. The switcher icon still carries no warning dot.
