import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Checkbox,
  DataTable,
  FieldError,
  IskInput,
  NativeSelect,
  SearchInput,
  TextInput,
  type DataTableColumn,
} from '@/components/ui';
import { focusRingClassName, tappableRowClassName } from '@/components/ui/controlStyles';
import * as Icon from '@/components/ui/icons';
import { cx } from '@/lib/cx';
import { useIsPhone } from '@/lib/useIsPhone';
import { HULL_RULE_KINDS, type DoctrineFit } from '../srpTypes';
import { HullSearchResults } from './HullSearchResults';
import { searchClasses, searchHulls } from './hullCatalog';
import {
  buildHullRuleRows,
  isNotCovered,
  listedClassIds,
  listedHullIds,
  type HullRuleRow,
} from './hullRuleRows';
import {
  formProblems,
  ruleKey,
  ruleOf,
  setDoctrineIds,
  setRule,
  type RuleChoice,
  type SrpSettingsForm,
} from './srpSettingsForm';
import type { HullCatalogState } from './useHullCatalog';
import { TableScroll } from '@/components/ui/TableScroll';

const CHOICES: readonly RuleChoice[] = ['none', ...HULL_RULE_KINDS];

interface Props {
  form: SrpSettingsForm;
  onChange: (form: SrpSettingsForm) => void;
  hulls: HullCatalogState;
  added: readonly number[];
  onAdd: (hullId: number) => void;
  keptClasses: readonly number[];
  onKeepClass: (classId: number) => void;
  expanded: ReadonlySet<number>;
  onToggle: (classId: number) => void;
  doctrines: readonly DoctrineFit[];
  variant?: 'fleet';
}

export function HullRulesEditor({
  form,
  onChange,
  hulls,
  added,
  onAdd,
  keptClasses,
  onKeepClass,
  expanded,
  onToggle,
  doctrines,
  variant,
}: Props) {
  const { t } = useTranslation();
  const phone = useIsPhone();
  const { catalog, className } = hulls;
  const [query, setQuery] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);
  const focusKey = useRef<string | null>(null);
  const problems = useMemo(() => formProblems(form), [form]);
  const listed = useMemo(
    () => (catalog ? listedHullIds(form, catalog, added) : new Set<number>()),
    [form, catalog, added]
  );
  const shown = useMemo(() => {
    const open = new Set(expanded);
    if (catalog)
      for (const key of [...problems.fixedIsk, ...problems.ownPct]) {
        const hull = key.startsWith('hull:') ? catalog.hull(Number(key.slice(5))) : undefined;
        if (hull) open.add(hull.classId);
      }
    return open;
  }, [expanded, problems, catalog]);
  const listedClasses = useMemo(
    () => (catalog ? listedClassIds(form, catalog, keptClasses) : new Set<number>()),
    [form, catalog, keptClasses]
  );
  const rows = useMemo(
    () => (catalog ? buildHullRuleRows(catalog, className, listed, shown, listedClasses) : []),
    [catalog, className, listed, shown, listedClasses]
  );
  const results = useMemo(
    () =>
      catalog
        ? [
            ...searchClasses(catalog, className, query).map((c) => ({
              scope: 'class' as const,
              id: c.id,
              name: c.name,
              classLabel: '',
              listed: listedClasses.has(c.id),
            })),
            ...searchHulls(catalog, query).map((h) => ({
              scope: 'hull' as const,
              id: h.id,
              name: h.name,
              classLabel: className(h.classId),
              listed: listed.has(h.id),
            })),
          ]
        : [],
    [catalog, className, query, listed, listedClasses]
  );

  useEffect(() => {
    if (!focusKey.current) return;
    const select = rootRef.current?.querySelector<HTMLSelectElement>(
      `[data-rule-select="${focusKey.current}"]`
    );
    if (select) {
      select.focus();
      focusKey.current = null;
    }
  }, [rows]);

  const addResult = (scope: 'hull' | 'class', id: number) => {
    if (scope === 'hull') onAdd(id);
    else {
      onKeepClass(id);
      if (ruleOf(form, 'class', id).kind === 'none')
        onChange(setRule(form, 'class', id, { ...ruleOf(form, 'class', id), kind: 'pay-percent' }));
      focusKey.current = ruleKey('class', id);
    }
    setQuery('');
  };

  const percentNote = (): string | null =>
    form.killmailPct.trim() !== '' && !problems.killmailPct
      ? t('srp.settings.hullRules.percentKillmail', { pct: form.killmailPct })
      : form.appraisalPct.trim() !== '' && !problems.appraisalPct
        ? t('srp.settings.hullRules.percentAppraisal', { pct: form.appraisalPct })
        : null;

  const helper = (row: HullRuleRow): string => {
    const kind = ruleOf(form, row.scope, row.id).kind;
    if (kind === 'pay-percent')
      return percentNote() ?? t('srp.settings.hullRules.percentNeeded', { context: variant });
    if (kind === 'officer-decides')
      return t('srp.settings.hullRules.officerTypes', { context: variant });
    if (kind === 'not-covered')
      return t('srp.settings.hullRules.notCoveredNote', { context: variant });
    if (row.scope === 'hull')
      return t('srp.settings.hullRules.followsClass', { name: className(row.classId) });
    const note = percentNote();
    return note
      ? t('srp.settings.hullRules.followsPercent', { note })
      : t('srp.settings.hullRules.officerTypes', { context: variant });
  };

  const choose = (row: HullRuleRow, kind: RuleChoice) => {
    if (row.scope === 'class') onKeepClass(row.id);
    onChange(setRule(form, row.scope, row.id, { ...ruleOf(form, row.scope, row.id), kind }));
  };
  const setIsk = (row: HullRuleRow, isk: string) =>
    onChange(setRule(form, row.scope, row.id, { ...ruleOf(form, row.scope, row.id), isk }));

  const kindLabel = (row: HullRuleRow, kind: RuleChoice) =>
    kind === 'none' && row.scope === 'hull'
      ? t('srp.settings.hullRules.kinds.noneHull')
      : t(`srp.settings.hullRules.kinds.${kind}`, { context: variant });

  const select = (row: HullRuleRow, className_: string) => (
    <NativeSelect
      size="sm"
      className={className_}
      data-rule-select={ruleKey(row.scope, row.id)}
      aria-label={t('srp.settings.hullRules.ruleFor', { name: row.name })}
      value={ruleOf(form, row.scope, row.id).kind}
      onChange={(e) => choose(row, e.target.value as RuleChoice)}
    >
      {CHOICES.map((k) => (
        <option key={k} value={k}>
          {kindLabel(row, k)}
        </option>
      ))}
    </NativeSelect>
  );

  const iskInput = (row: HullRuleRow) => {
    const key = ruleKey(row.scope, row.id);
    const invalid = problems.fixedIsk.includes(key);
    const errId = `srp-fixed-err-${key.replace(':', '-')}`;
    return (
      <div className="grid gap-1">
        <IskInput
          size="sm"
          value={ruleOf(form, row.scope, row.id).isk}
          onChange={(isk) => setIsk(row, isk)}
          aria-label={t('srp.settings.hullRules.fixedFor', { name: row.name })}
          aria-invalid={invalid ? true : undefined}
          aria-describedby={invalid ? errId : undefined}
        />
        {invalid && <FieldError id={errId}>{t('srp.settings.hullRules.fixedRequired')}</FieldError>}
      </div>
    );
  };

  const percentInput = (row: HullRuleRow) => {
    const key = ruleKey(row.scope, row.id);
    const invalid = problems.ownPct.includes(key);
    const errId = `srp-pct-err-${key.replace(':', '-')}`;
    const rule = ruleOf(form, row.scope, row.id);
    return (
      <div className="grid gap-1">
        <div className="flex items-center gap-2">
          <TextInput
            size="sm"
            className="w-24"
            inputMode="decimal"
            value={rule.pct ?? ''}
            placeholder={form.killmailPct || form.appraisalPct}
            aria-label={t('srp.settings.hullRules.percentFor', { name: row.name })}
            aria-invalid={invalid ? true : undefined}
            aria-describedby={invalid ? errId : undefined}
            onChange={(e) =>
              onChange(setRule(form, row.scope, row.id, { ...rule, pct: e.target.value }))
            }
          />
          <span className="text-text-dim">%</span>
        </div>
        {invalid && <FieldError id={errId}>{t('srp.settings.percentInvalid')}</FieldError>}
      </div>
    );
  };

  const editor = (row: HullRuleRow) => {
    const { kind } = ruleOf(form, row.scope, row.id);
    if (kind === 'pay-fixed') return iskInput(row);
    return variant === 'fleet' && kind === 'pay-percent' ? percentInput(row) : null;
  };

  const attach = (row: HullRuleRow) => {
    if (row.scope !== 'hull') return null;
    const fits = doctrines.filter((d) => d.snapshot.hullTypeId === row.id);
    if (fits.length === 0) return null;
    const { kind, doctrineIds: ticked } = ruleOf(form, 'hull', row.id);
    const needsRule = kind === 'none';
    const toggle = (id: string, on: boolean) =>
      onChange(setDoctrineIds(form, row.id, on ? [...ticked, id] : ticked.filter((x) => x !== id)));
    return (
      <div
        role="group"
        aria-label={t('srp.settings.doctrines.attach.legend', { name: row.name })}
        className="grid gap-0.5"
      >
        {fits.map((d) => (
          <label key={d.id} className={cx(tappableRowClassName, 'flex items-center gap-2 text-sm')}>
            <Checkbox
              checked={ticked.includes(d.id)}
              disabled={needsRule}
              onChange={(e) => toggle(d.id, e.target.checked)}
            />
            <span className="min-w-0 break-words">{d.name}</span>
          </label>
        ))}
        <p className="text-xs text-text-dim">
          {t(
            needsRule
              ? 'srp.settings.doctrines.attach.needsRule'
              : 'srp.settings.doctrines.attach.hint'
          )}
        </p>
      </div>
    );
  };

  const toggleButton = (row: HullRuleRow, tall: boolean) => {
    const open = shown.has(row.id);
    const Caret = open ? Icon.Expanded : Icon.Descend;
    return (
      <button
        type="button"
        aria-expanded={open}
        onClick={() => onToggle(row.id)}
        className={cx(
          'flex min-w-0 items-center gap-1.5 rounded-xs text-left font-semibold',
          focusRingClassName,
          tall ? 'min-h-9 flex-1' : 'min-h-9 flex-wrap'
        )}
      >
        <Caret size={Icon.ICON_SIZE.sm} aria-hidden="true" className="shrink-0" />
        <span className={cx('min-w-0', tall ? 'break-words' : 'whitespace-nowrap')}>
          {row.name}
        </span>
        {!tall && (
          <span className="whitespace-nowrap text-xs font-normal text-text-dim">
            {t('srp.settings.hullRules.hullCount', { count: row.count })}
          </span>
        )}
      </button>
    );
  };

  const columns: DataTableColumn<HullRuleRow>[] = [
    {
      id: 'name',
      header: t('srp.settings.hullRules.hullOrClass'),
      render: (row) =>
        row.scope === 'hull' ? (
          <span className="pl-6">{row.name}</span>
        ) : row.count > 0 ? (
          toggleButton(row, false)
        ) : (
          <span className="flex min-h-9 items-center pl-5 font-semibold">{row.name}</span>
        ),
    },
    {
      id: 'rule',
      header: t('srp.settings.hullRules.rule'),
      render: (row) => select(row, 'w-48'),
    },
    {
      id: 'amount',
      header: t('srp.settings.hullRules.amount'),
      render: (row) => {
        const input = editor(row);
        return input ? (
          <div className="w-full min-w-36 max-w-56">{input}</div>
        ) : (
          <span className="text-text-dim">{helper(row)}</span>
        );
      },
    },
    ...(variant === 'fleet'
      ? []
      : [
          {
            id: 'doctrine',
            header: t('srp.settings.doctrines.title'),
            render: (row: HullRuleRow) => attach(row) ?? <span className="text-text-faint">-</span>,
          },
        ]),
  ];

  const phoneLine = (row: HullRuleRow) => {
    const kind = ruleOf(form, row.scope, row.id).kind;
    const isClass = row.scope === 'class';
    const countText =
      isClass && row.count > 0 ? t('srp.settings.hullRules.ruleCount', { count: row.count }) : null;
    return (
      <li
        key={ruleKey(row.scope, row.id)}
        className={cx(
          'border-b border-line py-1 last:border-b-0',
          !isClass && 'ml-4 border-l pl-3',
          kind === 'not-covered' && 'bg-panel-2'
        )}
      >
        <div className="flex min-h-9 items-center gap-2">
          {isClass && row.count > 0 ? (
            toggleButton(row, true)
          ) : (
            <span className={cx('min-w-0 flex-1 break-words', isClass && 'pl-5 font-semibold')}>
              {row.name}
            </span>
          )}
          {select(row, 'w-40 shrink-0')}
        </div>
        {editor(row) ? (
          <div className="grid gap-1 pb-2">
            {countText && <p className="text-xs text-text-dim">{countText}</p>}
            {editor(row)}
          </div>
        ) : (
          <p className="pb-1 text-xs text-text-dim">
            {countText ? `${countText} · ${helper(row)}` : helper(row)}
          </p>
        )}
        {attach(row)}
      </li>
    );
  };

  return (
    <div ref={rootRef} className="grid gap-3">
      <div className="grid gap-2">
        <SearchInput
          className="w-full sm:max-w-sm"
          aria-label={t('srp.settings.hullRules.searchLabel')}
          placeholder={t('srp.settings.hullRules.searchPlaceholder')}
          value={query}
          disabled={!catalog}
          onChange={(e) => setQuery(e.target.value)}
        />
        {query.trim() !== '' && <HullSearchResults results={results} onAdd={addResult} />}
      </div>
      {rows.length === 0 ? (
        catalog && <p className="text-sm text-text-dim">{t('srp.settings.hullRules.empty')}</p>
      ) : phone ? (
        <ul aria-label={t('srp.settings.hullRules.tableLabel')} className="min-w-0">
          {rows.map(phoneLine)}
        </ul>
      ) : (
        <TableScroll>
          <DataTable
            label={t('srp.settings.hullRules.tableLabel')}
            columns={columns}
            rows={rows}
            rowKey={(r) => ruleKey(r.scope, r.id)}
            rowClassName={(r) => (isNotCovered(form, r) ? 'bg-panel-2' : undefined)}
            stackColumns={1}
          />
        </TableScroll>
      )}
    </div>
  );
}
