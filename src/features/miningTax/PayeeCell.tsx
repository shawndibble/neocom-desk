import { HintText } from '@/components/ui/HintText';

interface PayeeCellProps {
  name: string;
  label: string | undefined;
  isPhone: boolean;
}

export function PayeeCell({ name, label, isPhone }: PayeeCellProps) {
  if (isPhone) {
    return (
      <>
        {name}
        {label && <span className="text-text-dim"> · {label}</span>}
      </>
    );
  }
  return (
    <span className="block overflow-hidden">
      <span className="-ml-3 flex flex-wrap">
        <span className="max-w-full min-w-0 truncate pl-3">
          <HintText content={name} desktopOnly onlyWhenTruncated>
            {name}
          </HintText>
        </span>
        {label && (
          <span className="relative max-w-full min-w-0 truncate pl-3 text-text-dim">
            <span aria-hidden="true" className="absolute left-1">
              ·
            </span>
            <span className="sr-only"> · </span>
            <HintText content={label} desktopOnly onlyWhenTruncated>
              {label}
            </HintText>
          </span>
        )}
      </span>
    </span>
  );
}
