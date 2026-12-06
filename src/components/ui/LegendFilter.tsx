import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { textActionClassName } from './textActionClassName';
import { focusRingClassName, interactiveClassName, tappableRowClassName } from './controlStyles';
import { cx } from '@/lib/cx';
import { toggleInSet } from '@/lib/sets';

export interface LegendFilter {
  hidden: ReadonlySet<string>;
  onHiddenChange: (next: ReadonlySet<string>) => void;
}

export function LegendToggle({
  filterKey,
  filter,
  children,
}: {
  filterKey: string;
  filter: LegendFilter;
  children: ReactNode;
}) {
  const shown = !filter.hidden.has(filterKey);
  return (
    <button
      type="button"
      aria-pressed={shown}
      onClick={() => filter.onHiddenChange(toggleInSet(filter.hidden, filterKey))}
      className={cx(
        'inline-flex items-center gap-1.5 rounded-xs hover:text-text',
        tappableRowClassName,
        interactiveClassName,
        focusRingClassName,
        !shown && 'opacity-50'
      )}
    >
      {children}
    </button>
  );
}

export function LegendFilterActions({
  keys,
  filter,
  className,
}: {
  keys: readonly string[];
  filter: LegendFilter;
  className?: string;
}) {
  const { t } = useTranslation();
  return (
    <span className={cx('inline-flex items-center gap-2 whitespace-nowrap', className)}>
      <button
        type="button"
        className={textActionClassName()}
        disabled={!keys.some((key) => filter.hidden.has(key))}
        onClick={() => filter.onHiddenChange(new Set())}
      >
        {t('common.showAll')}
      </button>
      <span aria-hidden className="text-text-dim">
        ·
      </span>
      <button
        type="button"
        className={textActionClassName()}
        disabled={keys.every((key) => filter.hidden.has(key))}
        onClick={() => filter.onHiddenChange(new Set(keys))}
      >
        {t('common.hideAll')}
      </button>
    </span>
  );
}
