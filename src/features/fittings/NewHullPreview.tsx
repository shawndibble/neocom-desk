import { lazy, Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, TypeIcon } from '@/components/ui';
import type { HullEntry } from '@/engine/fittings/hullCatalogue';
import type { LoadedFitting } from '@/engine/fittings/load';
import { guarded } from '@/app/routeChunks';
import { HullFlyStatus } from './shipTree/HullFlyStatus';
import { useHullFlyMarks, type HullFlyMark } from './useHullFlyMarks';

const PopularFitsPanel = lazy(() =>
  guarded(() => import('./PopularFitsPanel')).then((m) => ({ default: m.PopularFitsPanel }))
);

interface NewHullPreviewProps {
  hull: HullEntry;
  characterId: number | null;
  onStart: () => void;
  onOpenPopular: (loaded: LoadedFitting) => void;
}

export function NewHullPreview({ characterId, ...props }: NewHullPreviewProps) {
  return characterId === null ? (
    <HullPreviewBody {...props} mark={undefined} />
  ) : (
    <MarkedHullPreview {...props} characterId={characterId} />
  );
}

function MarkedHullPreview({
  characterId,
  hull,
  ...props
}: Omit<NewHullPreviewProps, 'characterId'> & { characterId: number }) {
  return (
    <HullPreviewBody hull={hull} {...props} mark={useHullFlyMarks(characterId)?.(hull.typeId)} />
  );
}

function HullPreviewBody({
  hull,
  mark,
  onStart,
  onOpenPopular,
}: Omit<NewHullPreviewProps, 'characterId'> & { mark: HullFlyMark | undefined }) {
  const { t } = useTranslation();
  return (
    <div className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <TypeIcon typeId={hull.typeId} size={64} width={56} height={56} />
        <div className="min-w-0 flex-1 basis-40">
          <h3 className="text-base font-semibold">{hull.name}</h3>
          <p className="text-xs text-text-dim">{hull.group}</p>
          {mark && (
            <div className="mt-0.5 flex flex-wrap items-center gap-x-4 text-xs">
              <HullFlyStatus status={mark.status} />
            </div>
          )}
        </div>
        <Button variant="primary" className="max-md:w-full" onClick={onStart}>
          {t('fittings.start.startEmptyFit')}
        </Button>
      </div>
      <Suspense fallback={null}>
        <PopularFitsPanel
          key={hull.typeId}
          shipTypeId={hull.typeId}
          hullName={hull.name}
          capped={false}
          onOpen={onOpenPopular}
        />
      </Suspense>
    </div>
  );
}
