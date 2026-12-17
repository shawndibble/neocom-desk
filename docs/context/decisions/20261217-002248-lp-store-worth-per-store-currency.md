# Scope decisions — LP Store: worth per store currency (issue #7547)

_Recorded 2026-12-17 · issue #7547._

- **A store currency is an item with no market price that an offer costing no LP charges, as that offer's only unpriced item, on at least two such offers.** Event stores (Nexus FreeNet's Cryonic Components) charge items and 0 LP; an ordinary LP store's unpriced tag on an LP offer, or one stray 0-LP offer, never turns into a currency, so no LP store grows a column because one order book is empty. Nothing is hard-coded: an item that gains a market price stops being a currency.
- **Worth per item = (net revenue − ISK cost − build cost − priced required items) ÷ the currency quantity.** The currency is never counted free: when nothing prices the product the worth stays empty ("—"), like an unpriced ISK/LP.
- **An offer with LP and a currency item gets no worth per item.** Splitting its value between LP and the item needs an LP Value and an item value at once; no event store mixes them, so it waits for one that does.
- **Exchange offers (one currency into another, e.g. True Cryonic → Cryonic) show no worth.** Their product is itself unpriced. Comparing the two currencies through the exchange rate is left for later; the pilot reads each offer's worth in its own currency.
- **One "Worth / item" column, not one per currency.** The offers panel is 28rem wide on desktop; offers are grouped under a "Paid in <item> · N offers" header, so each figure is compared only with offers in the same currency. A store with no LP offers drops the empty ISK/LP column and sorts by worth per item.
