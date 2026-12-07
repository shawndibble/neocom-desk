import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Button,
  DropdownMenuItem,
  HeaderMoreMenu,
  SEVERITY_TEXT,
  SeverityIcon,
  Tooltip,
  CachedNotice,
} from '@/components/ui';
import {
  focusRingClassName,
  interactiveClassName,
  tappableRowClassName,
} from '@/components/ui/controlStyles';
import * as Icon from '@/components/ui/icons';
import { formatAge } from '@/lib/age';
import { cx } from '@/lib/cx';
import { formatCountdown } from '@/lib/duration';
import { DataAgePopover } from './DataAgePopover';
import { useOverviewRefresh } from './widgets/data/refreshContext';
import { useOverviewEdit } from './widgets/editContext';
import type { ChipTone } from './widgets/nextDeadline';
import type { OverviewSummary } from './useOverviewSummary';

const CHIP_TEXT: Record<ChipTone, string> = {
  neutral: 'text-text',
  warning: SEVERITY_TEXT.warning,
  danger: SEVERITY_TEXT.critical,
};

export function OverviewDataAge({ summary, note }: { summary: OverviewSummary; note?: string }) {
  const { fetchedAt, breakdown, now } = summary;
  const { refresh } = useOverviewRefresh();
  if (!fetchedAt) return null;
  return (
    <DataAgePopover
      fetchedAt={fetchedAt}
      breakdown={breakdown}
      now={now}
      onRefresh={refresh}
      note={note}
    />
  );
}

export function OverviewCachedNotice({ summary }: { summary: OverviewSummary }) {
  const { fetchedAt, fromCache } = summary;
  if (!fromCache) return null;
  return <CachedNotice fetchedAt={fetchedAt} />;
}

export function OverviewNext({ summary }: { summary: OverviewSummary }) {
  const { t } = useTranslation();
  const { next, remaining, tone } = summary;
  if (!next) return null;
  const row = (
    <>
      <span className="text-text-dim max-md:hidden">{t('overview.header.next')}</span>
      {tone !== 'neutral' && <SeverityIcon severity={tone === 'danger' ? 'critical' : 'warning'} />}
      <b className={cx('font-semibold tabular-nums', CHIP_TEXT[tone])}>
        {formatCountdown(remaining / 1000)}
      </b>
      <span className="min-w-0 truncate text-text-dim">{next.note}</span>
    </>
  );
  const rowClassName = 'flex min-w-0 items-center gap-2 text-sm whitespace-nowrap';
  if (next.to === undefined) return <span className={rowClassName}>{row}</span>;
  return (
    <Tooltip content={t('overview.header.nextGoTo', { note: next.note })}>
      <Link
        to={next.to}
        className={cx(rowClassName, tappableRowClassName, interactiveClassName, focusRingClassName)}
      >
        {row}
        <Icon.GoTo aria-hidden="true" className="ml-auto shrink-0 text-text-dim md:hidden" />
      </Link>
    </Tooltip>
  );
}

export function OverviewCustomize() {
  const { t } = useTranslation();
  const { editing, startEditing } = useOverviewEdit();
  if (editing) return null;
  return (
    <Button className="w-9 shrink-0 max-md:px-0 md:w-auto" onClick={startEditing}>
      <Icon.EditBoard size={Icon.ICON_SIZE.md} aria-hidden="true" />
      <span className="sr-only md:not-sr-only">{t('overview.header.customize')}</span>
    </Button>
  );
}

export function OverviewMoreMenu({ summary }: { summary: OverviewSummary }) {
  const { t } = useTranslation();
  const { editing, startEditing } = useOverviewEdit();
  const { refresh } = useOverviewRefresh();
  const { fetchedAt, now } = summary;
  if (editing || !fetchedAt) return <OverviewCustomize />;
  return (
    <HeaderMoreMenu>
      <DropdownMenuItem onSelect={startEditing}>
        <Icon.EditBoard aria-hidden="true" />
        {t('overview.header.customize')}
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={refresh}>
        <Icon.Refresh aria-hidden="true" />
        {t('overview.header.refreshAll')}
        <span className="ml-auto pl-3 text-xs text-text-dim">
          {formatAge(Math.max(0, now - fetchedAt.getTime()), t)}
        </span>
      </DropdownMenuItem>
    </HeaderMoreMenu>
  );
}
