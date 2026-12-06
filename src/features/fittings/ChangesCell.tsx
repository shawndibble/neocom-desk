import type { SwapChange } from '@/engine/fittings/swapChanges';
import type { Translate } from '@/lib/translate';
import { swapChangeLabel } from './fittingVariationsCsv';

export function ChangesCell({ delta, t }: { delta: SwapChange[] | null; t: Translate }) {
  if (delta === null) return <span className="text-text-dim">{t('common.loading')}</span>;
  if (delta.length === 0)
    return <span className="text-text-dim">{t('fittings.variations.noChanges')}</span>;
  return (
    <div className="space-y-0.5">
      <p className="text-text-dim">
        {t('fittings.variations.changedCount', { count: delta.length })}
      </p>
      <div className="flex flex-wrap gap-x-2 gap-y-0.5">
        {delta.map((change) => (
          <span key={`${change.kind}:${change.change.key}`}>{swapChangeLabel(change, t)}</span>
        ))}
      </div>
    </div>
  );
}
