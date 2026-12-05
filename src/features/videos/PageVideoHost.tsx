import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  IconButton,
  useOpenAfterMenu,
} from '@/components/ui';
import { ICON_SIZE, PlayVideo } from '@/components/ui/icons';
import { usePageHeaderTitleSlot } from '@/components/ui/pageHeaderSlot';
import {
  chapterTitleKey,
  libraryVideo,
  pageVideosFor,
  videoTitleKey,
  type PageVideo,
} from './videoCatalog';
import { VideoPlayerModal } from './VideoPlayerModal';

const BUTTON_CLASS = 'shrink-0 max-md:hidden';
const ICON = <PlayVideo size={ICON_SIZE.sm} aria-hidden="true" />;

export function PageVideoHost() {
  const { t } = useTranslation();
  const { element: slot } = usePageHeaderTitleSlot();
  const videos = pageVideosFor(useLocation().pathname);
  const [playing, setPlaying] = useState<PageVideo | null>(null);
  const afterMenu = useOpenAfterMenu();
  const [first] = videos;
  if (!slot || !first) return null;
  const chapterName = (entry: PageVideo) => t(chapterTitleKey(entry.chapter));
  return createPortal(
    <>
      {videos.length === 1 ? (
        <IconButton
          variant="plain"
          icon={ICON}
          label={t('videos.page.label')}
          tooltip={t('videos.page.button', { chapter: chapterName(first) })}
          aria-haspopup="dialog"
          onClick={() => setPlaying(first)}
          className={BUTTON_CLASS}
        />
      ) : (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <IconButton
              variant="plain"
              icon={ICON}
              label={t('videos.page.menuLabel')}
              tooltip={t('videos.page.menuTooltip')}
              className={BUTTON_CLASS}
            />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" onCloseAutoFocus={afterMenu.onCloseAutoFocus}>
            {videos.map((entry) => (
              <DropdownMenuItem
                key={entry.chapter}
                aria-haspopup="dialog"
                onSelect={() => afterMenu.run(() => setPlaying(entry))}
              >
                {chapterName(entry)}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      {playing && (
        <VideoPlayerModal
          open
          onClose={() => setPlaying(null)}
          title={t(videoTitleKey(playing.video))}
          youtubeId={libraryVideo(playing.video).youtubeId}
          start={playing.start}
        />
      )}
    </>,
    slot
  );
}
