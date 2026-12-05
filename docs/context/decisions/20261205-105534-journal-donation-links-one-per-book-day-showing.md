# Scope decisions — Journal donation links: one per book day, showing the payment's share

_Recorded 2026-12-05._

- **A wallet journal donation to a Corp Tax Book corp lists one Mining tax link per book day the payment paid, not one per row.** The book applies a Miner's money to whole days, oldest first, across all of the Miner's characters (`applications.payments[].days`), so a day is the unit a payment touches. One link per row repeated the day's total under every donation that touched it: a 6.5M payment to three days showed six links summing to ~39.7M. Splitting each day's share across its rows in proportion was ruled out: it invents per-character figures the book never computes and keeps the noise of several links per day.
- **Each link shows the share this payment applied and, when it did not cover the whole day, the day's total: "Mining tax 2026-11-06 · 2,205,546 of 19,424,052 ISK".** A day this payment fully paid shows just the amount. The day's total is the sum of the Miner's rows on that date. So the links under one donation add up to the payment less any credit left over.
- **The link opens the paying character's row for that day, else the day's first row by id.** The tax page opens on a row; the payer's own row is the one they most likely recognise.
- **A partly paid day keeps its own link line even when the donation has a memo.** A sole link normally turns the memo into the link and drops the amount line; for a partial day that would hide the share, so the memo stays plain text there.
