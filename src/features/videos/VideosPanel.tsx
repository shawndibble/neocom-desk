import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ExternalLink } from '@/components/ui/ExternalLink';
import { YOUTUBE_CHANNEL_URL } from '@/lib/links';
import { libraryVideo, type LibraryVideoId } from './videoCatalog';
import { VideoList } from './VideoList';
import { VideoPlayerModal } from './VideoPlayerModal';

export function VideosPanel() {
  const { t } = useTranslation();
  const [playing, setPlaying] = useState<LibraryVideoId | null>(null);
  return (
    <div className="space-y-5">
      <p className="text-sm text-text-dim">{t('videos.helpLead')}</p>
      <VideoList opensDialog onSelect={setPlaying} />
      <ExternalLink href={YOUTUBE_CHANNEL_URL} className="text-sm">
        {t('videos.channelLink')}
      </ExternalLink>
      {playing && (
        <VideoPlayerModal
          open
          onClose={() => setPlaying(null)}
          title={
            playing === 'promo'
              ? t('login.video.playerTitle')
              : t(`login.tourVideos.${playing}.title`)
          }
          youtubeId={libraryVideo(playing).youtubeId}
        />
      )}
    </div>
  );
}
