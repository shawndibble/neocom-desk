import { useState } from 'react';
import { createPortal } from 'react-dom';
import { IconButton } from '@/components/ui';
import { ICON_SIZE, PlayVideo } from '@/components/ui/icons';
import { usePageHeaderTitleSlot } from '@/components/ui/pageHeaderSlot';
import { usePageVideo } from './usePageVideo';
import { VideoPlayerModal } from './VideoPlayerModal';

export function PageVideoHost() {
  const { element: slot } = usePageHeaderTitleSlot();
  const video = usePageVideo();
  const [open, setOpen] = useState(false);
  if (!slot || !video) return null;
  return createPortal(
    <>
      <IconButton
        variant="plain"
        icon={<PlayVideo size={ICON_SIZE.sm} aria-hidden="true" />}
        label={video.label}
        tooltip={video.tooltip}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className="shrink-0 max-md:hidden"
      />
      <VideoPlayerModal
        open={open}
        onClose={() => setOpen(false)}
        title={video.title}
        youtubeId={video.youtubeId}
        start={video.start}
      />
    </>,
    slot
  );
}
