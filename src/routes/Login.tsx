import { ExternalLink } from '@/components/ui/ExternalLink';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { BootScreen } from '@/app/BootScreen';
import { releaseLandingShell } from '@/app/landingShell';
import { beginAddCharacterLogin } from '@/app/loginFlow';
import { EveSsoButton, LogoMark, plainTextActionClassName } from '@/components/ui';
import { InlineError } from '@/components/ui/InlineError';
import { LandingBackdrop } from '@/features/landing/LandingBackdrop';
import { LandingHeader } from '@/features/landing/LandingHeader';
import { HeroCommandBar } from '@/features/landing/HeroCommandBar';
import { hudLabelClassName } from '@/features/landing/hudLabel';
import { PublicPasteListener } from '@/features/publicPaste/PublicPasteListener';
import { CustomizePermissionsDialog } from '@/features/permissions/CustomizePermissionsDialog';
import { focusRingClassName, interactiveClassName } from '@/components/ui/controlStyles';
import { cx } from '@/lib/cx';
import { DISCORD_URL, REPO_URL, YOUTUBE_CHANNEL_URL } from '@/lib/links';
import { isPlayStoreApp } from '@/lib/playStoreApp';
import { useCharacterCountOrLoading } from '@/features/character/useCharacters';
import { setLoginReturnTo, usableLoginReturnTo } from '@/auth/loginReturnTo';

export function Login() {
  const { t } = useTranslation();
  const [pending, setPending] = useState(false);
  const [loginFailed, setLoginFailed] = useState(false);
  const [inApp] = useState(isPlayStoreApp);

  const [customizing, setCustomizing] = useState(false);

  const heroCtaRef = useRef<HTMLDivElement>(null);
  const ctaRefs = useMemo(() => [heroCtaRef], []);

  const characterCount = useCharacterCountOrLoading();

  const from = usableLoginReturnTo((useLocation().state as { from?: unknown } | null)?.from);
  useEffect(() => {
    if (characterCount === 0 && from !== null) setLoginReturnTo(from);
  }, [characterCount, from]);

  useLayoutEffect(() => {
    if (characterCount !== undefined) releaseLandingShell();
  }, [characterCount]);

  function onLogin() {
    setPending(true);
    setLoginFailed(false);
    void beginAddCharacterLogin().catch(() => {
      setPending(false);
      setLoginFailed(true);
    });
  }

  if (characterCount === undefined) return <BootScreen gate="login" />;
  if (characterCount > 0) return <Navigate to="/characters" replace />;

  if (inApp) {
    return (
      <main className="safe-inset flex min-h-dvh [--safe-x:1.5rem] [--safe-y:2.5rem] flex-col items-center justify-center gap-6 bg-bg text-center text-text">
        <LogoMark className="size-20" />
        <h1 className="text-2xl font-bold tracking-wide">{t('app.name')}</h1>
        <EveSsoButton size="large" pending={pending} onClick={onLogin} label={t('login.button')} />
        {loginFailed && <InlineError>{t('login.failed')}</InlineError>}
        <CustomizeLink onClick={() => setCustomizing(true)} />
        <CustomizePermissionsDialog open={customizing} onClose={() => setCustomizing(false)} />
      </main>
    );
  }

  return (
    <div className="landing-root bg-bg text-text">
      <LandingHeader ctaRefs={ctaRefs} pending={pending} onLogin={onLogin} />

      <main>
        <section className="relative isolate overflow-hidden">
          <LandingBackdrop tone="space" ship={{ ship: 'megathron', side: 'right' }} eager />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -z-10 opacity-[0.12] [background-image:linear-gradient(var(--color-line)_1px,transparent_1px),linear-gradient(90deg,var(--color-line)_1px,transparent_1px)] [background-size:56px_56px] [mask-image:radial-gradient(ellipse_70%_60%_at_50%_35%,#000,transparent)]"
          />
          <div className="relative mx-auto flex max-w-5xl flex-col items-center px-4 pt-8 pb-12 text-center sm:px-6 lg:pt-14 lg:pb-20">
            <p
              className={cx(
                hudLabelClassName,
                'lp-hero-in lp-hero-in-0 text-xs text-balance text-accent'
              )}
            >
              {t('login.hero.eyebrow')}
            </p>
            <h1 className="lp-hero-in lp-hero-in-1 mt-4 font-hud text-4xl leading-[0.98] font-bold text-balance uppercase sm:text-5xl lg:text-6xl lg:whitespace-nowrap">
              {t('login.hero.heading')}{' '}
              <span className="text-accent">{t('login.hero.headingAccent')}</span>
            </h1>
            <p className="lp-hero-in lp-hero-in-2 mt-4 max-w-lg text-text-dim sm:text-lg lg:max-w-none lg:whitespace-nowrap">
              {t('login.hero.tagline')}
            </p>
            <HeroCommandBar className="lp-hero-in lp-hero-in-3 mt-8 w-full max-w-2xl" />
            <div className="lp-hero-in lp-hero-in-3 mt-8 flex flex-col items-center gap-4">
              <div ref={heroCtaRef} className="lp-cta-glow">
                <EveSsoButton
                  size="large"
                  pending={pending}
                  onClick={onLogin}
                  label={t('login.button')}
                />
              </div>
              {loginFailed && <InlineError>{t('login.failed')}</InlineError>}
              <TrustLine />
              <CustomizeLink onClick={() => setCustomizing(true)} />
            </div>
          </div>
        </section>

        <PublicPasteListener />

        <CustomizePermissionsDialog open={customizing} onClose={() => setCustomizing(false)} />
      </main>

      <footer className="flex flex-wrap justify-center gap-6 border-t border-line px-6 py-6 text-xs text-text-dim max-md:pb-24">
        <ExternalLink href={REPO_URL} variant="quiet">
          {t('login.footerOpenSource')}
        </ExternalLink>
        <Link to="/help/faq" className={FOOTER_LINK}>
          {t('login.footerFaq')}
        </Link>
        <a href="/privacy.html" className={FOOTER_LINK}>
          {t('login.footerPrivacy')}
        </a>
        <a href="/data-credit.html" className={FOOTER_LINK}>
          {t('login.footerDataCredit')}
        </a>
        <ExternalLink href={DISCORD_URL} variant="quiet">
          {t('login.footerDiscord')}
        </ExternalLink>
        <ExternalLink href={YOUTUBE_CHANNEL_URL} variant="quiet">
          {t('login.footerYoutube')}
        </ExternalLink>
      </footer>
    </div>
  );
}

const FOOTER_LINK = cx(
  'rounded-xs underline-offset-2 hover:text-text hover:underline',
  interactiveClassName,
  focusRingClassName
);

function TrustLine({ className }: { className?: string }) {
  const { t } = useTranslation();
  return (
    <ul
      className={cx(
        'flex flex-wrap justify-center gap-x-5 gap-y-1.5 font-mono text-xs text-text-dim',
        className
      )}
    >
      {(['device', 'writes', 'revoke'] as const).map((key) => (
        <li key={key} className="flex items-center gap-2">
          <span aria-hidden="true" className="text-accent">
            ◆
          </span>
          {t(`login.trustLine.${key}`)}
        </li>
      ))}
    </ul>
  );
}

function CustomizeLink({ onClick }: { onClick: () => void }) {
  const { t } = useTranslation();
  return (
    <button type="button" className={plainTextActionClassName()} onClick={onClick}>
      {t('permissions.customize.linkLabel')}
    </button>
  );
}
