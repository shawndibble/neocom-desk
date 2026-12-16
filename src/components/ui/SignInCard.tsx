import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { cx } from '@/lib/cx';
import { EveSsoButton } from './EveSsoButton';

interface SignInCardProps {
  /** @summary One line on what signing in adds in this spot. */
  children: ReactNode;
  pending?: boolean;
  onSignIn: () => void;
  className?: string;
}

/** @summary "Sign in to see yours" card a page puts where a Visitor would see pilot data: one line on what signing in adds, and the EVE SSO button. */
export function SignInCard({ children, pending = false, onSignIn, className }: SignInCardProps) {
  const { t } = useTranslation();
  return (
    <section
      className={cx(
        'flex flex-col items-start gap-3 rounded-xs border border-dashed border-line bg-panel/60 p-3 sm:flex-row sm:items-center sm:justify-between',
        className
      )}
    >
      <p className="min-w-0 text-sm text-text-dim">{children}</p>
      <EveSsoButton size="small" pending={pending} onClick={onSignIn} label={t('login.button')} />
    </section>
  );
}
