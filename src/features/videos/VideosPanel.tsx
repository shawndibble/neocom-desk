import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ExternalLink } from '@/components/ui/ExternalLink';
import { YOUTUBE_CHANNEL_URL } from '@/lib/links';
import { useAsyncLoad } from '@/lib/useAsyncLoad';
import { helpVideoGroups, loadHelpVideoFeed, type ListedVideo } from './helpVideoFeed';
import { VideoGroupList } from './VideoGroupList';
import { VideoPlayerModal } from './VideoPlayerModal';

export function VideosPanel() {
  const { t } = useTranslation();
  const feed = useAsyncLoad(loadHelpVideoFeed);
  const [playing, setPlaying] = useState<ListedVideo | null>(null);
  return (
    <div className="space-y-5">
      <p className="text-sm text-text-dim">{t('videos.helpLead')}</p>
      {feed.status !== 'loading' && (
        <VideoGroupList groups={helpVideoGroups(feed.data ?? null, t)} onSelect={setPlaying} />
      )}
      <ExternalLink href={YOUTUBE_CHANNEL_URL} className="text-sm">
        {t('videos.channelLink')}
      </ExternalLink>
      {playing && (
        <VideoPlayerModal
          open
          onClose={() => setPlaying(null)}
          title={playing.name}
          youtubeId={playing.youtubeId}
        />
      )}
    </div>
  );
}
