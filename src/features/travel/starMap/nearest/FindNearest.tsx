import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SecurityStatus } from '@/components/SecurityStatus';
import {
  IconButton,
  LoadFailedState,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Spinner,
} from '@/components/ui';
import { focusRingClassName, selectTriggerClassName } from '@/components/ui/controlStyles';
import { SelectChevron } from '@/components/ui/SelectChevron';
import { DividedList } from '@/components/ui/DividedList';
import * as Icon from '@/components/ui/icons';
import type { StarMapModel } from '@/engine/starMap/model';
import { useJumpBasis } from '@/features/route/jumpBasis';
import { cx } from '@/lib/cx';
import { useIsPhone } from '@/lib/useIsPhone';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import type { StationServiceKey } from '@/sde/marketTypes';
import { NEAREST_KINDS, STATION_SERVICES, loadNearest, type NearestKind } from './loadNearest';

export interface FindNearestProps {
  model: StarMapModel;
  selectedId: number | null;
  currentId: number | null;
  onPick: (systemId: number) => void;
}

export function FindNearest({ model, selectedId, currentId, onPick }: FindNearestProps) {
  const { t } = useTranslation();
  const isPhone = useIsPhone();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<NearestKind>('hub');
  const [service, setService] = useState<StationServiceKey>('clone');
  const label = t('travel.starMap.nearest.button');

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        {isPhone ? (
          <IconButton size="md" icon={<Icon.RetargetGroup />} label={label} />
        ) : (
          <button type="button" className={selectTriggerClassName('md')}>
            <span>{label}</span>
            <SelectChevron size="md" />
          </button>
        )}
      </PopoverTrigger>
      <PopoverContent
        aria-label={label}
        align="start"
        className="w-[min(22rem,calc(100vw-2rem))] space-y-3 p-3"
      >
        <div className="flex flex-wrap gap-2">
          <Select value={kind} onValueChange={(v) => setKind(v as NearestKind)}>
            <SelectTrigger
              aria-label={t('travel.starMap.nearest.kindLabel')}
              className="w-52 max-w-full"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {NEAREST_KINDS.map((k) => (
                <SelectItem key={k} value={k}>
                  {t(`travel.starMap.nearest.kind.${k}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {kind === 'station' && (
            <Select value={service} onValueChange={(v) => setService(v as StationServiceKey)}>
              <SelectTrigger aria-label={t('travel.starMap.nearest.serviceLabel')} className="w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STATION_SERVICES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {t(`travel.starMap.nearest.service.${s}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
        <NearestResults
          model={model}
          kind={kind}
          service={service}
          originId={selectedId ?? currentId}
          fromSelected={selectedId !== null}
          onPick={(id) => {
            onPick(id);
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

interface NearestResultsProps {
  model: StarMapModel;
  kind: NearestKind;
  service: StationServiceKey;
  originId: number | null;
  fromSelected: boolean;
  onPick: (systemId: number) => void;
}

function NearestResults({
  model,
  kind,
  service,
  originId,
  fromSelected,
  onPick,
}: NearestResultsProps) {
  const { t } = useTranslation();
  const basis = useJumpBasis();
  const { rules, network } = basis;
  const key =
    originId !== null && basis.hydrated ? `${kind}|${service}|${originId}|${basis.key}` : null;
  const loader = useCallback(
    () => loadNearest(kind, service, originId ?? 0, { rules, network }, model),
    [kind, service, originId, rules, network, model]
  );
  const results = useKeyedLoad(key, loader);
  const origin = originId === null ? undefined : model.byId.get(originId);

  if (!origin)
    return <p className="text-sm text-text-dim">{t('travel.starMap.nearest.noOrigin')}</p>;

  return (
    <>
      <p className="text-xs text-text-dim">
        {t(
          fromSelected
            ? 'travel.starMap.nearest.fromSelected'
            : 'travel.starMap.nearest.fromCurrent',
          {
            system: origin.name,
          }
        )}
        {kind === 'station' && ` ${t('travel.starMap.nearest.npcOnly')}`}
      </p>
      {results.status === 'failed' ? (
        <LoadFailedState title={t('travel.starMap.nearest.failed')} onRetry={results.retry} />
      ) : results.status !== 'ready' ? (
        <Spinner block="panel" label={t('travel.starMap.nearest.loading')} />
      ) : results.data.length === 0 ? (
        <p className="text-sm text-text-dim">{t('travel.starMap.nearest.none')}</p>
      ) : (
        <DividedList as="ul" surface="none" aria-label={t('travel.starMap.nearest.resultsLabel')}>
          {results.data.map((place) => (
            <li key={place.systemId}>
              <button
                type="button"
                onClick={() => onPick(place.systemId)}
                className={cx(
                  'flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-panel-2',
                  focusRingClassName
                )}
              >
                <span className="min-w-0">
                  <span className="text-accent">{place.name}</span>{' '}
                  <SecurityStatus security={model.byId.get(place.systemId)?.security ?? 0} />
                  {place.detail && (
                    <span className="block truncate text-xs text-text-dim">{place.detail}</span>
                  )}
                </span>
                <span className="ml-auto shrink-0 tabular-nums">
                  {place.jumps === 0
                    ? t('travel.starMap.nearest.here')
                    : t('travel.starMap.nearest.jumps', { count: place.jumps })}
                </span>
              </button>
            </li>
          ))}
        </DividedList>
      )}
    </>
  );
}
