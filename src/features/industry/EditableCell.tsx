import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { EditableValue, IconButton } from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { formatCount } from '@/lib/formatCount';
import { maskIsk, roundIsk } from '@/lib/isk';
import { unmaskCount, unmaskNumber } from '@/lib/numberMask';
import { whenFocusLeaves } from './focusLeaves';
import { SourcingInput } from './SourcingInput';
import type { EditedCell, EditId } from './useEditedCell';

interface EditableCellProps {
  id: EditId;
  cell: EditedCell;
  label: string;
  className?: string;
  children: ReactNode;
  field: (seed: string | undefined, onSettle: () => void) => ReactNode;
}

export function EditableCell({ id, cell, label, className, children, field }: EditableCellProps) {
  if (cell.editing === id) {
    return (
      <span onBlur={whenFocusLeaves(() => cell.edit(null))}>
        {field(cell.seed, cell.settle(id))}
      </span>
    );
  }
  return (
    <EditableValue
      focusOnMount={cell.refocusing(id)}
      onFocused={cell.clearRefocus}
      label={label}
      onEdit={(seed) => cell.edit(id, seed)}
      className={className}
    >
      {children}
    </EditableValue>
  );
}

interface HaveInputProps {
  name: string;
  owned: number | undefined;
  widthClassName?: string;
  autoFocus?: boolean;
  seed?: string;
  onSettle?: () => void;
  onCommit: (ownedQuantity: number | undefined) => void;
}

export function HaveInput({
  name,
  owned,
  widthClassName = 'w-20',
  autoFocus = false,
  seed,
  onSettle,
  onCommit,
}: HaveInputProps) {
  const { t } = useTranslation();
  return (
    <SourcingInput
      value={owned}
      label={t('industry.errands.haveFor', { material: name })}
      inputMode="numeric"
      widthClassName={widthClassName}
      autoFocus={autoFocus}
      seed={seed}
      onSettle={onSettle}
      placeholder="0"
      mine={owned !== undefined && owned > 0}
      parse={unmaskCount}
      onCommit={onCommit}
    />
  );
}

interface HaveCellProps {
  id: EditId;
  name: string;
  owned: number | undefined;
  cell: EditedCell;
  hint: ReactNode;
  onCommit: (ownedQuantity: number | undefined) => void;
}

export function HaveCell({ id, name, owned, cell, hint, onCommit }: HaveCellProps) {
  const { t } = useTranslation();
  return (
    <span className="inline-flex flex-col items-start gap-0.5 sm:flex sm:items-end">
      <EditableCell
        id={id}
        cell={cell}
        label={t('industry.errands.editHaveFor', { material: name })}
        className={owned !== undefined && owned > 0 ? 'text-accent' : 'text-text-dim'}
        field={(seed, onSettle) => (
          <HaveInput
            name={name}
            owned={owned}
            autoFocus
            seed={seed}
            onSettle={onSettle}
            onCommit={onCommit}
          />
        )}
      >
        {formatCount(owned ?? 0)}
      </EditableCell>
      {hint}
    </span>
  );
}

interface PriceCellProps {
  id: EditId;
  name: string;
  cell: EditedCell;
  shown: number | null;
  editValue: number | null;
  overridden: boolean;
  className: string;
  autoFocus?: boolean;
  onCommit: (overridePrice: number | undefined) => void;
}

export function PriceCell({
  id,
  name,
  cell,
  shown,
  editValue,
  overridden,
  className,
  autoFocus = false,
  onCommit,
}: PriceCellProps) {
  const { t } = useTranslation();
  const input = (focus: boolean, seed?: string, onSettle?: () => void) => (
    <SourcingInput
      value={editValue === null ? undefined : roundIsk(editValue)}
      label={t('industry.priceFor', { material: name })}
      inputMode="decimal"
      widthClassName="w-24"
      mine={overridden}
      autoFocus={focus}
      seed={seed}
      onSettle={onSettle}
      parse={unmaskNumber}
      onCommit={onCommit}
    />
  );
  if (shown !== null) {
    return (
      <EditableCell
        id={id}
        cell={cell}
        label={t('industry.editPriceFor', { material: name })}
        className={className}
        field={(seed, onSettle) => input(true, seed, onSettle)}
      >
        {maskIsk(shown)}
      </EditableCell>
    );
  }
  return cell.editing === id ? input(true, cell.seed, cell.settle(id)) : input(autoFocus);
}

export function PriceResetButton({ name, onReset }: { name: string; onReset: () => void }) {
  const { t } = useTranslation();
  return (
    <IconButton
      size="sm"
      variant="plain"
      icon={<Icon.Revert size={Icon.ICON_SIZE.sm} />}
      label={t('industry.resetPriceFor', { material: name })}
      onClick={onReset}
    />
  );
}
