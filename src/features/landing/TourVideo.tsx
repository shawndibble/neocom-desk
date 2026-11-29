import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { buttonClassName } from '@/components/ui/buttonClassName';
import { inlineLinkClassName } from '@/components/ui/controlStyles';
import { ICON_SIZE, PlayVideo } from '@/components/ui/icons';
import { cx } from '@/lib/cx';
import { TOUR_VIDEOS, type TourVideoId } from '@/features/videos/videoCatalog';
import { VideoPlayerModal } from '@/features/videos/VideoPlayerModal';

export function TourVideoLink({
  video,
  variant = 'link',
  className,
}: {
  video: TourVideoId;
  variant?: 'link' | 'button';
  className?: string;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const { youtubeId } = TOUR_VIDEOS[video];
  const title = t(`login.tourVideos.${video}.title`);
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className={cx(
          variant === 'button'
            ? buttonClassName({ variant: 'accent', align: 'start' })
            : cx(inlineLinkClassName, 'inline-flex items-center gap-1.5 text-sm'),
          className
        )}
      >
        <PlayVideo size={ICON_SIZE.sm} aria-hidden="true" className="shrink-0" />
        {t(`login.tourVideos.${video}.link`)}
      </button>
      <VideoPlayerModal
        open={open}
        onClose={() => setOpen(false)}
        title={title}
        youtubeId={youtubeId}
      />
    </>
  );
}
