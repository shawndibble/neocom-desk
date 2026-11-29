import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { TOUR_VIDEOS, pageVideoFor } from './videoCatalog';

export function usePageVideo() {
  const { t } = useTranslation();
  const entry = pageVideoFor(useLocation().pathname);
  if (!entry) return null;
  return {
    youtubeId: TOUR_VIDEOS[entry.video].youtubeId,
    start: entry.start,
    title: t(`login.tourVideos.${entry.video}.title`),
    chapter: t(`videos.page.chapters.${entry.chapter}`),
    label: t('videos.page.button', { chapter: t(`videos.page.chapters.${entry.chapter}`) }),
  };
}
