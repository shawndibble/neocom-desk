import { ChartTooltipShell } from '@/components/ui/ChartTooltipShell';
import { PointTooltip } from '@/components/ui/PointTooltip';
import { ChartTipBody } from './ChartTipBody';
import type { ChartTip } from './types';

export function MarkTip({ tip, onClose }: { tip: ChartTip; onClose: () => void }) {
  return (
    <PointTooltip
      open
      onClose={onClose}
      anchor={<span aria-hidden="true" className="pointer-events-none absolute inset-0" />}
    >
      <ChartTooltipShell>
        <ChartTipBody tip={tip} />
      </ChartTooltipShell>
    </PointTooltip>
  );
}
