import { useTranslation } from 'react-i18next';
import { EditableValue, TextInput } from '@/components/ui';
import { useInPlaceEdit } from '@/lib/useInPlaceEdit';
import { parseSlotCount } from './haulingSlotLimit';

export function HaulingSlotCountEdit({
  value,
  onCommit,
}: {
  value: number;
  onCommit: (slots: number) => void;
}) {
  const { t } = useTranslation();
  const label = t('market.hauling.slotsEdit');
  const { editing, start, triggerRef, inputProps } = useInPlaceEdit({
    initial: () => String(value),
    onCommit: (draft) => {
      const typed = parseSlotCount(draft);
      if (typed !== null && typed !== value) onCommit(typed);
    },
  });
  if (editing) {
    return (
      <TextInput
        size="sm"
        inputMode="numeric"
        aria-label={label}
        className="w-16 text-right"
        onFocus={(e) => e.currentTarget.select()}
        {...inputProps}
      />
    );
  }
  return (
    <EditableValue ref={triggerRef} label={label} onEdit={() => start()}>
      {value}
    </EditableValue>
  );
}
