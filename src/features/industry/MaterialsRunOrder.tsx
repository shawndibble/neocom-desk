import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { IskAmount } from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { cx } from '@/lib/cx';
import { formatCountdown } from '@/lib/duration';
import { formatCount } from '@/lib/formatCount';
import { formatIskCompact } from '@/lib/isk';
import { ItemInfoLink } from '@/features/entities';
import { AdviceText, BuildJobMeta, YourChoice } from './BuildJobMeta';
import { ROOT, runStages, type RunJob, type RunStage } from './materialsGraph';
import type { MaterialsLayoutKit } from './materialsLayoutKit';
import { BUILD_GLYPH } from './makeOrBuyText';
import { SwapButton } from './SwapButton';
import { buildRecipe } from './subBuildPlan';

function shortTime(seconds: number): string {
  return formatCountdown(seconds).replace(/ 0[hm]$/, '');
}

const STAGE_TONE = {
  reaction: { text: 'text-activity-reaction', bar: 'bg-activity-reaction' },
  manufacturing: { text: 'text-activity-manufacturing', bar: 'bg-activity-manufacturing' },
  planetary: { text: 'text-accent', bar: 'bg-accent' },
  mixed: { text: 'text-text-dim', bar: 'bg-line-bright' },
  none: { text: 'text-text-dim', bar: 'bg-line-bright' },
} as const;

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
  const buyTotal = stages.reduce((sum, stage) => sum + stage.buyTotal, 0);

  function activityLabel(stage: RunStage): string {
    return t(`industry.layout.activity.${stage.method ?? 'none'}`);
  }

  function renderJob(job: RunJob, stage: RunStage) {
    const rootJob = job.typeID === ROOT;
    const name = rootJob ? root.name : kit.nameFor(job.typeID);
    const typeID = rootJob ? root.typeID : job.typeID;
    const method = rootJob ? root.method : (job.method ?? 'manufacturing');
    const Glyph = BUILD_GLYPH[method];
    const flat = rootJob ? undefined : kit.rowFor(job.typeID);
    const recipe = job.node ? buildRecipe(job.node.row) : null;
    return (
      <li key={job.typeID} className="border-b border-line last:border-b-0">
        <div className="flex items-start justify-between gap-2 px-2 py-1.5">
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="flex min-w-0 items-center gap-1.5 text-sm font-semibold">
              <Glyph
                size={Icon.ICON_SIZE.sm}
                aria-hidden="true"
                className={cx('shrink-0', STAGE_TONE[stage.method ?? 'none'].text)}
              />
              <ItemInfoLink typeId={typeID}>{name}</ItemInfoLink>
            </span>
            {recipe ? (
              <BuildJobMeta
                recipe={recipe}
                advice={kit.advice(job.typeID)}
                chosen={false}
                name={name}
                onShowRecipe={kit.showRecipe ? () => kit.showRecipe?.(job.typeID) : undefined}
              />
            ) : (
              <span className="text-[0.6875rem] text-text-dim">
                {t('industry.layout.runs', {
                  count: root.runs,
                  formatted: formatCount(root.runs),
                })}
              </span>
            )}
            {flat && kit.canToggle(job.typeID) && (
              <span className="flex flex-wrap items-center gap-x-2">
                <SwapButton
                  material={flat}
                  name={name}
                  kind="buy"
                  advice={kit.advice(job.typeID)}
                  onClick={() => kit.toggle(flat)}
                />
                {kit.chosen(job.typeID) && <YourChoice />}
              </span>
            )}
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
            const inputRow = kit.rowFor(id);
            const buildable = !edge.built && !blueprint && kit.canToggle(id) && inputRow;
            const lockedBuy = !edge.built && !blueprint && kit.locked(id);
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
                  {buildable && (
                    <span className="flex flex-wrap items-center gap-x-2">
                      <AdviceText advice={kit.advice(id)} built={false} />
                      <SwapButton
                        material={inputRow}
                        name={inputName}
                        kind="build"
                        advice={kit.advice(id)}
                        onClick={() => kit.toggle(inputRow)}
                      />
                      {kit.chosen(id) && <YourChoice />}
                    </span>
                  )}
                  {lockedBuy && (
                    <span className="text-[0.6875rem] text-text-dim">
                      {t('industry.layout.reactionsOff')}
                    </span>
                  )}
                </span>
                <span className="flex shrink-0 items-baseline gap-3 tabular-nums">
                  <span>
                    {blueprint && edge.line.remainingQuantity === 0
                      ? t('industry.blueprintAcquisitionOwned')
                      : formatCount(edge.line.remainingQuantity)}
                  </span>
                  <span className="w-14 text-right font-semibold">
                    {edge.built ? null : <IskAmount value={edge.line.lineCost} decimals={0} />}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
        <div className="flex items-center justify-between gap-2 border-t border-line bg-panel-2 px-2 py-1 text-[0.6875rem] font-semibold tracking-widest uppercase">
          <span>{t('industry.layout.buyForJob')}</span>
          <span className="tabular-nums normal-case">
            {job.buyTotal === 0 ? (
              t('industry.layout.nothing')
            ) : (
              <IskAmount value={job.buyTotal} decimals={0} />
            )}
          </span>
        </div>
      </li>
    );
  }

  return (
    <section aria-label={t('industry.layout.runTitle')} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b border-line px-2 pb-2 text-[0.6875rem] text-text-dim">
        <p className="flex flex-wrap items-baseline gap-x-2">
          <span className="font-semibold tracking-widest uppercase">
            {t('industry.layout.runTitle')}
          </span>
          <span className="text-xs text-text">
            {stages.map((stage) => shortTime(stage.seconds)).join(' → ')}
          </span>
        </p>
        <p>{t('industry.layout.runNote')}</p>
      </div>
      <div className="@container">
        <ol className="grid grid-cols-1 items-start gap-3 @3xl:grid-cols-2 @5xl:grid-cols-3 @6xl:grid-cols-4">
          {stages.map((stage) => (
            <li key={stage.stage} className="flex min-w-0 flex-col gap-1.5">
              <div className="flex items-baseline justify-between gap-2">
                <h3
                  className={cx(
                    'text-[0.6875rem] font-semibold tracking-widest uppercase',
                    STAGE_TONE[stage.method ?? 'none'].text
                  )}
                >
                  {t('industry.layout.stage', {
                    stage: stage.stage,
                    activity: activityLabel(stage),
                  })}
                </h3>
                <span className="text-[0.6875rem] text-text-dim">
                  {t('industry.layout.jobs', { count: stage.jobs.length })}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="block h-1.5 flex-1 overflow-hidden rounded-xs bg-line"
                >
                  <span
                    className={cx('block h-full', STAGE_TONE[stage.method ?? 'none'].bar)}
                    style={{ width: `${(stage.seconds / longest) * 100}%` }}
                  />
                </span>
                <span className="text-xs font-semibold tabular-nums">
                  {shortTime(stage.seconds)}
                </span>
              </div>
              <p className="flex items-baseline justify-between gap-2 text-[0.6875rem] text-text-dim">
                <span>
                  {t(
                    stage.stage === 1
                      ? 'industry.layout.stageFromBuys'
                      : 'industry.layout.stageFromEarlier'
                  )}
                </span>
                <span>
                  {t('industry.layout.buyStage')}{' '}
                  <span className="font-semibold text-text tabular-nums">
                    {stage.buyTotal === 0 ? (
                      t('industry.layout.nothing')
                    ) : (
                      <IskAmount value={stage.buyTotal} decimals={0} />
                    )}
                  </span>
                </span>
              </p>
              <ul className="border border-line bg-panel">
                {stage.jobs.map((job) => renderJob(job, stage))}
              </ul>
            </li>
          ))}
        </ol>
      </div>
      <p className="border-t border-line px-2 pt-2 text-[0.6875rem] text-text-dim">
        {t('industry.layout.runFootnote', { amount: formatIskCompact(buyTotal) })}
      </p>
    </section>
  );
}
