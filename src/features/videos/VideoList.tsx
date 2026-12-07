import { useTranslation } from 'react-i18next';
import { DividedList } from '@/components/ui/DividedList';
import { focusRingInsetClassName, rowInteractiveClassName } from '@/components/ui/controlStyles';
import { cx } from '@/lib/cx';
import { LOGIN_VIDEOS, libraryVideo, type LibraryVideoId } from './videoCatalog';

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
                'flex w-full items-baseline justify-between gap-3 border-l-2 px-3 py-1.5 text-left text-sm',
                isSelected
                  ? 'border-accent bg-panel-2 text-accent'
                  : cx('border-transparent', rowInteractiveClassName),
                focusRingInsetClassName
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
