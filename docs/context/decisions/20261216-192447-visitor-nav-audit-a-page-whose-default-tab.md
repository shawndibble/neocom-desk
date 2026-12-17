# Scope decisions — Visitor nav audit: a page whose default tab is locked lands a Visitor on its first open tab (issue #7551)

_Recorded 2026-12-16 · issue #7551._

- **The nav audit found the Visitor navigation already correct except for default tabs.** Every page and tab was opened with zero Characters: pages on public data open, tabs that need a Character show their inline log-in prompt, and character-bound pages show the blank shell with the log-in card. Mining and Wallet were the only pages whose rail link is unlocked but whose default tab (Tax, Balance) is locked.
- **A Visitor lands on the page's first open tab when its default tab is locked.** `TabRoute` redirects `/mining` to `/mining/survey` and `/wallet` to `/wallet/lp-store`; a signed-in pilot keeps the default. Rules out hiding or locking those rail links, which would hide the open tab.
- **Skills, Communities, Calendar, Fleets, Corp, Alerts, Overview stay character-bound.** Their data (plans, communities, events, fleet operations) is keyed by Character, so a Visitor sees the log-in card. `/skills/certificates` could be a reference without a Character but is left out of scope.
