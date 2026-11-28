import { useTranslation } from 'react-i18next';
import type { SupportRow } from '@/engine/fittings/support';
import type { FittingStats } from '@/engine/fittings/types';
import { rangeLines } from './rangeText';
import { HeatFigure, StatRow, StatRows } from './StatFacts';
import { joinDetail } from './statKit';
import { supportAmountText } from './supportText';

export function SupportFacts({
  stats,
  typeName,
}: {
  stats: FittingStats;
  typeName: (typeId: number) => string;
}) {
  const { t } = useTranslation();
  const range = (row: SupportRow) => rangeLines(t, row.optimal, row.falloff);
  const amount = (row: SupportRow) => supportAmountText(row, t);
  const effectNames = (row: SupportRow) => row.effects.map((e) => e.effect).join(',');
  return (
    <StatRows>
      {stats.support.rows.map((row, index) => {
        const same = (s: FittingStats) =>
          s.support.rows.find(
            (other) =>
              other.kind === row.kind &&
              other.typeId === row.typeId &&
              effectNames(other) === effectNames(row)
          ) ?? row;
        return (
          <StatRow
            key={`${row.kind}:${row.typeId}:${index}`}
            name={t('fittings.stats.weaponRow', { count: row.count, name: typeName(row.typeId) })}
            detail={joinDetail(
              range(row).map((_, line) => (
                <HeatFigure key={line} stats={stats} format={(s) => range(same(s))[line] ?? ''} />
              ))
            )}
            figure={<HeatFigure stats={stats} format={(s) => amount(same(s))} />}
          />
        );
      })}
    </StatRows>
  );
}
