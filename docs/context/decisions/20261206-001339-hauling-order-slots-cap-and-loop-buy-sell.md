# Scope decisions — Hauling order slots cap and Loop buy/sell sections (issue #7136)

_Recorded 2026-12-06 · issue #7136._

- **Sell order plans fit the free Order Slots.** Free slots are the active Character's trained total less every open order. A Trip Plan or Loop posts no more sell orders than that, best items first, and says so when slots are the limit. Sell now sells into buy orders and uses no slot. Two lines of one item sold at one hub count as two orders. The Loop shares one count across its legs, as it shares Max spend. With no Character, no skills or no open-orders read, there is no cap.
- **The free slots show where the plan's totals are.** One way's trip summary and Loop's headline read "Order slots: N free of M", in Sell order mode only.
- **A Loop leg splits into Buy, Sell and Stays aboard.** Each folds. Buy carries Copy multibuy; Sell lists what is aboard and sells at the leg's end hub, and carries Copy multisell; Stays aboard lists what rides on. Every column sorts. In Loop the column picker controls these tables, stored apart from One way's.
- **Copy multisell writes "Name Price" lines.** The price is the planned listing price, or for Sell now the lowest buy order the planned units reach, so pasted prices sell everything planned. One line per item, at the lower price when two lines sell one item.
- **An item name opens the row's price math, not Show info.** Show info stays one step away, in that side panel's links and its ⋮.
