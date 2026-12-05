import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Checkbox } from '@/components/ui';
import { tappableRowClassName } from '@/components/ui/controlStyles';
import { DividedList } from '@/components/ui/DividedList';
import { cx } from '@/lib/cx';

export interface IncludeItem {
  key: string;
  date: string;
  on: boolean;
  content: ReactNode;
}

export function IncludeList({
  items,
  onToggle,
  className,
}: {
  items: readonly IncludeItem[];
  onToggle: (key: string) => void;
  className?: string;
}) {
  const { t } = useTranslation();
  return (
    <DividedList as="ul" {...(className ? { className } : {})}>
      {items.map((item) => (
        <li key={item.key}>
          <label
            className={cx(
              'flex cursor-pointer items-center gap-2 px-2 py-1.5 text-xs',
              tappableRowClassName,
              !item.on && 'text-text-dim'
            )}
          >
            <Checkbox
              checked={item.on}
              onChange={() => onToggle(item.key)}
              aria-label={t('miningTax.bulkDismissIncludeLabel', { date: item.date })}
            />
            {item.content}
          </label>
        </li>
      ))}
    </DividedList>
  );
}
