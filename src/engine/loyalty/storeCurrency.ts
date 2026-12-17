export interface CurrencyItem {
  typeId: number;
  quantity: number;
  unitPrice: number | null;
}

export interface CurrencyOffer {
  lpCost: number;
  requiredItems: readonly CurrencyItem[];
}

export interface CurrencyWorthInput extends CurrencyOffer {
  netRevenue: number | null;
  iskCost: number;
  buildCost: number;
}

export interface CurrencyWorth {
  typeId: number;
  worth: number | null;
}

function onlyUnpriced(offer: CurrencyOffer): CurrencyItem | null {
  if (offer.lpCost > 0) return null;
  const unpriced = offer.requiredItems.filter((item) => item.unitPrice === null);
  return unpriced.length === 1 && unpriced[0].quantity > 0 ? unpriced[0] : null;
}

export function storeCurrencies(offers: readonly CurrencyOffer[]): number[] {
  const uses = new Map<number, number>();
  for (const offer of offers) {
    const item = onlyUnpriced(offer);
    if (item) uses.set(item.typeId, (uses.get(item.typeId) ?? 0) + 1);
  }
  return [...uses].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([typeId]) => typeId);
}

export function currencyWorth(
  input: CurrencyWorthInput,
  currencies: ReadonlySet<number>
): CurrencyWorth | null {
  const currency = onlyUnpriced(input);
  if (!currency || !currencies.has(currency.typeId)) return null;
  if (input.netRevenue === null) return { typeId: currency.typeId, worth: null };
  let priced = 0;
  for (const item of input.requiredItems) {
    if (item !== currency) priced += (item.unitPrice ?? 0) * item.quantity;
  }
  const left = input.netRevenue - input.iskCost - input.buildCost - priced;
  return { typeId: currency.typeId, worth: left / currency.quantity };
}
