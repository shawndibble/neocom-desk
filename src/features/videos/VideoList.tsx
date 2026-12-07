import { useTranslation } from 'react-i18next';
import { DividedList } from '@/components/ui/DividedList';
import { cx } from '@/lib/cx';
import { LOGIN_VIDEOS, libraryVideo, type LibraryVideoId } from './videoCatalog';
import { videoRowClassName } from './videoRow';

export function VideoList({
  selected,
  onSelect,
}: {
  selected?: LibraryVideoId;
  onSelect: (id: LibraryVideoId) => void;
}) {
  const { t } = useTranslation();
  return (
    <DividedList as="ul" surface="none">
      {LOGIN_VIDEOS.map((id) => {
        const { duration } = libraryVideo(id);
        const name = t(`videos.library.${id}.name`);
        const isSelected = selected === id;
        return (
          <li key={id}>
            <button
              type="button"
              onClick={() => onSelect(id)}
              aria-label={t('videos.play', { name, duration })}
              aria-current={isSelected ? 'true' : undefined}
              className={cx(
                'flex items-baseline justify-between gap-3 px-3 py-1.5 text-sm',
                videoRowClassName(isSelected),
                isSelected && 'text-accent'
              )}
            >
              <span className="truncate font-semibold">{name}</span>
              <span className="shrink-0 font-mono text-xs text-text-dim">{duration}</span>
            </button>
          </li>
        );
      })}
    </DividedList>
  );
}
