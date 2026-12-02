import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  DataAgeBadge,
  LoadFailedState,
  PageHeader,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Spinner,
  TabPanel,
} from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { useIsDesktop } from '@/lib/useIsDesktop';
import { useIsPhone } from '@/lib/useIsPhone';
import { enumParam, optionalIdParam } from '@/lib/urlState';
import { useUrlParams } from '@/lib/useUrlState';
import type { TravelTabProps } from '../travelTab';
import { useTripParams, useTripRoute } from '../useTripRoute';
import { LayerFeed, type FedLayer } from './layers/LayerFeed';
import { PLAIN_LAYER } from './layers/plain';
import { DEFAULT_LAYER_ID, LAYER_IDS, MAP_LAYERS, layerById } from './layers/registry';
import type { LayerData } from './layers/types';
import { MapLegend } from './MapLegend';
import { MapSearch } from './MapSearch';
import { FindNearest } from './nearest/FindNearest';
import { SystemDrawer, SystemSlideOver } from './panel/SystemPanel';
import { StarMap } from './StarMap';
import type { MapTrip } from './starMapContext';
import { useStarMapModel } from './useStarMapModel';

const MAP_PARAMS = {
  colorBy: enumParam(LAYER_IDS, DEFAULT_LAYER_ID),
  system: optionalIdParam(),
};

const LOADING: LayerData<unknown> = { values: new Map(), fetchedAt: null, status: 'loading' };

export function StarMapTab({ tabBar, tabsId }: TravelTabProps) {
  const { t } = useTranslation();
  const [params, setParams] = useUrlParams(MAP_PARAMS);
  const model = useStarMapModel();
  const isDesktop = useIsDesktop();
  const isPhone = useIsPhone();
  const { current, ...tripParams } = useTripParams();
  const { state: tripState } = useTripRoute(tripParams);
  const { params: tripLink, setParams: setTrip, fromId, stopRefs, stopsKey, stops } = tripParams;
  const trip = useMemo<MapTrip>(
    () => ({
      params: tripLink,
      setParams: setTrip,
      fromId,
      stopRefs,
      stopsKey,
      stops,
      state: tripState,
    }),
    [tripLink, setTrip, fromId, stopRefs, stopsKey, stops, tripState]
  );
  const layer = layerById(params.colorBy);
  const [fed, setFed] = useState<FedLayer | null>(null);
  const data = fed?.id === layer.id ? fed.data : LOADING;
  const shownLayer = data.status === 'ready' ? layer : PLAIN_LAYER;
  const map = model.status === 'ready' ? model.data : null;
  const selected = map && params.system !== null ? (map.byId.get(params.system) ?? null) : null;
  const select = useCallback((id: number | null) => setParams({ system: id }), [setParams]);
  const close = () => select(null);
  const [fitRequest, setFitRequest] = useState<{ ids: readonly number[] } | null>(null);
  const pickRegion = (regionId: number) => {
    select(null);
    setFitRequest({
      ids: map?.systems.filter((s) => s.regionId === regionId).map((s) => s.id) ?? [],
    });
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('travel.title')}
        meta={data.fetchedAt && <DataAgeBadge date={data.fetchedAt} />}
      />
      {tabBar}
      <TabPanel tabsId={tabsId} tabId="map" className="space-y-2">
        <LayerFeed key={layer.id} layer={layer} onData={setFed} />
        <div className="flex flex-wrap items-center gap-2">
          {map && (
            <MapSearch
              model={map}
              onPickSystem={select}
              onPickRegion={pickRegion}
              className="w-full sm:w-64"
            />
          )}
          <label className="flex min-w-0 items-center gap-2 text-sm text-text-dim">
            <span className="shrink-0">{t('travel.starMap.colorBy')}</span>
            <Select value={layer.id} onValueChange={(id) => setParams({ colorBy: id })}>
              <SelectTrigger aria-label={t('travel.starMap.colorBy')} className="w-36 sm:w-48">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MAP_LAYERS.map((l) => (
                  <SelectItem key={l.id} value={l.id}>
                    {t(l.labelKey)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>
          {map && (
            <FindNearest
              model={map}
              selectedId={selected?.id ?? null}
              currentId={current.systemId}
              onPick={select}
            />
          )}
          {data.status === 'failed' && (
            <span className="flex items-center gap-2 text-sm text-warning">
              {t('travel.starMap.layerFailed')}
              {data.retry && (
                <Button size="sm" onClick={data.retry}>
                  {t('common.retry')}
                </Button>
              )}
            </span>
          )}
        </div>
        {model.status === 'failed' ? (
          <LoadFailedState title={t('travel.starMap.loadFailed')} onRetry={model.retry} />
        ) : !map ? (
          <Spinner block="panel" label={t('travel.starMap.loading')} />
        ) : (
          <StarMap
            className="h-[calc(100dvh-16rem)] min-h-[24rem] md:h-[calc(100dvh-19rem)] md:min-h-[28rem]"
            model={map}
            layer={shownLayer}
            data={data}
            selectedId={selected?.id ?? null}
            onSelect={select}
            focusId={selected?.id ?? null}
            homeId={current.systemId}
            drawerOpen={!isDesktop && selected !== null}
            sidePanelOpen={isDesktop && selected !== null}
            trip={trip}
            fitRequest={fitRequest}
            footer={!isPhone && <MapLegend layer={layer} data={data} />}
          >
            {isPhone && (
              <div className="absolute top-2 right-2">
                <Popover>
                  <PopoverTrigger asChild>
                    <Button size="sm">
                      {t('travel.starMap.legend')}
                      <Icon.Expanded />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent
                    aria-label={t('travel.starMap.legend')}
                    align="end"
                    className="w-[min(20rem,calc(100vw-2rem))] p-3"
                  >
                    <MapLegend layer={layer} data={data} />
                  </PopoverContent>
                </Popover>
              </div>
            )}
            {!isDesktop && (
              <SystemDrawer
                system={selected}
                model={map}
                layer={layer}
                data={data}
                trip={trip}
                onClose={close}
              />
            )}
          </StarMap>
        )}
      </TabPanel>
      {isDesktop && map && (
        <SystemSlideOver
          system={selected}
          model={map}
          layer={layer}
          data={data}
          trip={trip}
          onClose={close}
        />
      )}
    </div>
  );
}
