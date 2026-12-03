import { useCallback, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { InfoTooltip } from '@/components/ui';
import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import { HintText } from '@/components/ui/HintText';
import { romanLevel } from '@/engine/projection';
import { loadTypeName } from '@/features/character/typeNames';
import { idSetKey } from '@/lib/idSetKey';
import { formatIsk } from '@/lib/isk';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { formatPercent } from './format';
import type { InventionQuoteResult } from './inventionSources';

interface AcquisitionInventionFactsProps {
  result: InventionQuoteResult;
  t1BlueprintName: string;
}

function useTypeNames(ids: readonly number[]): ReadonlyMap<number, string | null> {
  const key = idSetKey(ids);
  const loader = useCallback(async () => {
    const entries = await Promise.all(
      (key === '' ? [] : key.split(',').map(Number)).map(
        async (id) => [id, await loadTypeName(id).catch(() => null)] as const
      )
    );
    return new Map(entries);
  }, [key]);
  return useKeyedLoad(key, loader).data ?? new Map();
}

export function AcquisitionInventionFacts({
  result,
  t1BlueprintName,
}: AcquisitionInventionFactsProps) {
  const { t } = useTranslation();
  const { quote, recipe } = result;
  const datacoreNames = useTypeNames(recipe.datacores.map((d) => d.typeID));
  const skills = [
    ...recipe.scienceSkills.map((skill, i) => ({ ...skill, level: result.skills.science[i] })),
    ...(recipe.encryptionSkill
      ? [{ ...recipe.encryptionSkill, level: result.skills.encryption }]
      : []),
  ]
    .map((skill) =>
      t('industry.bpAcqInventSkillLevel', { name: skill.name, level: romanLevel(skill.level ?? 0) })
    )
    .join(', ');
  const fact = (label: string, value: ReactNode) => (
    <>
      <dt className="text-text-dim">{label}</dt>
      <dd className="min-w-0 break-words tabular-nums">{value}</dd>
    </>
  );
  return (
    <section className="flex flex-col gap-2 border-t border-line pt-3">
      <h3 className={eyebrowClassName}>{t('industry.bpAcqInventHeading')}</h3>
      <p className="text-text-dim">
        {t('industry.bpAcqInventHint', { blueprint: t1BlueprintName })}
      </p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
        {fact(
          t('industry.bpAcqInventDatacores'),
          <ul className="flex flex-col">
            {quote.datacores.map((d) => {
              const name = datacoreNames.get(d.typeID) ?? `#${d.typeID}`;
              return (
                <li key={d.typeID}>
                  {d.unitPrice === null || d.lineCost === null
                    ? t('industry.bpAcqInventDatacoreUnpriced', { name, quantity: d.quantity })
                    : t('industry.bpAcqInventDatacoreLine', {
                        name,
                        quantity: d.quantity,
                        price: formatIsk(d.unitPrice),
                        total: formatIsk(d.lineCost),
                      })}
                </li>
              );
            })}
          </ul>
        )}
        {fact(
          t('industry.bpAcqInventCopyJob'),
          quote.copyJobFee === null
            ? t('industry.bpAcqInventNoOriginal', { blueprint: t1BlueprintName })
            : t('industry.bpAcqInventCopyJobValue', {
                isk: formatIsk(quote.copyJobFee),
                blueprint: t1BlueprintName,
              })
        )}
        {fact(
          t('industry.bpAcqInventFee'),
          t('industry.bpAcqIsk', { isk: formatIsk(quote.inventionJobFee) })
        )}
        {fact(
          t('industry.bpAcqInventChance'),
          <>
            {formatPercent(quote.chance * 100)}{' '}
            <HintText content={skills}>{t('industry.bpAcqInventFromSkills')}</HintText>
          </>
        )}
        {fact(
          t('industry.bpAcqInventAttempt'),
          <span className="inline-flex items-center gap-1.5">
            {quote.attemptCost === null
              ? t('industry.bpAcqInventUnpriced')
              : t('industry.bpAcqInventAttemptValue', { isk: formatIsk(quote.attemptCost) })}
            <InfoTooltip
              label={t('industry.bpAcqInventCostLabel')}
              content={t('industry.bpAcqInventCostTip')}
            />
          </span>
        )}
      </dl>
      <p className="text-text-dim">{t('industry.bpAcqInventFeesNote')}</p>
    </section>
  );
}
