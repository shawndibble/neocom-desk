import { TypeIcon } from '@/components/ui';
import { ItemInfoLink } from '@/features/entities';

export function OreName({ typeId, name }: { typeId: number; name: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <TypeIcon typeId={typeId} size={32} className="h-5 w-5 shrink-0" />
      <ItemInfoLink typeId={typeId} itemName={name}>
        {name}
      </ItemInfoLink>
    </span>
  );
}
