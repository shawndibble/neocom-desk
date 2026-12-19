import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '@/components/ui';
import type { BuildGroupMember } from '@/engine/industry/groupRollup';
import { formatCount } from '@/lib/formatCount';
import { formatDuration } from '@/lib/duration';
import { formatIskCompact } from '@/lib/isk';
import { nameForType, type BlueprintCatalog } from './blueprintCatalog';
import { groupRunStages } from './groupRunOrderJobs';

interface GroupRunOrderProps {
  members: readonly BuildGroupMember[];
  catalog: BlueprintCatalog;
}

export function GroupRunOrder({ members, catalog }: GroupRunOrderProps) {
  const { t } = useTranslation();
  const stages = useMemo(() => groupRunStages(members), [members]);

  if (stages.length === 0) {
    return <EmptyState title={t('industry.groupNothingToBuild')} className="py-6" />;
  }

  return (
    <ol className="flex flex-col gap-3 p-2.5 md:flex-row md:items-start md:overflow-x-auto">
      {stages.map(({ stage, jobs, seconds, buyTotal, unpriced }) => (
        <li key={stage} className="space-y-2 md:w-64 md:shrink-0">
          <h3 className="flex justify-between gap-2 border-b border-line pb-1 text-xs font-semibold">
            <span>{t('industry.groupStage', { stage, time: formatDuration(seconds) })}</span>
            <span className="tabular-nums">
              {formatIskCompact(buyTotal)}
              {unpriced && <span className="ml-1 text-warning">{t('industry.unpriced')}</span>}
            </span>
          </h3>
          {jobs.map((job) => (
            <div key={job.key} className="space-y-1 rounded-xs border border-line p-2 text-xs">
              <p className="font-semibold">
                {job.kind === 'product' ? job.name : nameForType(catalog, job.typeID)}
                <span className="ml-1.5 font-normal text-text-dim">
                  {[
                    job.kind === 'part'
                      ? t('industry.layout.runs', {
                          count: job.runs,
                          formatted: formatCount(job.runs),
                        })
                      : null,
                    job.kind === 'part' && job.forProducts > 1
                      ? t('industry.groupForProducts', { count: job.forProducts })
                      : null,
                    formatDuration(job.seconds),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </p>
              <ul>
                {job.buy.map((line) => (
                  <li key={line.typeID} className="flex justify-between gap-2 text-text-dim">
                    <span className="truncate">{nameForType(catalog, line.typeID)}</span>
                    <span className="tabular-nums">{formatCount(line.quantity)}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </li>
      ))}
    </ol>
  );
}
