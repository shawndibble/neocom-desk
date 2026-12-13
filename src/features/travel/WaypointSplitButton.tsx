import type { ComponentPropsWithoutRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  IconButton,
  SplitButtonChevron,
} from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { cx } from '@/lib/cx';

export function WaypointSplitButton({
  children,
  onEvery,
  everyReason = null,
  variant = 'ghost',
  className,
  optionsLabel,
  ...button
}: Omit<ComponentPropsWithoutRef<typeof Button>, 'size' | 'variant'> & {
  onEvery: () => void;
  everyReason?: string | null;
  variant?: 'ghost' | 'primary';
  optionsLabel?: string;
}) {
  const { t } = useTranslation();
  const label = optionsLabel ?? t('travel.waypoints.everyOptions');
  return (
    <span className={cx('inline-flex', className)}>
      <Button {...button} size="sm" variant={variant} className="grow rounded-r-none">
        {children}
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild disabled={button.loading}>
          {variant === 'primary' ? (
            <SplitButtonChevron label={label} size="sm" disabled={button.loading} />
          ) : (
            <IconButton
              size="sm"
              className="-ml-px rounded-l-none"
              icon={<Icon.Expanded size={Icon.ICON_SIZE.sm} />}
              label={label}
              disabled={button.loading}
            />
          )}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem
            aria-disabled={everyReason !== null || undefined}
            className={everyReason !== null ? 'flex-col items-start' : undefined}
            onSelect={(event) => {
              if (everyReason !== null) event.preventDefault();
              else onEvery();
            }}
          >
            <span>{t('travel.waypoints.everyAction')}</span>
            {everyReason !== null && (
              <span className="text-[0.6875rem] text-text-dim">{everyReason}</span>
            )}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </span>
  );
}
