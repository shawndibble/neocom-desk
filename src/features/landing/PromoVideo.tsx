import { useLayoutEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { focusRingInsetClassName } from '@/components/ui/controlStyles';
import { ICON_SIZE, PlayVideo } from '@/components/ui/icons';
import { cx } from '@/lib/cx';
import {
  EMBED_IFRAME_PROPS,
  PROMO_VIDEO,
  libraryVideo,
  videoTitleKey,
  videoEmbedUrl,
  type LibraryVideoId,
} from '@/features/videos/videoCatalog';

const POSTER = '/promo/promo-poster-1280.webp';
const POSTER_SRCSET = '/promo/promo-poster-640.webp 640w, /promo/promo-poster-1280.webp 1280w';

export function PromoVideo({
  plays,
  onPlay,
  video = 'promo',
}: {
  plays: number;
  onPlay: () => void;
  video?: LibraryVideoId;
}) {
  const { t } = useTranslation();
  const { duration } = PROMO_VIDEO;
  const { youtubeId } = libraryVideo(video);
  const playerTitle = t(videoTitleKey(video));
  const player = useRef<HTMLIFrameElement>(null);

  useLayoutEffect(() => {
    if (plays === 0) return;
    player.current?.scrollIntoView({ block: 'nearest' });
    if (video === 'promo') player.current?.focus({ preventScroll: true });
  }, [plays, video]);

  return (
    <div className="lp-hud relative aspect-video w-full border border-accent/30 bg-bg">
      {plays > 0 ? (
        <iframe
          key={youtubeId}
          ref={player}
          src={videoEmbedUrl(youtubeId)}
          aria-label={playerTitle}
          {...EMBED_IFRAME_PROPS}
          className="absolute inset-0 size-full"
        />
      ) : (
        <button
          type="button"
          onClick={onPlay}
          aria-label={t('login.video.play', { duration })}
          className={cx(
            'group absolute inset-0 block size-full cursor-pointer',
            focusRingInsetClassName
          )}
        >
          <img
            src={POSTER}
            srcSet={POSTER_SRCSET}
            sizes="(min-width: 72rem) 69rem, calc(100vw - 3rem)"
            alt=""
            width={1280}
            height={720}
            loading="lazy"
            decoding="async"
            className="size-full object-cover"
          />
          <span
            aria-hidden="true"
            className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-bg/45 motion-safe:transition-[background-color] group-hover:bg-bg/25"
          >
            <span className="flex size-16 items-center justify-center rounded-full bg-accent text-bg shadow-lg motion-safe:transition-transform group-hover:scale-105 sm:size-20">
              <PlayVideo size={ICON_SIZE.lg} aria-hidden="true" />
            </span>
            <span className="rounded-xs bg-bg/80 px-2 py-0.5 font-mono text-xs text-text">
              {duration}
            </span>
          </span>
        </button>
      )}
    </div>
  );
}
