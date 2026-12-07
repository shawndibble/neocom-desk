import { focusRingInsetClassName, rowInteractiveClassName } from '@/components/ui/controlStyles';
import { cx } from '@/lib/cx';

export function videoRowClassName(isSelected: boolean): string {
  return cx(
    'w-full border-l-2 text-left',
    isSelected ? 'border-accent bg-panel-2' : cx('border-transparent', rowInteractiveClassName),
    focusRingInsetClassName
  );
}
