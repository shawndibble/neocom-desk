import { useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Eyebrow, IskAmount, ProgressBar } from '@/components/ui';
import { Pill } from '@/components/ui/Pill';
import * as Icon from '@/components/ui/icons';
import { focusRingClassName } from '@/components/ui/controlStyles';
import { tabChevronClassName } from '@/components/ui/tabStyles';
import { useScrollEdges } from '@/components/ui/useScrollEdges';
import { cx } from '@/lib/cx';
import { formatCountdown } from '@/lib/duration';
import { formatCount } from '@/lib/formatCount';
import { ItemInfoLink } from '@/features/entities';
import { BuildJobMeta } from './BuildJobMeta';
import { buyingSaves } from './materialRow';
import { ROOT, runStages, type RunJob, type RunStage } from './materialsGraph';
import type { MaterialsLayoutKit } from './materialsLayoutKit';
import { BUILD_GLYPH } from './makeOrBuyText';
import { SkillGateMarker } from './SkillGateMarker';

function shortTime(seconds: number): string {
  return formatCountdown(seconds).replace(/ 0[hm]$/, '');
}

function BuyAmount({ total, unpriced }: { total: number; unpriced: boolean }) {
  const { t } = useTranslation();
  if (total === 0 && !unpriced) return <>{t('industry.layout.nothing')}</>;
  return (
    <>
      {total > 0 && <IskAmount value={total} decimals={0} />}
      {unpriced && (
        <span className={cx('whitespace-nowrap text-warning', total > 0 && 'ml-1')}>
          {t('industry.unpriced')}
        </span>
      )}
    </>
  );
}

export function MaterialsRunOrder({ kit }: { kit: MaterialsLayoutKit }) {
  const { t } = useTranslation();
  const { graph, root } = kit;
  const stages = useMemo(
    () =>
      runStages(graph, {
        rootSeconds: root.seconds,
        rootMethod: root.method,
        methodFor: kit.methodFor,
      }),
    [graph, root.seconds, root.method, kit.methodFor]
  );
  const longest = Math.max(1, ...stages.map((stage) => stage.seconds));
  const scrollerRef = useRef<HTMLDivElement>(null);
  const boardRef = useRef<HTMLOListElement>(null);
  const { edges, pageScroll } = useScrollEdges(scrollerRef, boardRef);

  function stageLabel(stage: RunStage): string {
    return t('industry.layout.stage', {
      stage: stage.stage,
      activity: t(`industry.layout.activity.${stage.method ?? 'none'}`),
    });
  }

  function renderJob(job: RunJob) {
    const rootJob = job.typeID === ROOT;
    const name = rootJob ? root.name : kit.nameFor(job.typeID);
    const typeID = rootJob ? root.typeID : job.typeID;
    const method = rootJob ? root.method : (job.method ?? 'manufacturing');
    const Glyph = BUILD_GLYPH[method];
    const recipe = job.node?.recipe ?? null;
    const gate = rootJob ? undefined : kit.skillGate(job.typeID);
    return (
      <li key={job.typeID} className="border border-line bg-panel">
        <div className="flex items-start justify-between gap-2 px-2 py-1.5">
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="flex min-w-0 items-center gap-1.5 text-sm font-semibold">
              <Glyph
                size={Icon.ICON_SIZE.sm}
                aria-hidden="true"
                className="shrink-0 text-text-dim"
              />
              <span className="min-w-0">
                <ItemInfoLink typeId={typeID}>{name}</ItemInfoLink>
                {gate && <SkillGateMarker {...gate} lockOnly />}
              </span>
            </span>
            {recipe ? (
              <BuildJobMeta
                recipe={recipe}
                buyingSaves={job.node ? buyingSaves(job.node.row, kit.advice(job.typeID)) : null}
              />
            ) : (
              <span className="text-[0.6875rem] text-text-dim">
                {t('industry.layout.runs', {
                  count: root.runs,
                  formatted: formatCount(root.runs),
                })}
              </span>
            )}
            {!rootJob && kit.swap(job.typeID, true)}
          </div>
          <span className="shrink-0 text-xs font-semibold tabular-nums">
            {shortTime(job.seconds)}
          </span>
        </div>
        <ul className="divide-y divide-line border-t border-line">
          {job.inputs.map((edge) => {
            const id = edge.line.typeID;
            const blueprint = edge.line.acquisitionTier !== undefined;
            const from = job.fromStage.get(id);
            const inputName = kit.nameFor(id);
            return (
              <li key={id} className="flex items-center justify-between gap-2 px-2 py-1 text-xs">
                <span className="flex min-w-0 flex-col">
                  <span className="flex min-w-0 items-center gap-1.5">
                    {blueprint && (
                      <Icon.Blueprint
                        size={Icon.ICON_SIZE.sm}
                        aria-hidden="true"
                        className="shrink-0 text-blueprint-copy"
                      />
                    )}
                    {edge.built ? (
                      <span className="text-text-dim">{inputName}</span>
                    ) : (
                      <ItemInfoLink typeId={id}>{inputName}</ItemInfoLink>
                    )}
                  </span>
                  {from !== undefined && (
                    <span className="text-[0.6875rem] text-text-dim">
                      {t('industry.layout.fromStage', { stage: from })}
                    </span>
                  )}
                  {!edge.built && kit.swap(id, false)}
                </span>
                <span className="flex shrink-0 items-baseline gap-3 tabular-nums">
                  <span>
                    {blueprint && edge.line.remainingQuantity === 0
                      ? t('industry.blueprintAcquisitionOwned')
                      : formatCount(edge.line.remainingQuantity)}
                  </span>
                  <span className="w-14 text-right font-semibold">
                    {edge.built ? null : (
                      <BuyAmount total={edge.line.lineCost} unpriced={edge.line.unpriced} />
                    )}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
        <div className="flex items-center justify-between gap-2 border-t border-line bg-panel-2 px-2 py-1 text-[0.6875rem] font-semibold">
          <Eyebrow as="span">{t('industry.layout.buyForJob')}</Eyebrow>
          <span className="tabular-nums">
            <BuyAmount total={job.buyTotal} unpriced={job.unpriced} />
          </span>
        </div>
      </li>
    );
  }

  return (
    <section aria-label={t('industry.layout.runTitle')} className="flex flex-col gap-3">
      <div className="relative">
        {(['before', 'after'] as const).map((side) =>
          edges[side] ? (
            <button
              key={side}
              type="button"
              tabIndex={-1}
              aria-hidden="true"
              aria-label={t(
                side === 'before' ? 'industry.layout.scrollBefore' : 'industry.layout.scrollAfter'
              )}
              onClick={() => pageScroll(side)}
              style={{ top: '0.25rem', transform: 'none' }}
              className={cx(
                tabChevronClassName,
                side === 'before' ? 'left-0.5' : 'right-0.5',
                focusRingClassName
              )}
            >
              {side === 'before' ? (
                <Icon.Back className="size-3.5" />
              ) : (
                <Icon.Descend className="size-3.5" />
              )}
            </button>
          ) : null
        )}
        <div
          ref={scrollerRef}
          className="@container overflow-x-auto overscroll-x-contain edge-fade-x"
        >
          <ol
            ref={boardRef}
            className="flex flex-col gap-6 @3xl:flex-row @3xl:items-start @3xl:gap-3"
          >
            {stages.map((stage) => (
              <li key={stage.stage} className="flex min-w-0 flex-col gap-1.5 @3xl:flex-[1_0_16rem]">
                <div className="flex items-baseline justify-between gap-2">
                  <Eyebrow as="h3">
                    {stage.method === 'manufacturing' || stage.method === 'reaction' ? (
                      <Pill activity={stage.method}>{stageLabel(stage)}</Pill>
                    ) : (
                      stageLabel(stage)
                    )}
                  </Eyebrow>
                  <span className="text-[0.6875rem] text-text-dim">
                    {t('industry.layout.jobs', { count: stage.jobs.length })}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <ProgressBar
                    decorative
                    label={stageLabel(stage)}
                    value={stage.seconds}
                    max={longest}
                    tone="neutral"
                    className="flex-1"
                  />
                  <span className="flex items-baseline gap-1.5 text-xs tabular-nums">
                    <span className="font-semibold">{shortTime(stage.seconds)}</span>
                    <span aria-hidden="true" className="text-text-faint">
                      ·
                    </span>
                    <span>
                      <BuyAmount total={stage.buyTotal} unpriced={stage.unpriced} />
                    </span>
                  </span>
                </div>
                <ul className="mt-1 flex flex-col gap-3">{stage.jobs.map(renderJob)}</ul>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
