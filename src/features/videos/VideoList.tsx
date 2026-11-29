import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Eyebrow } from '@/components/ui';
import { DividedList } from '@/components/ui/DividedList';
import { focusRingInsetClassName } from '@/components/ui/controlStyles';
import { cx } from '@/lib/cx';
import { VIDEO_GROUPS, libraryVideo, type LibraryVideoId } from './videoCatalog';

export function VideoList({
  selected,
  opensDialog = false,
  compact = false,
  onSelect,
}: {
  selected?: LibraryVideoId;
  opensDialog?: boolean;
  compact?: boolean;
  onSelect: (id: LibraryVideoId) => void;
}) {
  const { t } = useTranslation();
  const baseId = useId();
  if (compact) {
    return (
      <DividedList as="ul" surface="none">
        {VIDEO_GROUPS.flatMap((group) => group.videos).map((id) => {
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
                  'flex w-full items-baseline justify-between gap-3 border-l-2 px-3 py-1.5 text-left text-sm transition-colors duration-120 motion-reduce:transition-none',
                  isSelected
                    ? 'border-accent bg-panel-2 text-accent'
                    : 'border-transparent hover:bg-panel active:bg-panel-2',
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
  return (
    <div className="space-y-5">
      {VIDEO_GROUPS.map((group) => (
        <section key={group.id} aria-labelledby={`${baseId}-group-${group.id}`}>
          <Eyebrow as="h3" id={`${baseId}-group-${group.id}`} className="mb-1.5">
            {t(`videos.groups.${group.id}`)}
          </Eyebrow>
          <DividedList as="ul" surface="none">
            {group.videos.map((id) => {
              const { duration } = libraryVideo(id);
              const name = t(`videos.library.${id}.name`);
              const isSelected = selected === id;
              return (
                <li key={id}>
                  <button
                    type="button"
                    onClick={() => onSelect(id)}
                    aria-label={t('videos.play', { name, duration })}
                    aria-describedby={`${baseId}-desc-${id}`}
                    aria-current={isSelected ? 'true' : undefined}
                    aria-haspopup={opensDialog ? 'dialog' : undefined}
                    className={cx(
                      'block w-full border-l-2 px-3 py-2.5 text-left transition-colors duration-120 motion-reduce:transition-none',
                      isSelected
                        ? 'border-accent bg-panel-2'
                        : 'border-transparent hover:bg-panel active:bg-panel-2',
                      focusRingInsetClassName
                    )}
                  >
                    <span className="flex items-baseline justify-between gap-3">
                      <span className={cx('font-semibold', isSelected && 'text-accent')}>
                        {name}
                      </span>
                      <span className="shrink-0 font-mono text-xs text-text-dim">{duration}</span>
                    </span>
                    <span
                      id={`${baseId}-desc-${id}`}
                      className="mt-0.5 block text-sm text-text-dim"
                    >
                      {t(`videos.library.${id}.summary`)}
                    </span>
                  </button>
                </li>
              );
            })}
          </DividedList>
        </section>
      ))}
    </div>
  );
}
