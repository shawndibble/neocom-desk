# Scope decisions — Blueprint tier picker rows carry a Use button, opt-in plan-cost columns and a footer hand-entry form (issue #6937)

_Recorded 2026-12-03 · issue #6937._

- **Each pickable row has a visible Use button on desktop, beside the row click.** The owner asked for one: a click on a contract row can open the contract instead of picking it, so the row click alone did not read as "pick this". The automatic pick shows Auto instead. On a phone the card tap picks and the Pick column is dropped, so the card stays two or three lines. This is an exception to §6c restraint for this table only.
- **Price is the default figure; "For N runs" and ISK/run are opt-in columns.** They sit in a column picker (stored as `bpAcqVisibleColumns`) so the default table fits a 64rem modal without a sideways scroll. The default sort is Price, with owned rows first.
- **The hand-entered ME/TE/price form lives in the modal footer.** It is the "got one elsewhere" escape hatch, reachable from any scroll position. Before this it was buried under the table.
- **One FilterBar.** Source chips stay inline. Type, minimum ME and TE, distance, trade hub, contract region and hide-blocked go in the funnel box, and those that are set show as pills.
- **A grouped offer count reads "×14", without the word "offers"**, to save width. The full wording is in its title.
