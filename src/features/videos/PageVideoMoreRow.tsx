import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { focusRingClassName, interactiveClassName } from '@/components/ui/controlStyles';
import { ICON_SIZE, PlayVideo } from '@/components/ui/icons';
import { cx } from '@/lib/cx';
import { usePageVideo } from './usePageVideo';
import { VideoPlayerModal } from './VideoPlayerModal';

export function PageVideoMoreRow() {
  const { t } = useTranslation();
  const video = usePageVideo();
  const [open, setOpen] = useState(false);
  if (!video) return null;
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className={cx(
          'flex min-h-11 items-center gap-2 rounded-xs border border-line bg-panel-2 px-3 text-left text-sm hover:border-line-bright active:bg-panel',
          interactiveClassName,
          focusRingClassName
        )}
      >
        <PlayVideo size={ICON_SIZE.md} aria-hidden="true" className="shrink-0 text-accent" />
        <span className="min-w-0 flex-1">
          <span className="block">{t('videos.page.moreRow')}</span>
          <span className="block truncate text-xs text-text-dim">{video.chapter}</span>
        </span>
      </button>
      <VideoPlayerModal
        open={open}
        onClose={() => setOpen(false)}
        title={video.title}
        youtubeId={video.youtubeId}
        start={video.start}
      />
    </>
  );
}
