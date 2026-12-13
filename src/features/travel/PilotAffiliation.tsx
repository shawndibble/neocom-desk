import { AllianceLink, CorporationLink } from '@/features/entities';
import { cx } from '@/lib/cx';
import type { PilotListRow } from './pilotListData';

export function PilotAffiliation({
  row,
  className,
  wrap = false,
}: {
  row: Pick<PilotListRow, 'corporationId' | 'corporationName' | 'allianceId' | 'allianceName'>;
  className?: string;
  wrap?: boolean;
}) {
  const clip = wrap ? 'min-w-0' : 'min-w-0 truncate';
  const parts = [
    row.corporationName ? (
      row.corporationId === null ? (
        row.corporationName
      ) : (
        <CorporationLink id={row.corporationId} className={clip}>
          {row.corporationName}
        </CorporationLink>
      )
    ) : null,
    row.allianceName ? (
      row.allianceId === null ? (
        row.allianceName
      ) : (
        <AllianceLink id={row.allianceId} className={clip}>
          {row.allianceName}
        </AllianceLink>
      )
    ) : null,
  ].map((part, i) => ({ part, key: i }));
  const shown = parts.filter((p) => p.part !== null);
  if (shown.length === 0) return null;
  return (
    <div className={className}>
      <div className={cx('flex min-w-0 items-baseline gap-x-1', wrap && 'flex-wrap')}>
        {shown.map(({ part, key }, i) => (
          <span key={key} className="flex min-w-0 items-baseline gap-x-1">
            {i > 0 && <span aria-hidden>·</span>}
            <span className={clip}>{part}</span>
          </span>
        ))}
      </div>
    </div>
  );
}
