import { Well } from '@/components/ui/Well';

export interface StatCallout {
  label: string;
  value: string | number;
  note?: string;
}

export function StatCallouts({ items }: { items: readonly StatCallout[] }) {
  return (
    <dl className="grid grid-cols-2 gap-2 lg:grid-cols-4">
      {items.map((item) => (
        <Well key={item.label} size="flat">
          <dt className="text-xs text-text-dim">{item.label}</dt>
          <dd className="text-xl font-semibold tabular-nums">{item.value}</dd>
          {item.note && <dd className="text-xs text-text-dim">{item.note}</dd>}
        </Well>
      ))}
    </dl>
  );
}
