import type { ReactNode } from 'react';
import { Eyebrow } from '@/components/ui/Eyebrow';

export function InfoSection({
  title,
  meta,
  children,
}: {
  title: string;
  meta?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="border-t border-line pt-3">
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <Eyebrow as="h3">{title}</Eyebrow>
        {meta && <span className="text-xs text-text-dim">{meta}</span>}
      </div>
      {children}
    </section>
  );
}
