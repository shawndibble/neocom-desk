import { useState } from 'react';
import { Navigate, useLocation, useSearchParams } from 'react-router-dom';
import { MARKET_TABS } from '@/app/pageTabs';
import { useMarkPublicRouteRendered } from '@/app/routeFocus';
import { LiveAppraisalScreen } from '@/features/market/LiveAppraisalScreen';
import { percentOf, repriceChoice, type RepriceChoice } from '@/features/market/repriceChoice';
import {
  PRICE_PERCENT_PARAM,
  parsePricePercentParam,
  DEFAULT_PRICE_PERCENT,
} from '@/features/market/pricePercent';
import { tabPath } from '@/lib/pageTabs';
import type { MarketAppraiseState } from '@/lib/shortcuts';
import { DEFAULT_TRADE_HUB, getTradeHub } from '@/market/hubs';

export function PublicAppraisal() {
  useMarkPublicRouteRendered();
  const given = (useLocation().state as Partial<MarketAppraiseState> | null)?.appraiseText;
  const [text] = useState(given);
  const [params] = useSearchParams();
  const [choice, setChoice] = useState<RepriceChoice>(() =>
    repriceChoice(
      getTradeHub(params.get('hub') ?? '')?.id ?? DEFAULT_TRADE_HUB.id,
      parsePricePercentParam(params.get(PRICE_PERCENT_PARAM)) ?? DEFAULT_PRICE_PERCENT
    )
  );
  if (!text) return <Navigate to="/" replace />;
  const query = new URLSearchParams({
    hub: choice.hubId,
    [PRICE_PERCENT_PARAM]: String(percentOf(choice)),
  });
  return (
    <LiveAppraisalScreen
      text={text}
      choice={choice}
      onChange={setChoice}
      openInApp={{
        path: `${tabPath(MARKET_TABS, 'appraisal')}?${query.toString()}`,
        state: { appraiseText: text } satisfies MarketAppraiseState,
      }}
    />
  );
}
