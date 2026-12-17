# Scope decisions — Corp spending by source: widget reads the master wallet, archive keyed by corp and division (issue #7564)

_Recorded 2026-12-17 · issue #7564._

- **The widget's Spending by source reads the master wallet only.** The page follows its division picker. The board has no division setting, and the Income by source widget already reads the master wallet.
- **Corp history reuses the personal wallet archive, keyed by `-(corporationId * 10 + division)`.** No new table or Dexie version. A negative key never collides with a character id. Archive rows are never sent to a server.
- **Change against the previous 30 days shows only when the archive covers both windows with no gap.** Otherwise the cell is unknown, never zero.
- **SRP payouts are money-out donations matching a Paid SRP claim on pilot, amount and UTC day.** Each claim matches one donation. Reading claims needs SRP access; without it every donation shows as Donations out.
- **Market buys come from corp transactions; `market_transaction` journal rows are skipped** so a buy is never counted twice.
- **On the Corp Wallet page, spending by source is a third view ("By source") in the Where the ISK went panel, not a page panel.** It always covers the last 30 days and ignores the journal range. The panel's Type and Party tables are cards on a phone.
- **The Divisions picker has an All divisions choice (`?division=all`).** The eight wallets are independent; division 1 is the Master Wallet, not a sum. All adds up every division's spending by source (change against the previous 30 days only when every division's archive covers both windows). The journal and the panel's Type and Party views have no cross-division merge, so under All they keep showing the first division (the Master Wallet), and a line under the picker says so.
