import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EditableValue, TextInput } from '@/components/ui';
import { isEnterCommit } from '@/lib/isEnterCommit';

export function HaulingSlotLimit({
  value,
  onCommit,
}: {
  value: number;
  onCommit: (slots: number) => void;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<string | null>(null);
  const [refocus, setRefocus] = useState(false);
  const closed = useRef(true);
  const seeded = useRef(false);

  function close(save: boolean, focusBack: boolean) {
    if (closed.current) return;
    closed.current = true;
    const typed = Number((draft ?? '').replace(/[\s,]/g, ''));
    if (save && draft?.trim() && Number.isInteger(typed) && typed >= 0 && typed !== value) {
      onCommit(typed);
    }
    setDraft(null);
    setRefocus(focusBack);
  }

  if (draft !== null) {
    return (
      <TextInput
        size="sm"
        inputMode="numeric"
        autoFocus
        aria-label={t('market.hauling.slotsEdit')}
        className="w-16 text-right"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onFocus={(e) => {
          const field = e.currentTarget;
          if (seeded.current) field.setSelectionRange(field.value.length, field.value.length);
          else field.select();
        }}
        onBlur={() => close(true, false)}
        onKeyDown={(e) => {
          if (isEnterCommit(e)) {
            e.preventDefault();
            close(true, true);
          }
          if (e.key === 'Escape') {
            e.stopPropagation();
            close(false, true);
          }
        }}
      />
    );
  }
  return (
    <EditableValue
      label={t('market.hauling.slotsEdit')}
      focusOnMount={refocus}
      onFocused={() => setRefocus(false)}
      onEdit={(seed) => {
        closed.current = false;
        const digit = seed !== undefined && /^\d$/.test(seed);
        seeded.current = digit;
        setDraft(digit ? seed : String(value));
      }}
    >
      {value}
    </EditableValue>
  );
}
