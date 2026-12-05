# Scope decisions — Show info sends skills to the skill modal; Made from and Used in start collapsed; placeholder ore mass dropped

_Recorded 2026-12-04._

- **A skill's Show info is always the skill modal.** `info=type-<id>` for a skill-category type is replaced (same history depth) by `info=skill-<id>` in `EntityInfoRoute`, and Market's local item info opens the skill modal for skills too. The item modal has no plan or unlocks for a skill, and the skill modal already carries hub prices and a Market link. This routes in one place, so callers never need to know an item's category.
- **Made from and Used in start collapsed in Item Detail.** This supersedes the defaults in `20261030-165039-item-detail-made-from-section-and-collapsible-used.md` (Made from open; Used in open at 10 rows or fewer). Both still reset to closed when Show info swaps the item, and the state is not persisted.
- **CCP's 1e35 placeholder mass is not shown.** Asteroid and ore types carry `mass: 1e35` in the SDE as a stand-in rather than a real mass. The type-info baker drops attribute 4 when it holds exactly that value, so Show info omits Mass for those types instead of printing a 36-digit kg figure.
