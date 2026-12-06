import { useEffect, useMemo, useRef, useState } from 'react';
import type { AppraisalNetFees, RefineBasis } from '@/engine/market/appraisal';
import { subtractOwned } from '@/engine/market/appraisalOwned';
import type { ResolvedStandings } from '@/engine/market/standings';
import {
  appraisalSellGroups,
  type AppraisalTurnInLookup,
} from '@/engine/market/appraisalSellGroups';
import { groupTurnInPile } from '@/engine/market/turnInPile';
import { traderPlace, turnInGroupMultibuy } from '@/features/campaigns/turnInContent';
import type { TurnInOfferDetail } from '@/features/campaigns/useTurnIns';
import { writeToClipboardLater } from '@/lib/clipboard';
import { appraisalMultibuyText } from './appraisalMultibuyText';
import { appraisalSellListText } from './appraisalSellListText';
import type { AppraisalController } from './useAppraisal';

export type CopyList = 'sellNow' | 'list' | 'refine' | 'turnIn' | 'multibuy';

export const COPY_LISTS: readonly CopyList[] = ['sellNow', 'list', 'refine', 'turnIn', 'multibuy'];

export interface TraderCopyList {
  key: string;
  label: string;
  count: number;
  text: string;
}

export type CopyListTexts = Record<CopyList, { count: number; text: string }> & {
  traders: TraderCopyList[];
};

function copyListOf<T>(items: readonly T[], toText: (items: readonly T[]) => string) {
  const text = toText(items);
  return { count: text === '' ? 0 : text.split('\n').length, text };
}

type Result = AppraisalController['result'];

interface PlanInputs {
  refineBasis: RefineBasis;
  standing: ResolvedStandings;
  pricePercent: number;
  turnIn: AppraisalTurnInLookup<TurnInOfferDetail> | null;
}

function feesOf(result: NonNullable<Result>, standing: ResolvedStandings): AppraisalNetFees {
  return {
    accountingLevel: result.accountingLevel ?? 0,
    brokerRelationsLevel: result.brokerRelationsLevel ?? 0,
    standing,
  };
}

function listsFor(
  result: Result,
  owned: ReadonlyMap<number, number> | null,
  { refineBasis, standing, pricePercent, turnIn }: PlanInputs
): CopyListTexts {
  const sellGroups =
    result === null
      ? null
      : appraisalSellGroups(result.appraisal, {
          refineBasis,
          fees: feesOf(result, standing),
          pricePercent,
          turnIn,
        });
  const items = result?.appraisal.items ?? [];
  const multibuyItems = owned ? subtractOwned(items, owned) : items;
  const traders = traderListsFor(sellGroups?.turnIn ?? [], turnIn);
  return {
    sellNow: copyListOf(sellGroups?.sellNow ?? [], appraisalMultibuyText),
    list: copyListOf(sellGroups?.list ?? [], appraisalSellListText),
    refine: copyListOf(sellGroups?.refine ?? [], appraisalMultibuyText),
    turnIn: {
      count: traders.reduce((sum, trader) => sum + trader.count, 0),
      text: traders.map((trader) => trader.text).join('\n'),
    },
    multibuy: copyListOf(multibuyItems, appraisalMultibuyText),
    traders,
  };
}

function traderListsFor(
  items: readonly { typeId: number; name: string; quantity: number }[],
  turnIn: AppraisalTurnInLookup<TurnInOfferDetail> | null
): TraderCopyList[] {
  if (turnIn === null) return [];
  const pile = groupTurnInPile(
    items.flatMap((item) => {
      const offer = turnIn.offerFor(item.typeId);
      return offer === null
        ? []
        : [
            {
              name: item.name,
              quantity: item.quantity,
              offer,
              contributed: turnIn.contributedTo?.(offer.objectiveId) ?? undefined,
            },
          ];
    })
  );
  return pile.groups.map((group) => ({
    key: group.key,
    label: traderPlace(group.traderName, group.lines[0]?.offer.systemName ?? null),
    ...copyListOf(group.lines, () => turnInGroupMultibuy(group)),
  }));
}

function textOf(lists: CopyListTexts, list: CopyList, trader?: string) {
  if (list !== 'turnIn' || trader === undefined) return lists[list];
  return lists.traders.find((entry) => entry.key === trader) ?? { count: 0, text: '' };
}

export function useAppraisalCopyLists({
  result,
  owned,
  settleLive,
  refineBasis,
  standing,
  pricePercent,
  turnIn = null,
}: {
  result: Result;
  owned: ReadonlyMap<number, number> | null;
  refineBasis: RefineBasis;
  standing: ResolvedStandings;
  pricePercent: number;
  settleLive: AppraisalController['settleLive'];
  turnIn?: AppraisalTurnInLookup<TurnInOfferDetail> | null;
}) {
  const [copied, setCopied] = useState<{ list: CopyList; count: number } | null>(null);
  const [pending, setPending] = useState<CopyList | null>(null);
  const busy = useRef(false);
  useEffect(() => {
    if (copied === null) return;
    const timer = setTimeout(() => setCopied(null), 2500);
    return () => clearTimeout(timer);
  }, [copied]);

  const plan = useMemo(
    () => ({ refineBasis, standing, pricePercent, turnIn }),
    [refineBasis, standing, pricePercent, turnIn]
  );
  const copyLists = useMemo(() => listsFor(result, owned, plan), [result, owned, plan]);

  async function handleCopy(list: CopyList, trader?: string) {
    if (textOf(copyLists, list, trader).text === '' || busy.current) return;
    busy.current = true;
    setPending(list);
    setCopied(null);
    try {
      let count = 0;
      await writeToClipboardLater(
        (async () => {
          const settled = (await settleLive()) ?? result;
          const lists = settled === result ? copyLists : listsFor(settled, owned, plan);
          const copy = textOf(lists, list, trader);
          if (copy.text === '') throw new Error('nothing to copy');
          count = copy.count;
          return copy.text;
        })()
      );
      setCopied({ list, count });
    } catch {
    } finally {
      busy.current = false;
      setPending(null);
    }
  }

  return { copied, pending, copyLists, handleCopy };
}
