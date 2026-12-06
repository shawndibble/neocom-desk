import type { ComponentType } from 'react';
import { cx } from '@/lib/cx';
import { GlyphSlash } from './GlyphSlash';
import { ICON_SIZE, type IconProps } from './icons';
import { Tooltip } from './Tooltip';

export function GlyphMark({
  icon: Glyph,
  label,
  off = false,
  className,
}: {
  icon: ComponentType<IconProps>;
  label: string;
  off?: boolean;
  className?: string;
}) {
  return (
    <Tooltip content={label} openOnTap>
      <span
        role="img"
        aria-label={label}
        className={cx('relative inline-flex shrink-0 align-middle', className)}
      >
        <Glyph size={ICON_SIZE.sm} />
        {off && <GlyphSlash />}
      </span>
    </Tooltip>
  );
}
