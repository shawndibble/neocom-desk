export interface CurrencyItem {
  typeId: number;
  quantity: number;
  unitPrice: number | null;
}

export interface CurrencyOffer<T extends CurrencyItem = CurrencyItem> {
  lpCost: number;
  requiredItems: readonly T[];
}

export interface CurrencyWorthInput<T extends CurrencyItem> extends CurrencyOffer<T> {
  netRevenue: number | null;
  iskCost: number;
  buildCost: number;
}

export interface CurrencyWorth<T extends CurrencyItem = CurrencyItem> {
  item: T;
  worth: number | null;
}

const MIN_CURRENCY_OFFERS = 2;

function onlyUnpriced<T extends CurrencyItem>(offer: CurrencyOffer<T>): T | null {
  if (offer.lpCost > 0) return null;
  const unpriced = offer.requiredItems.filter((item) => item.unitPrice === null);
  return unpriced.length === 1 && unpriced[0].quantity > 0 ? unpriced[0] : null;
}

export function storeCurrencies(offers: readonly CurrencyOffer[]): ReadonlySet<number> {
  const uses = new Map<number, number>();
  for (const offer of offers) {
    const item = onlyUnpriced(offer);
    if (item) uses.set(item.typeId, (uses.get(item.typeId) ?? 0) + 1);
  }
  return new Set([...uses].filter(([, n]) => n >= MIN_CURRENCY_OFFERS).map(([typeId]) => typeId));
}

export function currencyWorth<T extends CurrencyItem>(
  input: CurrencyWorthInput<T>,
  currencies: ReadonlySet<number>
): CurrencyWorth<T> | null {
  const currency = onlyUnpriced(input);
  if (!currency || !currencies.has(currency.typeId)) return null;
  if (input.netRevenue === null) return { item: currency, worth: null };
  const priced = input.requiredItems.reduce(
    (sum, item) => sum + (item.unitPrice ?? 0) * item.quantity,
    0
  );
  const left = input.netRevenue - input.iskCost - input.buildCost - priced;
  return { item: currency, worth: left / currency.quantity };
}
