# Scope decisions — The unused LpStorePicker and closed-ticket mockups are deleted (issue #7368)

_Recorded 2026-12-12 · issue #7368._

- **`LpStorePicker`, its option ordering and its strings are deleted.** Nothing has mounted it since Wallet's Balance dropped its Loyalty Points panel. This replaces the "Wallet's Loyalty Points card keeps `LpStorePicker`" line of `20261009-163837`.
- **The Corp Tax Book mockup story is deleted with its closed ticket**, replacing the "keep the old state as design history" line of `20261026-140508`; git history keeps it. Some `src/mockups/corpTaxBook*` and `vettingRawData*` modules stay only because mockups that are still open import them.
- **A mockup is deleted only when its folder or README row names a closed issue.** Screenshot folders that name none, and mockups with no issue, stay.
