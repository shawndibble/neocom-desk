import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Eyebrow } from '@/components/ui';
import { DividedList } from '@/components/ui/DividedList';
import { focusRingInsetClassName, rowInteractiveClassName } from '@/components/ui/controlStyles';
import { cx } from '@/lib/cx';
import type { ListedVideo, ListedVideoGroup } from './helpVideoFeed';

export function VideoGroupList({
  groups,
  selected,
  opensDialog = false,
  onSelect,
}: {
  groups: readonly ListedVideoGroup[];
  selected?: string;
  opensDialog?: boolean;
  onSelect: (video: ListedVideo) => void;
}) {
  const { t } = useTranslation();
  const baseId = useId();
  return (
    <div className="space-y-5">
      {groups.map((group, groupIndex) => (
        <section key={group.key} aria-labelledby={`${baseId}-group-${groupIndex}`}>
          <Eyebrow as="h3" id={`${baseId}-group-${groupIndex}`} className="mb-1.5">
            {group.title}
          </Eyebrow>
          <DividedList as="ul" surface="none">
            {group.videos.map((video, videoIndex) => {
              const { name, duration, summary } = video;
              const isSelected = selected === video.youtubeId;
              const descId = `${baseId}-desc-${groupIndex}-${videoIndex}`;
              return (
                <li key={video.youtubeId}>
                  <button
                    type="button"
                    onClick={() => onSelect(video)}
                    aria-label={t('videos.play', { name, duration })}
                    aria-describedby={summary ? descId : undefined}
                    aria-current={isSelected ? 'true' : undefined}
                    aria-haspopup={opensDialog ? 'dialog' : undefined}
                    className={cx(
                      'block w-full border-l-2 px-3 py-2.5 text-left',
                      isSelected
                        ? 'border-accent bg-panel-2'
                        : cx('border-transparent', rowInteractiveClassName),
                      focusRingInsetClassName
                    )}
                  >
                    <span className="flex items-baseline justify-between gap-3">
                      <span className={cx('font-semibold', isSelected && 'text-accent')}>
                        {name}
                      </span>
                      <span className="shrink-0 font-mono text-xs text-text-dim">{duration}</span>
                    </span>
                    {summary && (
                      <span id={descId} className="mt-0.5 block text-sm text-text-dim">
                        {summary}
                      </span>
                    )}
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
