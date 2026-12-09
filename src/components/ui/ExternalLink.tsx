import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { cx } from '@/lib/cx';
import { reportUsage } from '@/lib/reportUsage';
import { focusRingClassName, inlineLinkClassName, interactiveClassName } from './controlStyles';
import { External } from './icons';

function hostOf(href: string): string {
  try {
    return new URL(href, 'https://neocomdesk.com').hostname;
  } catch {
    return 'unknown';
  }
}

export function ExternalMark({ className }: { className?: string }) {
  const { t } = useTranslation();
  return (
    <>
      <External
        size="0.85em"
        aria-hidden="true"
        className={cx('ml-[0.25em] inline-block shrink-0 align-[-0.1em]', className)}
      />
      <span className="sr-only">{t('common.opensInNewTab')}</span>
    </>
  );
}

export type ExternalLinkVariant = 'inline' | 'quiet' | 'bare';

const VARIANT_CLASS: Record<ExternalLinkVariant, string> = {
  bare: '',
  inline: inlineLinkClassName,
  quiet: cx(
    'rounded-xs hover:text-text hover:underline underline-offset-2',
    interactiveClassName,
    focusRingClassName
  ),
};

interface ExternalLinkProps extends Omit<
  AnchorHTMLAttributes<HTMLAnchorElement>,
  'target' | 'rel'
> {
  href: string;
  variant?: ExternalLinkVariant;
  mark?: 'glyph' | 'text' | 'none';
  children?: ReactNode;
}

export function ExternalLink({
  href,
  variant = 'inline',
  mark = 'glyph',
  className,
  children,
  onClick,
  ...anchorProps
}: ExternalLinkProps) {
  const { t } = useTranslation();
  return (
    <a
      {...anchorProps}
      href={href}
      onClick={(event) => {
        reportUsage('external_link_clicked', { host: hostOf(href) });
        onClick?.(event);
      }}
      target="_blank"
      rel="noopener noreferrer"
      className={cx(VARIANT_CLASS[variant], className)}
    >
      {children}
      {mark === 'glyph' && <ExternalMark />}
      {mark === 'text' && <span className="sr-only">{t('common.opensInNewTab')}</span>}
    </a>
  );
}
