import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { IconButton } from '@/components/ui';
import { ICON_SIZE, PlayVideo } from '@/components/ui/icons';
import { usePageHeaderTitleSlot } from '@/components/ui/pageHeaderSlot';
import { TOUR_VIDEOS, pageVideoFor, videoTitleKey } from './videoCatalog';
import { VideoPlayerModal } from './VideoPlayerModal';

export function PageVideoHost() {
  const { t } = useTranslation();
  const { element: slot } = usePageHeaderTitleSlot();
  const entry = pageVideoFor(useLocation().pathname);
  const [open, setOpen] = useState(false);
  if (!slot || !entry) return null;
  return createPortal(
    <>
      <IconButton
        variant="plain"
        icon={<PlayVideo size={ICON_SIZE.sm} aria-hidden="true" />}
        label={t('videos.page.label')}
        tooltip={t('videos.page.button', {
          chapter: t(`videos.page.chapters.${entry.chapter}`),
        })}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className="shrink-0 max-md:hidden"
      />
      <VideoPlayerModal
        open={open}
        onClose={() => setOpen(false)}
        title={t(videoTitleKey(entry.video))}
        youtubeId={TOUR_VIDEOS[entry.video].youtubeId}
        start={entry.start}
      />
    </>,
    slot
  );
}
