import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { TOUR_VIDEOS, pageVideoFor, videoTitleKey } from './videoCatalog';

export function usePageVideo() {
  const { t } = useTranslation();
  const entry = pageVideoFor(useLocation().pathname);
  if (!entry) return null;
  const chapter = t(`videos.page.chapters.${entry.chapter}`);
  return {
    youtubeId: TOUR_VIDEOS[entry.video].youtubeId,
    start: entry.start,
    title: t(videoTitleKey(entry.video)),
    chapter,
    label: t('videos.page.label'),
    tooltip: t('videos.page.button', { chapter }),
  };
}
