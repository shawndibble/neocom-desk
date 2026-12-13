import type { ComponentPropsWithoutRef, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { GrantMissingMenuItem } from '@/app/GrantMissingLink';
import {
  Button,
  DisabledMenuItem,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  IconButton,
  SplitButtonChevron,
  Tooltip,
} from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { MenuKindContext } from '@/components/ui/rowActionsContext';
import type { ScopeGroup } from '@/esi/registry';
import { cx } from '@/lib/cx';

export function WaypointSplitButton({
  children,
  onEvery,
  everyReason = null,
  grantGroups = [],
  tooltip = null,
  variant = 'ghost',
  className,
  optionsLabel,
  ...button
}: Omit<ComponentPropsWithoutRef<typeof Button>, 'size' | 'variant'> & {
  onEvery: () => void;
  everyReason?: string | null;
  grantGroups?: readonly ScopeGroup[];
  tooltip?: ReactNode;
  variant?: 'ghost' | 'primary';
  optionsLabel?: string;
}) {
  const { t } = useTranslation();
  const label = optionsLabel ?? t('travel.waypoints.everyOptions');
  const blocked = button.loading ? t('travel.waypoints.sending') : everyReason;
  return (
    <span className={cx('inline-flex', className)}>
      <Tooltip content={tooltip}>
        <Button {...button} size="sm" variant={variant} className="grow rounded-r-none">
          {children}
        </Button>
      </Tooltip>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          {variant === 'primary' ? (
            <SplitButtonChevron label={label} size="sm" />
          ) : (
            <IconButton
              size="sm"
              className="-ml-px rounded-l-none"
              icon={<Icon.Expanded size={Icon.ICON_SIZE.sm} />}
              label={label}
            />
          )}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <MenuKindContext.Provider value="dropdown">
            {blocked === null ? (
              <DropdownMenuItem onSelect={onEvery}>
                {t('travel.waypoints.everyAction')}
              </DropdownMenuItem>
            ) : (
              <DisabledMenuItem reason={blocked}>
                {t('travel.waypoints.everyAction')}
              </DisabledMenuItem>
            )}
            {grantGroups.length > 0 && <GrantMissingMenuItem groups={grantGroups} />}
          </MenuKindContext.Provider>
        </DropdownMenuContent>
      </DropdownMenu>
    </span>
  );
}
