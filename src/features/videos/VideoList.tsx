import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import { focusRingInsetClassName } from '@/components/ui/controlStyles';
import { cx } from '@/lib/cx';
import { VIDEO_GROUPS, libraryVideo, type LibraryVideoId } from './videoCatalog';

export function VideoList({
  selected,
  opensDialog = false,
  onSelect,
}: {
  selected?: LibraryVideoId;
  opensDialog?: boolean;
  onSelect: (id: LibraryVideoId) => void;
}) {
  const { t } = useTranslation();
  const baseId = useId();
  return (
    <div className="space-y-5">
      {VIDEO_GROUPS.map((group) => (
        <section key={group.id} aria-labelledby={`${baseId}-${group.id}`}>
          <h3 id={`${baseId}-${group.id}`} className={cx(eyebrowClassName, 'mb-1.5 text-accent')}>
            {t(`videos.groups.${group.id}`)}
          </h3>
          <ul className="divide-y divide-line border-y border-line">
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
                    aria-describedby={`${baseId}-${id}`}
                    aria-pressed={selected === undefined ? undefined : isSelected}
                    aria-haspopup={opensDialog ? 'dialog' : undefined}
                    className={cx(
                      'block w-full border-l-2 px-3 py-2.5 text-left transition-colors duration-120 motion-reduce:transition-none',
                      isSelected
                        ? 'border-accent bg-panel'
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
                    <span id={`${baseId}-${id}`} className="mt-0.5 block text-sm text-text-dim">
                      {t(`videos.library.${id}.summary`)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
