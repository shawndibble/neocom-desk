# Scope decisions — Show info sends skills to the skill modal; Made from and Used in start collapsed; placeholder ore mass dropped

_Recorded 2026-12-04._

- **A skill's Show info is always the skill modal.** The item modal opens at once. When the type resolves as a skill, `EntityInfoRoute` replaces `info=type-<id>` with `info=skill-<id>` at the same history depth, and Market's local item info hands over to the skill modal the same way (`useOnSkillType`). The item modal has no plan or unlocks for a skill, and the skill modal already carries hub prices and a Market link. Item links never need to know a type's category, so mail's own skill check is gone.
- **Made from and Used in start collapsed in Item Detail.** This supersedes the defaults in `20261030-165039-item-detail-made-from-section-and-collapsible-used.md` (Made from open; Used in open at 10 rows or fewer). Both still reset to closed when Show info swaps the item, and the state is not persisted.
- **CCP's 1e35 placeholder mass is not shown.** Asteroid and ore types carry `mass: 1e35` in the SDE as a stand-in rather than a real mass. The type-info baker drops attribute 4 when it holds exactly that value, so Show info omits Mass for those types instead of printing a 36-digit kg figure.
