import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui';
import { tappableRowClassName } from '@/components/ui/controlStyles';
import { Pill } from '@/components/ui/Pill';

const PICK_TAG_CLASS = `justify-center ${tappableRowClassName}`;

interface PickCellProps {
  using: boolean;
  auto: boolean;
  pickable?: boolean;
  useLabel: string;
  onPick: () => void;
  leading?: ReactNode;
}

export function PickCell({
  using,
  auto,
  pickable = true,
  useLabel,
  onPick,
  leading,
}: PickCellProps) {
  const { t } = useTranslation();
  if (using) {
    return (
      <Pill tone="accent" className={PICK_TAG_CLASS}>
        {t('industry.bpAcqUsingTag')}
      </Pill>
    );
  }
  return (
    <span className="inline-flex items-center justify-end gap-1.5">
      {leading}
      {auto && (
        <Pill tone="accent" outlined className={PICK_TAG_CLASS}>
          {t('industry.bpAcqAutoTag')}
        </Pill>
      )}
      {pickable && !auto && (
        <Button size="sm" variant="ghost" aria-label={useLabel} onClick={onPick}>
          {t('industry.bpAcqUse')}
        </Button>
      )}
    </span>
  );
}

export function PickTag({ using, auto }: { using: boolean; auto: boolean }) {
  const { t } = useTranslation();
  if (!using && !auto) return null;
  return (
    <Pill tone="accent" outlined={!using}>
      {using ? t('industry.bpAcqUsingTag') : t('industry.bpAcqAutoTag')}
    </Pill>
  );
}
