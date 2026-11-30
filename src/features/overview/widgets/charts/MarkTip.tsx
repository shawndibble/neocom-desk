import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { PointTooltip } from '@/components/ui/PointTooltip';
import { useTimeZone } from '@/lib/timeFormat';
import { useNow } from '@/lib/useNow';
import { ChartTipCard } from './ChartTipBody';
import type { TipBuild } from './useMarkTip';

export function MarkTip({
  target,
  build,
  onClose,
}: {
  target: Element;
  build: TipBuild;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const zone = useTimeZone();
  const now = useNow();
  const cover = useCallback(
    (anchor: HTMLSpanElement | null) => {
      if (!anchor) return;
      Object.assign(anchor.style, { left: '0px', top: '0px' });
      const origin = anchor.getBoundingClientRect();
      const box = target.getBoundingClientRect();
      Object.assign(anchor.style, {
        left: `${box.left - origin.left}px`,
        top: `${box.top - origin.top}px`,
        width: `${box.width}px`,
        height: `${box.height}px`,
      });
    },
    [target]
  );
  return (
    <PointTooltip
      open
      onClose={onClose}
      anchor={<span ref={cover} aria-hidden="true" className="pointer-events-none absolute" />}
    >
      <ChartTipCard tip={build({ t, zone, now })} />
    </PointTooltip>
  );
}
