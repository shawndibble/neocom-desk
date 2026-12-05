import { cx } from '@/lib/cx';
import {
  focusRingInsetClassName,
  grabberClassName,
  resizeHandleTouchClassName,
} from './controlStyles';
import type { DrawerResize } from './useDrawerResize';

interface DrawerResizeHandleProps {
  resize: DrawerResize;
  label: string;
  className?: string;
}

export function DrawerResizeHandle({ resize, label, className }: DrawerResizeHandleProps) {
  return (
    <div
      role="separator"
      aria-orientation="horizontal"
      aria-label={label}
      aria-valuenow={resize.height}
      aria-valuemin={resize.min}
      aria-valuemax={resize.max}
      tabIndex={0}
      {...resize.dragProps}
      onKeyDown={resize.onKeyDown}
      className={cx(
        'flex h-6 shrink-0 cursor-row-resize touch-none items-center justify-center hover:bg-panel-2',
        focusRingInsetClassName,
        resizeHandleTouchClassName,
        className
      )}
    >
      <span aria-hidden="true" className={grabberClassName} />
    </div>
  );
}
