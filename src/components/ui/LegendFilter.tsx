import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { textActionClassName } from './textActionClassName';
import { focusRingClassName, interactiveClassName, tappableRowClassName } from './controlStyles';
import { cx } from '@/lib/cx';
import { toggleInSet } from '@/lib/sets';

/** @summary Which legend entries are hidden, and how to change that; session state, never stored. */
export interface LegendFilter {
  /** @summary Keys of the hidden entries. */
  hidden: ReadonlySet<string>;
  /** @summary Called with the next hidden set. */
  onHiddenChange: (next: ReadonlySet<string>) => void;
}

interface LegendToggleProps {
  /** @summary The entry's key in the filter's hidden set. */
  filterKey: string;
  /** @summary The legend's filter state. */
  filter: LegendFilter;
  /** @summary The entry's glyph and label; the caller hollows its own glyph when hidden. */
  children: ReactNode;
}

interface LegendFilterActionsProps {
  /** @summary Every entry key the legend can hide. */
  keys: readonly string[];
  /** @summary The legend's filter state. */
  filter: LegendFilter;
  /** @summary Placement classes, such as `ml-auto`. */
  className?: string;
}

/** @summary A legend entry that shows or hides its series (`aria-pressed`); half opacity when hidden. */
export function LegendToggle({ filterKey, filter, children }: LegendToggleProps) {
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

/** @summary "Show all · Hide all" text actions for a filtering legend; each disables when it would do nothing. */
export function LegendFilterActions({ keys, filter, className }: LegendFilterActionsProps) {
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
