import { useTranslation } from 'react-i18next';
import { GlyphMark } from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import type { DockPlace } from '@/engine/route/docks';

function Mark({ label, off }: { label: string; off: boolean }) {
  return (
    <GlyphMark
      icon={Icon.Dock}
      label={label}
      off={off}
      className={off ? 'text-text-faint' : 'text-text-dim'}
    />
  );
}

function usePlaceName() {
  const { t } = useTranslation();
  return (place: DockPlace) => {
    const name = place.name || t('travel.dock.unnamedStructure');
    if (place.kind === 'station') return name;
    return place.source === 'corp'
      ? t('travel.dock.corpStructure', { name })
      : t('travel.dock.seenStructure', { name });
  };
}

export function DockMark({
  docks,
  jumpLanding,
}: {
  docks: readonly DockPlace[] | null | undefined;
  jumpLanding: boolean;
}) {
  const { t } = useTranslation();
  const placeName = usePlaceName();
  if (!docks) return null;
  if (docks.length === 0) {
    return jumpLanding ? <Mark label={t('travel.dock.noneAtLanding')} off /> : null;
  }
  const label =
    docks.length === 1
      ? t('travel.dock.single', { name: placeName(docks[0]) })
      : t('travel.dock.many', { name: placeName(docks[0]), count: docks.length - 1 });
  return <Mark label={label} off={false} />;
}

export function DockCountMark({ count }: { count: number }) {
  const { t } = useTranslation();
  if (count === 0) return null;
  return <Mark label={t('travel.dock.folded', { count })} off={false} />;
}
