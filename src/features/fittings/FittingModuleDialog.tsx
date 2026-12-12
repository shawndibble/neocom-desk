import { useMemo, type ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { Disclosure, Modal } from '@/components/ui';
import type { FittingSlotKind } from '@/engine/fittings/types';
import { FittingAffectedByPanel } from '@/features/fittings/FittingAffectedByPanel';
import { ModuleRow } from '@/features/fittings/FittingModuleRow';
import { FittingMutationPanel } from '@/features/fittings/FittingMutationPanel';
import { FittingVariationCompare } from '@/features/fittings/FittingVariationCompare';
import { FittingVariationsPanel } from '@/features/fittings/FittingVariationsPanel';
import { catalogueTypeName } from '@/features/fittings/useFittingCatalogue';
import { VariationActionBar } from '@/features/fittings/VariationActionBar';
import { useVariationView } from '@/features/fittings/variationView';

type RowProps = ComponentProps<typeof ModuleRow>;

interface FittingModuleDialogProps {
  module: RowProps['module'] | null;
  moduleIndex: number;
  fallbackSlot: FittingSlotKind;
  onClose: () => void;
  placement: ComponentProps<typeof Modal>['placement'];
  result: RowProps['result'];
  cantUse: boolean;
  fitting: RowProps['fitting'];
  catalogue: RowProps['catalogue'];
  context: RowProps['context'];
  edit: RowProps['edit'];
  variationRows: ComponentProps<typeof FittingVariationsPanel>['rows'];
  onSwapVariation: (typeId: number) => void;
  onRetryVariations: () => void;
  variationsOpen: boolean;
  onToggleVariations: () => void;
  mutationOpen: boolean;
  onToggleMutation: () => void;
  canMutate: boolean;
  affectedOpen: boolean;
  onToggleAffected: () => void;
  explainModule: ComponentProps<typeof FittingAffectedByPanel>['explain'];
  typeName: (typeId: number) => string;
  characterId: ComponentProps<typeof FittingMutationPanel>['characterId'];
  variants: ComponentProps<typeof FittingMutationPanel>['variants'];
}

export function FittingModuleDialog(props: FittingModuleDialogProps) {
  const { t } = useTranslation();
  const { module, moduleIndex, catalogue, edit } = props;
  const rowIds = props.variationRows.map((row) => row.typeId).join(',');
  const { view, dispatch } = useVariationView(`${module?.typeId ?? 'none'}:${rowIds}`);
  const pickedRows = useMemo(() => {
    const byTypeId = new Map(props.variationRows.map((row) => [row.typeId, row]));
    return view.picked.flatMap((typeId) => byTypeId.get(typeId) ?? []);
  }, [view.picked, props.variationRows]);
  return (
    <Modal
      open={module !== null}
      onClose={props.onClose}
      title={
        module
          ? catalogueTypeName(catalogue, module.typeId)
          : t(`fittings.list.rack.${props.fallbackSlot}`)
      }
      placement={props.placement}
      footer={
        module && props.variationsOpen && !view.comparing && view.picked.length > 0 ? (
          <VariationActionBar
            view={view}
            dispatch={dispatch}
            allTypeIds={props.variationRows.map((row) => row.typeId)}
          />
        ) : undefined
      }
    >
      {module && (
        <div className="space-y-3">
          <ModuleRow
            module={module}
            result={props.result}
            cantUse={props.cantUse}
            fitting={props.fitting}
            catalogue={catalogue}
            context={props.context}
            edit={edit}
          />
          <Disclosure
            label={t('fittings.variations.swapTitle')}
            trailing={
              props.variationRows.length > 0 ? String(props.variationRows.length) : undefined
            }
            expanded={props.variationsOpen}
            onToggle={props.onToggleVariations}
            className="rounded-xs border border-line"
          >
            <div className="p-2">
              {view.comparing ? (
                <FittingVariationCompare
                  fittedTypeId={module.typeId}
                  fittedName={catalogueTypeName(catalogue, module.typeId)}
                  rows={pickedRows}
                  dispatch={dispatch}
                  onSwap={props.onSwapVariation}
                />
              ) : (
                <FittingVariationsPanel
                  fittedTypeId={module.typeId}
                  fittedName={catalogueTypeName(catalogue, module.typeId)}
                  rows={props.variationRows}
                  onSelect={props.onSwapVariation}
                  onRetry={props.onRetryVariations}
                  view={view}
                  dispatch={dispatch}
                />
              )}
            </div>
          </Disclosure>
          {props.canMutate && (
            <Disclosure
              label={t('fittings.mutation.title')}
              expanded={props.mutationOpen}
              onToggle={props.onToggleMutation}
              className="rounded-xs border border-line"
            >
              <div className="p-2">
                <FittingMutationPanel
                  module={module}
                  catalogue={catalogue}
                  edit={edit}
                  characterId={props.characterId}
                  variants={props.variants}
                />
              </div>
            </Disclosure>
          )}
          <Disclosure
            label={t('fittings.affectedBy.title')}
            expanded={props.affectedOpen}
            onToggle={props.onToggleAffected}
            className="rounded-xs border border-line"
          >
            <div className="p-2">
              {props.affectedOpen && (
                <FittingAffectedByPanel
                  explain={props.explainModule}
                  moduleIndex={moduleIndex}
                  typeName={props.typeName}
                />
              )}
            </div>
          </Disclosure>
        </div>
      )}
    </Modal>
  );
}
