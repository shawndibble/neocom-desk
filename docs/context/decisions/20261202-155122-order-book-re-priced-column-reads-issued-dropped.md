# Scope decisions — Order Book Re-priced column reads issued, dropped first when narrow (issue #6886)

_Recorded 2026-12-02 · issue #6886._

- **The column is labelled "Re-priced" because ESI moves `issued` on a price change.** Checked live on 2026-12-02: two snapshots of The Forge's public orders for 20 busy types, one cache window apart. All 3 orders whose price changed had a new `issued`; none of the 27 orders that only filled had one. So the value is the time since the price was last set, not the order's age. Rules out an "Age" label.
- **Re-priced is the first Order Book column to go when the book is narrow.** The card and Location-squeeze breakpoints are measured without it, so ticking it never makes the book turn into cards sooner. It shows only while the book is wide enough for every picked column plus it; otherwise the tables drop it and the picker keeps it ticked. Cards (and the phone) never show it, so the picker does not offer it there.
- **Re-priced never joins the expanded row's extra facts.** The row already says when the order was issued, so an unticked Re-priced column adds nothing there.
