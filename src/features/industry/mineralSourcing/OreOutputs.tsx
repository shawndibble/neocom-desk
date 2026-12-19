import { formatCount } from '@/lib/formatCount';

export function OreOutputs({
  outputs,
  name,
}: {
  outputs: Readonly<Record<number, number>>;
  name: (typeId: number) => string;
}) {
  return (
    <span className="flex flex-wrap gap-1">
      {Object.entries(outputs).map(([id, quantity]) => (
        <span key={id} className="whitespace-nowrap rounded-xs bg-panel-2 px-1.5 text-xs">
          <span className="text-text-dim">{name(Number(id))}</span>{' '}
          <span className="tabular-nums">{formatCount(quantity)}</span>
        </span>
      ))}
    </span>
  );
}
