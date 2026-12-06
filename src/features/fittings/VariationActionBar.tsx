import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui';
import { DialogFooter } from '@/components/ui/DialogFooter';
import { MIN_COMPARE } from '@/engine/fittings/variationTable';
import type { VariationView, VariationViewAction } from './variationView';

interface VariationActionBarProps {
  view: VariationView;
  dispatch: (action: VariationViewAction) => void;
  allTypeIds: readonly number[];
}

export function VariationActionBar({ view, dispatch, allTypeIds }: VariationActionBarProps) {
  const { t } = useTranslation();
  return (
    <DialogFooter>
      <Button variant="ghost" onClick={() => dispatch({ type: 'keepPicked', allTypeIds })}>
        {t('fittings.variations.keepTicked')}
      </Button>
      <Button
        variant="primary"
        disabled={view.picked.length < MIN_COMPARE}
        onClick={() => dispatch({ type: 'compare' })}
      >
        {t('fittings.variations.compareCount', { picked: view.picked.length })}
      </Button>
    </DialogFooter>
  );
}
