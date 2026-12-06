import type { ReactNode } from 'react';
import { EditableValue } from '@/components/ui';
import { whenFocusLeaves } from './focusLeaves';
import type { EditedCell } from './useEditedCell';

interface EditableCellProps {
  id: number;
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
