import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  Field,
  Fields,
  IconButton,
  IskInput,
  Modal,
  NativeSelect,
  SearchInput,
  TextInput,
} from '@/components/ui';
import { DialogFooter } from '@/components/ui/DialogFooter';
import * as Icon from '@/components/ui/icons';
import {
  REIMBURSEMENT_LIMITS,
  type ReimbursementOverride,
  type ReimbursementOverrideKind,
} from '@/engine/fleets/reimbursement';
import type { ReimbursementRuleSet } from '@/engine/fleets/settings';
import { HullSearchResults } from '@/features/corp/srp/HullSearchResults';
import { searchClasses, searchHulls } from '@/features/corp/srp/hullCatalog';
import { useHullCatalog } from '@/features/corp/srp/useHullCatalog';
import { maskIsk, parseIskAmount } from '@/lib/isk';

const KINDS: readonly ReimbursementOverrideKind[] = ['percent', 'fixed', 'not-covered'];
const DEFAULT_PERCENT = '100';
const DEFAULT_WINDOW = '7';

interface OverrideDraft {
  scope: ReimbursementOverride['scope'];
  id: number;
  name: string;
  kind: ReimbursementOverrideKind;
  text: string;
}

const whole = (text: string, min: number, max: number): number | null => {
  const value = text.trim() === '' ? NaN : Number(text);
  return Number.isInteger(value) && value >= min && value <= max ? value : null;
};

const isk = (text: string): number | null => {
  const value = Math.floor(parseIskAmount(text) ?? 0);
  return value >= 1 && value <= REIMBURSEMENT_LIMITS.isk ? value : null;
};

function valueOf(row: OverrideDraft): number | null {
  if (row.kind === 'not-covered') return 0;
  return row.kind === 'percent' ? whole(row.text, 1, 100) : isk(row.text);
}

const draftOf = (override: ReimbursementOverride): OverrideDraft => ({
  scope: override.scope,
  id: override.id,
  name: override.name,
  kind: override.kind,
  text: override.kind === 'fixed' ? maskIsk(override.value) : String(override.value || ''),
});

export function RuleSetDialog({
  set,
  onClose,
  onSave,
}: {
  set: ReimbursementRuleSet | null;
  onClose: () => void;
  onSave: (set: ReimbursementRuleSet) => void;
}) {
  const { t } = useTranslation();
  const { catalog, className } = useHullCatalog();
  const [name, setName] = useState(set?.name ?? '');
  const [percentage, setPercentage] = useState(set ? String(set.percentage) : '50');
  const [max, setMax] = useState(set?.maxIsk ? maskIsk(set.maxIsk) : '');
  const [days, setDays] = useState(set ? String(set.windowDays) : DEFAULT_WINDOW);
  const [overrides, setOverrides] = useState<OverrideDraft[]>(
    () => set?.overrides.map(draftOf) ?? []
  );
  const [query, setQuery] = useState('');
  const [dirty, setDirty] = useState(false);

  const percentValue = whole(percentage, 1, 100);
  const daysValue = whole(days, 1, REIMBURSEMENT_LIMITS.windowDays);
  const maxValue = max.trim() === '' ? null : isk(max);
  const values = overrides.map(valueOf);
  const blocker = [
    name.trim() === '' && 'name',
    percentValue === null && 'percent',
    max.trim() !== '' && maxValue === null && 'max',
    daysValue === null && 'window',
    values.includes(null) && 'override',
  ].find((reason) => reason !== false);

  const change = <T,>(setter: (next: T) => void) => {
    return (next: T) => {
      setter(next);
      setDirty(true);
    };
  };
  const patch = (index: number, next: Partial<OverrideDraft>) =>
    change(setOverrides)(overrides.map((row, i) => (i === index ? { ...row, ...next } : row)));

  const listed = (scope: string, id: number) =>
    overrides.some((row) => row.scope === scope && row.id === id);
  const results = catalog
    ? [
        ...searchClasses(catalog, className, query).map((c) => ({
          scope: 'class' as const,
          id: c.id,
          name: c.name,
          classLabel: '',
          listed: listed('class', c.id),
        })),
        ...searchHulls(catalog, query).map((h) => ({
          scope: 'hull' as const,
          id: h.id,
          name: h.name,
          classLabel: className(h.classId),
          listed: listed('hull', h.id),
        })),
      ]
    : [];
  const add = (scope: ReimbursementOverride['scope'], id: number) => {
    const found = results.find((row) => row.scope === scope && row.id === id);
    if (!found || overrides.length >= REIMBURSEMENT_LIMITS.overrides) return;
    change(setOverrides)([
      ...overrides,
      { scope, id, name: found.name, kind: 'percent', text: DEFAULT_PERCENT },
    ]);
    setQuery('');
  };

  const save = () => {
    onSave({
      id: set?.id ?? crypto.randomUUID(),
      name: name.trim(),
      percentage: percentValue!,
      maxIsk: maxValue,
      windowDays: daysValue!,
      overrides: overrides.map(({ scope, id, name: hull, kind }, i) => ({
        scope,
        id,
        name: hull,
        kind,
        value: values[i]!,
      })),
    });
    onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={t(set ? 'fleets.reimbursement.set.edit' : 'fleets.reimbursement.set.new')}
      dirty={dirty}
      footer={
        <DialogFooter className="flex-wrap items-center">
          {blocker && (
            <p id="rule-set-blocked" className="mr-auto text-xs text-warning">
              {t(`fleets.reimbursement.set.blocked.${blocker}`)}
            </p>
          )}
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button
            variant="primary"
            aria-disabled={blocker !== undefined || undefined}
            aria-describedby={blocker ? 'rule-set-blocked' : undefined}
            onClick={() => {
              if (!blocker) save();
            }}
          >
            {t('fleets.reimbursement.set.save')}
          </Button>
        </DialogFooter>
      }
    >
      <div className="space-y-4 p-4 text-sm">
        <Fields variant="stacked">
          <Field label={t('fleets.reimbursement.set.name')} htmlFor="rule-name">
            <TextInput
              id="rule-name"
              value={name}
              maxLength={REIMBURSEMENT_LIMITS.name}
              onChange={(event) => change(setName)(event.target.value)}
            />
          </Field>
          <Field label={t('fleets.reimbursement.set.percentage')} htmlFor="rule-percent">
            <TextInput
              id="rule-percent"
              inputMode="numeric"
              className="w-24"
              value={percentage}
              aria-invalid={percentValue === null || undefined}
              onChange={(event) => change(setPercentage)(event.target.value)}
            />
          </Field>
          <Field label={t('fleets.reimbursement.set.max')} htmlFor="rule-max">
            <IskInput id="rule-max" value={max} onChange={change(setMax)} />
          </Field>
          <Field
            label={t('fleets.reimbursement.set.window')}
            htmlFor="rule-window"
            note={t('fleets.reimbursement.set.windowNote', {
              max: REIMBURSEMENT_LIMITS.windowDays,
            })}
          >
            <TextInput
              id="rule-window"
              inputMode="numeric"
              className="w-24"
              value={days}
              aria-invalid={daysValue === null || undefined}
              onChange={(event) => change(setDays)(event.target.value)}
            />
          </Field>
        </Fields>
        <div className="space-y-2">
          <p className="text-xs text-text-dim">{t('fleets.reimbursement.set.overrides')}</p>
          <SearchInput
            className="w-full sm:max-w-sm"
            aria-label={t('fleets.reimbursement.set.search')}
            placeholder={t('fleets.reimbursement.set.search')}
            value={query}
            disabled={!catalog}
            onChange={(event) => setQuery(event.target.value)}
          />
          {query.trim() !== '' && <HullSearchResults results={results} onAdd={add} />}
          {overrides.length > 0 && (
            <ul className="divide-y divide-line">
              {overrides.map((row, index) => (
                <li
                  key={`${row.scope}:${row.id}`}
                  className="flex flex-wrap items-center gap-2 py-1.5"
                >
                  <span className="min-w-0 flex-1 basis-32 break-words">{row.name}</span>
                  <NativeSelect
                    size="sm"
                    aria-label={t('fleets.reimbursement.set.ruleFor', { name: row.name })}
                    value={row.kind}
                    onChange={(event) =>
                      patch(index, {
                        kind: event.target.value as ReimbursementOverrideKind,
                        text: event.target.value === 'percent' ? DEFAULT_PERCENT : '',
                      })
                    }
                  >
                    {KINDS.map((kind) => (
                      <option key={kind} value={kind}>
                        {t(`fleets.reimbursement.set.kind.${kind}`)}
                      </option>
                    ))}
                  </NativeSelect>
                  {row.kind !== 'not-covered' && (
                    <TextInput
                      size="sm"
                      className="w-32 text-right"
                      inputMode="decimal"
                      aria-label={t('fleets.reimbursement.set.valueFor', { name: row.name })}
                      aria-invalid={values[index] === null || undefined}
                      value={row.text}
                      onChange={(event) => patch(index, { text: event.target.value })}
                    />
                  )}
                  <IconButton
                    icon={<Icon.Close />}
                    label={t('fleets.reimbursement.set.remove', { name: row.name })}
                    onClick={() => change(setOverrides)(overrides.filter((_, i) => i !== index))}
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Modal>
  );
}
