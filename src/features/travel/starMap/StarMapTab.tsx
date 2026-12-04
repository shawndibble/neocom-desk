import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import { useCharacterIdsWithScopes } from '@/app/characterIdsWithScopes';
import { OriginCrumb } from '@/components/OriginCrumb';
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
import { onMapSystemId } from '@/engine/starMap/model';
import { regionModel } from '@/engine/starMap/regionLayout';
import { LOCATION_SCOPE } from '@/features/character/characterWhereabouts';
import { useCharacters } from '@/features/character/useCharacters';
import { useIsDesktop } from '@/lib/useIsDesktop';
import { useIsPhone } from '@/lib/useIsPhone';
import { enumParam, optionalIdParam } from '@/lib/urlState';
import { useUrlParams } from '@/lib/useUrlState';
import type { TravelTabProps } from '../travelTab';
import { useTripParams, useTripRoute } from '../useTripRoute';
import { PLAIN_LAYER } from './layers/plain';
import { DEFAULT_LAYER_ID, LAYER_IDS, MAP_LAYERS, layerById } from './layers/registry';
import { useLayerFeed } from './layers/useLayerFeed';
import { MapLegend } from './MapLegend';
import { MapSearch } from './MapSearch';
import { FollowSelect, FollowStrip } from './follow/Follow';
import { FindNearest } from './nearest/FindNearest';
import { SystemDrawer, SystemSlideOver } from './panel/SystemPanel';
import { StarMap } from './StarMap';
import { SystemMenu } from './SystemMenu';
import { MAP_VIEWS, mapTrip } from './starMapContext';
import { useStarMapModel } from './useStarMapModel';

const MAP_PARAMS = {
  colorBy: enumParam(LAYER_IDS, DEFAULT_LAYER_ID),
  system: optionalIdParam(),
  region: optionalIdParam(),
  view: enumParam(MAP_VIEWS, '2d'),
  follow: optionalIdParam(),
};

const FOLLOW_SCOPES = [LOCATION_SCOPE];

function withoutRegion(search: string): string {
  const params = new URLSearchParams(search);
  params.delete('region');
  const rest = params.toString();
  return rest ? `?${rest}` : '';
}

export function StarMapTab({ tabBar, tabsId }: TravelTabProps) {
  const { t } = useTranslation();
  const [params, setParams] = useUrlParams(MAP_PARAMS);
  const model = useStarMapModel();
  const isDesktop = useIsDesktop();
  const isPhone = useIsPhone();
  const { current, ...tripParams } = useTripParams();
  const { state: tripState } = useTripRoute(tripParams);
  const { setParams: setTrip, fromId, stopRefs, stops } = tripParams;
  const trip = useMemo(
    () => mapTrip({ setParams: setTrip, fromId, stopRefs, stops }, tripState),
    [setTrip, fromId, stopRefs, stops, tripState]
  );
  const layer = layerById(params.colorBy);
  const data = useLayerFeed(layer);
  const shownLayer = data.status === 'ready' ? layer : PLAIN_LAYER;
  const location = useLocation();
  const map = model.status === 'ready' ? model.data : null;
  const selected = map && params.system !== null ? (map.byId.get(params.system) ?? null) : null;
  const linkedRegion =
    map && params.region !== null && map.regions.some((r) => r.id === params.region)
      ? params.region
      : null;
  const regionId = linkedRegion !== null && selected ? selected.regionId : linkedRegion;
  const shownMap = map && regionId !== null ? regionModel(map, regionId) : map;
  const select = useCallback(
    (id: number | null) => {
      const system = id === null ? undefined : map?.byId.get(id);
      setParams(
        regionId !== null && system && system.regionId !== regionId
          ? { system: id, region: system.regionId }
          : { system: id }
      );
    },
    [setParams, map, regionId]
  );
  const close = () => select(null);
  const characters = useCharacters();
  const located = useCharacterIdsWithScopes(FOLLOW_SCOPES);
  const followable = useMemo(
    () => characters.filter((c) => located?.has(c.characterId)),
    [characters, located]
  );
  const followed = followable.find((c) => c.characterId === params.follow) ?? null;
  const [followPaused, setFollowPaused] = useState(false);
  const follow = (id: number | null) => {
    setFollowPaused(false);
    setParams({ follow: id });
  };
  const openRegion = useCallback(
    (id: number) => setParams({ region: id, system: null }, { push: true }),
    [setParams]
  );

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('travel.title')}
        meta={data.fetchedAt && <DataAgeBadge date={data.fetchedAt} />}
      />
      {tabBar}
      <TabPanel tabsId={tabsId} tabId="map" className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          {map && regionId !== null && (
            <span className="flex items-center gap-1 text-sm">
              <OriginCrumb to={`${location.pathname}${withoutRegion(location.search)}`}>
                {t('travel.starMap.newEden')}
              </OriginCrumb>
              <span className="font-medium text-text">{map.regionName(regionId)}</span>
            </span>
          )}
          {map && (
            <MapSearch
              model={map}
              onPickSystem={select}
              onPickRegion={openRegion}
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
          <FollowSelect
            characters={followable}
            signedIn={characters.length > 0}
            value={followed?.characterId ?? null}
            onChange={follow}
          />
          {data.status === 'loading' && (
            <span className="flex items-center gap-1 text-sm text-text-dim md:hidden">
              <Spinner size="sm" /> {t('travel.starMap.layerLoading')}
            </span>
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
        ) : !map || !shownMap ? (
          <Spinner block="panel" label={t('travel.starMap.loading')} />
        ) : (
          <StarMap
            key={regionId ?? 'all'}
            className="h-[calc(100dvh-16rem)] min-h-[24rem] md:h-[calc(100dvh-19rem)] md:min-h-[28rem]"
            model={shownMap}
            view={regionId === null ? params.view : '2d'}
            onViewChange={(view) => setParams({ view })}
            viewLockedReason={regionId === null ? undefined : t('travel.starMap.view.regionFlat')}
            layer={shownLayer}
            data={data}
            selectedId={selected?.id ?? null}
            onSelect={select}
            homeId={onMapSystemId(map, current.systemId)}
            cover={selected === null ? null : isDesktop ? 'right' : 'bottom'}
            trip={trip}
            onOpenRegion={openRegion}
            systemMenu={(target) => <SystemMenu key={target.system.id} {...target} trip={trip} />}
            onUserMove={followed ? () => setFollowPaused(true) : undefined}
            footer={!isPhone && <MapLegend layer={layer} data={data} />}
          >
            {followed && (
              <FollowStrip
                key={followed.characterId}
                character={followed}
                model={map}
                paused={followPaused}
                onResume={() => setFollowPaused(false)}
              />
            )}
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
