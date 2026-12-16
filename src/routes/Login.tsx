import { ExternalLink } from '@/components/ui/ExternalLink';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { BootScreen } from '@/app/BootScreen';
import { releaseLandingShell } from '@/app/landingShell';
import { beginAddCharacterLogin } from '@/app/loginFlow';
import { EveSsoButton, LogoMark, plainTextActionClassName } from '@/components/ui';
import { ICON_SIZE, PlayVideo } from '@/components/ui/icons';
import { InlineError } from '@/components/ui/InlineError';
import { CommunitySection } from '@/features/landing/CommunitySection';
import { AwaySection } from '@/features/landing/AwaySection';
import { FeatureShowcase } from '@/features/landing/FeatureShowcase';
import { LandingFaq } from '@/features/landing/LandingFaq';
import {
  LandingBackdrop,
  LandingSection,
  LandingSplitSection,
} from '@/features/landing/LandingSection';
import { TrustSection } from '@/features/landing/TrustSection';
import { useBelowFold } from '@/features/landing/useBelowFold';
import { LandingHeader } from '@/features/landing/LandingHeader';
import { HeroReticle } from '@/features/landing/HeroReticle';
import { hudLabelClassName } from '@/features/landing/hudLabel';
import { PublicPasteListener } from '@/features/publicPaste/PublicPasteListener';
import { ProofStrip } from '@/features/landing/ProofStrip';
import { Reveal } from '@/features/landing/Reveal';
import { PromoVideo } from '@/features/landing/PromoVideo';
import { PROMO_VIDEO_ANCHOR } from '@/features/landing/promoVideoConfig';
import { PROMO_VIDEO, type LibraryVideoId } from '@/features/videos/videoCatalog';
import { VideoList } from '@/features/videos/VideoList';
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

  const [player, setPlayer] = useState<{ video: LibraryVideoId; plays: number }>({
    video: 'promo',
    plays: 0,
  });
  const playVideo = (video: LibraryVideoId) =>
    setPlayer((state) => ({ video, plays: state.plays + 1 }));
  const playPromo = () => playVideo('promo');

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

  const belowFold = useBelowFold(characterCount === 0 && !inApp);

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
          <LandingBackdrop tone="space" />
          <div className="relative mx-auto grid max-w-page items-center gap-8 px-4 pt-8 pb-16 sm:px-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-12 lg:py-20">
            <HeroReticle className="lg:order-2" />
            <div className="flex flex-col items-center text-center lg:items-start lg:text-left">
              <p
                className={cx(
                  hudLabelClassName,
                  'lp-hero-in lp-hero-in-0 flex items-center gap-2.5 text-xs text-balance text-accent'
                )}
              >
                <span
                  aria-hidden="true"
                  className="hidden size-2 shrink-0 bg-accent shadow-[0_0_12px_var(--color-accent)] sm:block"
                />
                {t('login.eyebrow')}
              </p>
              <h1 className="lp-hero-in lp-hero-in-1 mt-5 max-w-3xl font-hud text-4xl leading-[0.98] font-bold text-balance uppercase sm:text-6xl xl:text-7xl">
                {t('login.heading')} <span className="text-accent">{t('login.headingAccent')}</span>
              </h1>
              <p className="lp-hero-in lp-hero-in-2 mt-6 max-w-xl text-text-dim sm:text-lg">
                {t('login.tagline')}
              </p>
              <div className="lp-hero-in lp-hero-in-3 mt-8 flex flex-col items-center gap-4 lg:items-start">
                <div className="flex flex-col items-center gap-x-6 gap-y-4 sm:flex-row">
                  <div ref={heroCtaRef} className="lp-cta-glow">
                    <EveSsoButton
                      size="large"
                      pending={pending}
                      onClick={onLogin}
                      label={t('login.button')}
                    />
                  </div>
                  <button
                    type="button"
                    className={plainTextActionClassName('gap-2.5')}
                    onClick={playPromo}
                  >
                    <span
                      aria-hidden="true"
                      className="flex size-9 rounded-full items-center justify-center border border-accent text-accent"
                    >
                      <PlayVideo size={ICON_SIZE.sm} aria-hidden="true" />
                    </span>
                    {t('login.video.heroLink', { duration: PROMO_VIDEO.duration })}
                  </button>
                </div>
                {loginFailed && <InlineError>{t('login.failed')}</InlineError>}
                <TrustLine className="lg:justify-start" />
                <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-1 lg:justify-start">
                  <CustomizeLink onClick={() => setCustomizing(true)} />
                  <Link to="/market/browser" className={plainTextActionClassName()}>
                    {t('login.lookAround')}
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>

        <PublicPasteListener />

        <ProofStrip />

        <LandingSection
          id="login-areas"
          heading={t('login.areasHeading')}
          lead={t('login.areasLead')}
          ship={{ ship: 'hulk', side: 'right' }}
        >
          <FeatureShowcase />
        </LandingSection>

        {belowFold && (
          <>
            <LandingSection
              id="login-away"
              heading={t('login.awayHeading')}
              lead={t('login.awayLead')}
              tone="panel"
            >
              <AwaySection />
            </LandingSection>
            <LandingSection
              id={PROMO_VIDEO_ANCHOR}
              heading={t('login.video.heading')}
              lead={t('login.video.lead', { duration: PROMO_VIDEO.duration })}
              tone="space"
            >
              <div className="mt-8 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)] lg:gap-10">
                <div className="lg:order-2">
                  <PromoVideo plays={player.plays} onPlay={playPromo} video={player.video} />
                  <p className="mt-4 text-sm text-text-dim" aria-live="polite">
                    <b className="font-semibold text-text">
                      {t(`videos.library.${player.video}.name`)}
                    </b>{' '}
                    {t(`videos.library.${player.video}.summary`)}
                  </p>
                  <div className="mt-3 flex justify-center lg:justify-start">
                    <ExternalLink href={YOUTUBE_CHANNEL_URL} className="text-sm">
                      {t('login.video.moreLink')}
                    </ExternalLink>
                  </div>
                </div>
                <div role="group" aria-label={t('login.video.listLabel')}>
                  <VideoList selected={player.video} onSelect={playVideo} />
                </div>
              </div>
            </LandingSection>
            <LandingSection id="login-trust" heading={t('login.trustHeading')} tone="panel">
              <TrustSection />
            </LandingSection>
            <LandingSplitSection
              columns={[
                {
                  id: 'login-community',
                  heading: t('login.communityHeading'),
                  lead: t('login.communityLead'),
                  children: <CommunitySection />,
                },
                {
                  id: 'login-faq',
                  heading: t('login.faqHeading'),
                  children: <LandingFaq />,
                },
              ]}
            />

            <section className="relative isolate overflow-hidden">
              <LandingBackdrop tone="space" />
              <Reveal className="relative mx-auto flex max-w-6xl flex-col items-center px-6 py-24 text-center">
                <img
                  src="/landing/orca.webp"
                  alt=""
                  width={512}
                  height={512}
                  loading="lazy"
                  decoding="async"
                  className="size-36 rounded-full border-2 border-accent/55 shadow-[0_0_60px_color-mix(in_srgb,var(--color-accent)_30%,transparent)] sm:size-44"
                />
                <h2 className="mt-8 font-hud text-6xl leading-none font-bold uppercase sm:text-8xl">
                  {t('login.bottomCtaHeading')}
                </h2>
                <p className="mx-auto mt-5 max-w-lg text-text-dim sm:text-lg">
                  {t('login.bottomCtaBody')}
                </p>
                <div className="lp-cta-glow mt-8 flex flex-col items-center gap-4">
                  <EveSsoButton
                    size="large"
                    pending={pending}
                    onClick={onLogin}
                    label={t('login.button')}
                  />
                  <TrustLine />
                  <CustomizeLink onClick={() => setCustomizing(true)} />
                </div>
              </Reveal>
            </section>
          </>
        )}

        <CustomizePermissionsDialog open={customizing} onClose={() => setCustomizing(false)} />
      </main>

      {belowFold && (
        <footer className="flex flex-wrap justify-center gap-6 px-6 py-6 text-xs text-text-dim max-md:pb-24">
          <ExternalLink href={REPO_URL} variant="quiet">
            {t('login.footerOpenSource')}
          </ExternalLink>
          <a href="/privacy.html" className={FOOTER_LINK}>
            {t('login.footerPrivacy')}
          </a>
          <a href="/data-credit.html" className={FOOTER_LINK}>
            {t('login.footerDataCredit')}
          </a>
          <ExternalLink href={DISCORD_URL} variant="quiet">
            {t('login.footerDiscord')}
          </ExternalLink>
        </footer>
      )}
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
