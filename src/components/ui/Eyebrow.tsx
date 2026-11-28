import type { ElementType, ReactNode } from 'react';
import { cx } from '@/lib/cx';
import { eyebrowClassName } from './eyebrowClassName';

interface EyebrowProps {
  children: ReactNode;
  as?: ElementType;
  className?: string;
  id?: string;
}

export function Eyebrow({ children, as: Tag = 'p', className, id }: EyebrowProps) {
  return (
    <Tag id={id} className={cx(eyebrowClassName, className)}>
      {children}
    </Tag>
  );
}
