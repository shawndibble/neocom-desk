import { interactiveClassName } from '@/components/ui/controlStyles';
import { cx } from '@/lib/cx';

export const linkRowClassName = cx(
  'flex min-h-11 w-full items-center gap-3 px-1 text-sm text-text hover:bg-panel-2',
  interactiveClassName
);
