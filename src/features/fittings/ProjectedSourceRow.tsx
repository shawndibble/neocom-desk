import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CaretToggle, IconButton } from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { burstBuff, strongestPerBuff } from '@/engine/fittings/commandBursts';
import { projectsNothing } from '@/engine/fittings/projection';
import { supportTimesShips } from '@/engine/fittings/support';
import { MAX_PROJECTED_SHIPS } from '@/engine/fittings/effectGroups';
import { fixed1 } from '@/lib/fixedFormat';
import { StatRowContent } from './StatFacts';
import { STAT_DETAIL, joinDetail, statRowClassName } from './statKit';
import type { ProjectedSource } from './statsConditions';
import { supportAmountText } from './supportText';

export interface EffectLine {
  key: string;
  name: string;
  figure: string;
  notUsed?: string;
}

export function EffectLines({ lines }: { lines: readonly EffectLine[] }) {
  return (
    <ul className="mt-1 ml-4 border-l border-line pl-3 text-xs">
      {lines.map((line) => (
        <li key={line.key} className="flex items-start justify-between gap-3 py-0.5">
          <span className="min-w-0 flex-1">
            <span className={line.notUsed ? 'text-text-dim line-through' : undefined}>
              {line.name}
            </span>
            {line.notUsed && <span className={`block ${STAT_DETAIL}`}>{line.notUsed}</span>}
          </span>
          <span className={`shrink-0 tabular-nums ${line.notUsed ? 'text-text-dim' : ''}`}>
            {line.figure}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function ProjectedSourceRow({
  source,
  typeName,
  notUsed,
  onCount,
  onRemove,
}: {
  source: ProjectedSource;
  typeName: (typeId: number) => string;
  notUsed: (buffId: number, value: number) => string | undefined;
  onCount: (count: number) => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(true);
  const buffs = strongestPerBuff(source.projection.buffs).flatMap((buff) => {
    const known = burstBuff(buff.id);
    return known ? [{ ...buff, name: known.name }] : [];
  });
  const support = source.support.map((row) => supportTimesShips(row, source.count));
  const lines: EffectLine[] = [
    ...buffs.map((buff) => ({
      key: `buff:${buff.id}`,
      name: buff.name,
      figure: t('fittings.projected.buffValue', { value: fixed1(Math.abs(buff.value)) }),
      notUsed: notUsed(buff.id, buff.value),
    })),
    ...support.map((row, index) => ({
      key: `support:${row.kind}:${row.typeId}:${index}`,
      name: t('fittings.stats.weaponRow', { count: row.count, name: typeName(row.typeId) }),
      figure: supportAmountText(row, t),
    })),
  ];
  const modules = support.reduce((sum, row) => sum + row.count, 0);
  const summary = projectsNothing(source.projection)
    ? t('fittings.projected.nothing')
    : joinDetail(
        [
          buffs.length > 0 && t('fittings.projected.buffs', { count: buffs.length }),
          modules > 0 && t('fittings.stats.support.modules', { count: modules }),
        ].filter(Boolean)
      );
  const expandable = lines.length > 0;

  return (
    <li className={statRowClassName()}>
      <StatRowContent
        name={
          <span className="-my-2 -ml-2 flex items-center">
            {expandable ? (
              <CaretToggle
                expanded={open}
                label={t('fittings.projected.expand', { name: source.name })}
                onClick={() => setOpen(!open)}
              />
            ) : (
              <span className="size-2" />
            )}
            {source.name}
          </span>
        }
        detail={expandable && open ? undefined : summary}
        detailTone={projectsNothing(source.projection) ? 'warning' : undefined}
        action={
          <IconButton
            variant="plain"
            size="sm"
            tone="danger"
            icon={<Icon.Close />}
            label={t('fittings.projected.remove', { name: source.name })}
            onClick={onRemove}
          />
        }
        figure={
          <span className="flex items-center gap-1">
            <IconButton
              size="row"
              icon={<Icon.Decrease />}
              label={t('fittings.projected.fewer', { name: source.name })}
              tooltip={t('fittings.projected.fewerShort')}
              disabled={source.count <= 1}
              onClick={() => onCount(source.count - 1)}
            />
            <span className="w-14 shrink-0 text-center tabular-nums">
              {t('fittings.projected.count', { count: source.count })}
            </span>
            <IconButton
              size="row"
              icon={<Icon.Increase />}
              label={t('fittings.projected.more', { name: source.name })}
              tooltip={t('fittings.projected.moreShort')}
              disabled={source.count >= MAX_PROJECTED_SHIPS}
              onClick={() => onCount(source.count + 1)}
            />
          </span>
        }
      />
      {expandable && open && <EffectLines lines={lines} />}
    </li>
  );
}
