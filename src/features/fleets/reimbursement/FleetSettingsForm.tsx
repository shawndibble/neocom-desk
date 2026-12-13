import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import {
  Button,
  Field,
  Fields,
  NativeSelect,
  SegmentedControl,
  Spinner,
  TextInput,
} from '@/components/ui';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { inlineLinkClassName } from '@/components/ui/controlStyles';
import { MAX_HOLD_BACK_PCT } from '@/engine/communities/fleetPayouts';
import {
  removeRuleSet,
  saveRuleSet,
  type PayoutDefaults,
  type ReimbursementRuleSet,
} from '@/engine/fleets/settings';
import { useCorpAccess } from '@/features/corp/useCorpAccess';
import { formatIsk } from '@/lib/isk';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { TRADE_HUBS } from '@/market/hubs';
import { usePayoutDefaults, useReimbursementSettings } from '../fleetSettings';
import { RuleSetDialog } from './RuleSetDialog';

function PayoutDefaultsFields() {
  const { t } = useTranslation();
  const defaults = usePayoutDefaults((state) => state.value);
  const setDefaults = usePayoutDefaults((state) => state.setValue);
  const [holdText, setHoldText] = useState<string | null>(null);
  const change = (next: Partial<PayoutDefaults>) => void setDefaults({ ...defaults, ...next });
  const commitHold = () => {
    const parsed = Number(holdText);
    if (holdText?.trim() && Number.isFinite(parsed)) {
      change({ holdBackPct: Math.min(MAX_HOLD_BACK_PCT, Math.max(0, Math.round(parsed))) });
    }
    setHoldText(null);
  };
  return (
    <Fields variant="stacked">
      <Field label={t('fleets.settings.rule')}>
        <SegmentedControl
          size="sm"
          label={t('fleets.settings.rule')}
          value={defaults.rule}
          onChange={(rule) => change({ rule })}
          options={[
            { value: 'weighted', label: t('fleets.payouts.split.byMinutes') },
            { value: 'equal', label: t('communities.payouts.compose.ruleEqual') },
          ]}
        />
      </Field>
      <Field label={t('communities.payouts.compose.holdBack')} htmlFor="fleet-hold-back">
        <TextInput
          id="fleet-hold-back"
          size="sm"
          inputMode="numeric"
          className="w-20 text-right"
          value={holdText ?? String(defaults.holdBackPct)}
          onChange={(event) => setHoldText(event.target.value)}
          onBlur={commitHold}
        />
      </Field>
      <Field label={t('fleets.settings.hub')} htmlFor="fleet-loot-hub">
        <NativeSelect
          id="fleet-loot-hub"
          size="sm"
          value={defaults.hubId ?? ''}
          onChange={(event) => change({ hubId: event.target.value || null })}
        >
          <option value="">{t('fleets.settings.marketHub')}</option>
          {TRADE_HUBS.map((hub) => (
            <option key={hub.id} value={hub.id}>
              {hub.systemName}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field label={t('communities.payouts.compose.basis')}>
        <SegmentedControl
          size="sm"
          label={t('communities.payouts.compose.basis')}
          value={defaults.basis}
          onChange={(basis) => change({ basis })}
          options={[
            { value: 'buy', label: t('communities.payouts.compose.basisBuy') },
            { value: 'sell', label: t('communities.payouts.compose.basisSell') },
          ]}
        />
      </Field>
    </Fields>
  );
}

export function CorpSrpNote() {
  const { t } = useTranslation();
  const officer = useCorpAccess().state === 'ready';
  return (
    <p className="text-xs text-text-dim">
      {t('fleets.reimbursement.corpNote')}
      {officer && (
        <>
          {' '}
          <Link to="/corp/srp" className={inlineLinkClassName}>
            {t('fleets.reimbursement.corpLink')}
          </Link>
        </>
      )}
    </p>
  );
}

function RuleSets() {
  const { t } = useTranslation();
  const held = useReimbursementSettings((state) => state.value);
  const setHeld = useReimbursementSettings((state) => state.setValue);
  const [editing, setEditing] = useState<ReimbursementRuleSet | 'new' | null>(null);
  const [removing, setRemoving] = useState<ReimbursementRuleSet | null>(null);
  return (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold">{t('fleets.reimbursement.sets')}</h3>
      {held.sets.length === 0 ? (
        <p className="text-sm text-text-dim">{t('fleets.reimbursement.noSets')}</p>
      ) : (
        <ul aria-label={t('fleets.reimbursement.sets')} className="divide-y divide-line text-sm">
          {held.sets.map((set) => (
            <li key={set.id} className="flex flex-wrap items-center gap-2 py-1.5">
              <span className="min-w-0 flex-1 basis-40">
                <span className="block break-words">{set.name}</span>
                <span className="block text-xs text-text-dim">
                  {[
                    t('fleets.reimbursement.terms.ofLoss', { pct: set.percentage }),
                    ...(set.maxIsk === null
                      ? []
                      : [t('fleets.reimbursement.upTo', { isk: formatIsk(set.maxIsk) })]),
                    t('fleets.reimbursement.terms.days', { count: set.windowDays }),
                  ].join(' · ')}
                </span>
              </span>
              <Button
                size="sm"
                aria-label={t('fleets.reimbursement.editNamed', { name: set.name })}
                onClick={() => setEditing(set)}
              >
                {t('fleets.reimbursement.editShort')}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                aria-label={t('fleets.reimbursement.deleteNamed', { name: set.name })}
                onClick={() => setRemoving(set)}
              >
                {t('fleets.reimbursement.delete')}
              </Button>
            </li>
          ))}
        </ul>
      )}
      <Button size="sm" onClick={() => setEditing('new')}>
        {t('fleets.reimbursement.set.new')}
      </Button>
      <CorpSrpNote />
      {editing !== null && (
        <RuleSetDialog
          set={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSave={(next) => void setHeld(saveRuleSet(held, next))}
        />
      )}
      <ConfirmDialog
        open={removing !== null}
        title={t('fleets.reimbursement.deleteTitle', { name: removing?.name ?? '' })}
        body={t('fleets.reimbursement.deleteBody')}
        actionLabel={t('fleets.reimbursement.delete')}
        onClose={() => setRemoving(null)}
        onConfirm={async () => {
          await setHeld(removeRuleSet(held, removing!.id));
        }}
      />
    </div>
  );
}

export function FleetSettingsForm() {
  const { t } = useTranslation();
  const hydrated = useHydratedStore(usePayoutDefaults, useReimbursementSettings);
  if (!hydrated) return <Spinner block="panel" label={t('common.loading')} />;
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <h3 className="text-sm font-semibold">{t('fleets.settings.payoutDefaults')}</h3>
        <PayoutDefaultsFields />
      </div>
      <RuleSets />
    </div>
  );
}
