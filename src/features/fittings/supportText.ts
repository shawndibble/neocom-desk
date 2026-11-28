import type { SupportRow } from '@/engine/fittings/support';
import { fixed2, fixedFormat } from '@/lib/fixedFormat';
import type { Translate } from '@/lib/translate';

const DIGITS: Record<SupportRow['kind'], number> = {
  remoteShield: 1,
  remoteArmor: 1,
  remoteHull: 1,
  neutralizer: 1,
  nosferatu: 1,
  capTransfer: 1,
  web: 0,
  warpDisruption: 0,
  ecm: 2,
  targetPainter: 0,
  trackingDisruptor: 0,
  sensorDampener: 0,
  guidanceDisruptor: 0,
};

function signed(amount: number, digits: number): string {
  const text = fixedFormat(digits)(Math.abs(amount));
  if (Number(text) === 0) return text;
  return amount < 0 ? `−${text}` : `+${text}`;
}

function effectsText(row: SupportRow, t: Translate): string | null {
  const distinct = new Set(row.effects.map((e) => e.amount.toFixed(4)));
  if (row.effects.length === 0 || (row.kind === 'ecm' && distinct.size === 1)) return null;
  return row.effects
    .map((e) =>
      t(`fittings.stats.support.effect.${e.effect}`, {
        value: row.kind === 'ecm' ? fixed2(e.amount) : signed(e.amount, 0),
      })
    )
    .join(', ');
}

export function supportAmountText(row: SupportRow, t: Translate): string {
  return (
    effectsText(row, t) ??
    t(`fittings.stats.support.kind.${row.kind}`, {
      value: fixedFormat(DIGITS[row.kind])(row.amount),
      count: row.amount,
    })
  );
}
