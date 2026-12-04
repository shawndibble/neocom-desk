import { useCallback, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useCharacterCountOrLoading } from '@/features/character/useCharacters';
import {
  Button,
  EmptyState,
  Field,
  Fields,
  NativeSelect,
  Spinner,
  TextInput,
} from '@/components/ui';
import type { Appraisal } from '@/engine/market/appraisal';
import { ShareShell, type OpenInApp } from '@/features/share/ShareShell';
import { useKeptLoad, useKeyedLoad } from '@/lib/useAsyncLoad';
import { DEFAULT_TRADE_HUB, getTradeHub, TRADE_HUBS, type TradeHub } from '@/market/hubs';
import { appraisePaste, type AppraisalOutcome } from './appraisalData';
import { AppraisalShareScreen } from './AppraisalShareScreen';
import { parsePricePercentParam } from './pricePercent';
import { percentOf, type RepriceChoice } from './repriceChoice';

export function RepriceControls({
  choice,
  onChange,
}: {
  choice: RepriceChoice;
  onChange: (next: RepriceChoice) => void;
}) {
  const { t } = useTranslation();
  const invalid = parsePricePercentParam(choice.percentText) === null;
  const signedOut = useCharacterCountOrLoading() === 0;
  return (
    <div className="flex flex-wrap items-end gap-3 border-b border-line px-1 py-2">
      <Fields variant="stacked">
        <Field label={t('publicAppraisal.hubLabel')}>
          <NativeSelect
            value={choice.hubId}
            onChange={(event) =>
              onChange({ ...choice, hubId: event.target.value as TradeHub['id'] })
            }
          >
            {TRADE_HUBS.map((hub) => (
              <option key={hub.id} value={hub.id}>
                {hub.systemName}
              </option>
            ))}
          </NativeSelect>
        </Field>
      </Fields>
      <Fields variant="stacked">
        <Field label={t('publicAppraisal.percentLabel')}>
          <TextInput
            inputMode="decimal"
            className="w-24"
            value={choice.percentText}
            aria-invalid={invalid}
            onChange={(event) => onChange({ ...choice, percentText: event.target.value })}
          />
        </Field>
      </Fields>
      {signedOut && <p className="text-xs text-text-dim">{t('publicAppraisal.keepHint')}</p>}
    </div>
  );
}

interface LiveResult {
  outcome: AppraisalOutcome;
  hub: TradeHub;
  percent: number;
  at: number;
}

export function LiveAppraisalScreen({
  text,
  choice,
  onChange,
  openInApp,
}: {
  text: string;
  choice: RepriceChoice;
  onChange: (next: RepriceChoice) => void;
  openInApp?: OpenInApp;
}) {
  const { t } = useTranslation();
  const hub = getTradeHub(choice.hubId) ?? DEFAULT_TRADE_HUB;
  const percent = percentOf(choice);
  const loader = useCallback(
    async (): Promise<LiveResult> => ({
      outcome: await appraisePaste(text, hub, percent, null),
      hub,
      percent,
      at: Math.floor(Date.now() / 1000),
    }),
    [text, hub, percent]
  );
  const load = useKeptLoad(useKeyedLoad(`${hub.id}|${percent}|${text}`, loader));
  const controls = <RepriceControls choice={choice} onChange={onChange} />;
  const title = t('publicAppraisal.title');

  if (load.status === 'failed') {
    return (
      <ShareShell title={title} openInApp={openInApp}>
        {controls}
        <EmptyState
          title={t('publicAppraisal.failedTitle')}
          hint={t('publicAppraisal.failedHint')}
          className="py-10"
          action={
            <Button size="sm" onClick={load.retry}>
              {t('common.retry')}
            </Button>
          }
        />
      </ShareShell>
    );
  }
  if (load.status !== 'ready') {
    return (
      <ShareShell title={title} openInApp={openInApp}>
        {controls}
        <div className="flex justify-center py-10">
          <Spinner label={t('common.loading')} />
        </div>
      </ShareShell>
    );
  }
  const { outcome, at, hub: shownHub, percent: shownPercent } = load.data;
  return (
    <AppraisalShareScreen
      state={{
        status: 'ready',
        view: {
          hub: shownHub,
          pricePercent: shownPercent,
          generatedAt: at,
          appraisal: outcome.appraisal as Appraisal,
          refining: null,
          mineralNames: new Map(),
          mineralPrices: new Map(),
        },
      }}
      openInApp={openInApp}
      generatedLabel={t('publicAppraisal.livePrices')}
      controls={
        <>
          {controls}
          <Notices outcome={outcome} />
        </>
      }
    />
  );
}

function Notices({ outcome }: { outcome: AppraisalOutcome }) {
  const { t } = useTranslation();
  const lines: ReactNode[] = [];
  if (outcome.pricesUnreachable) lines.push(t('publicAppraisal.pricesUnreachable'));
  if (outcome.pricesStale) lines.push(t('publicAppraisal.pricesStale'));
  if (outcome.unmatched.length > 0) {
    lines.push(t('publicAppraisal.unmatched', { count: outcome.unmatched.length }));
  }
  if (lines.length === 0) return null;
  return (
    <ul className="space-y-1 px-1 py-2 text-xs text-text-dim">
      {lines.map((line, index) => (
        <li key={index}>{line}</li>
      ))}
    </ul>
  );
}
