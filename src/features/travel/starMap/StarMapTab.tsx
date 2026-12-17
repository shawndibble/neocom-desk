import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import { useVisitorMode } from '@/app/visitorMode';
import { VisitorSignInCard } from '@/app/VisitorSignInCard';
import { useCharacterIdsWithScopes } from '@/app/characterIdsWithScopes';
import { OriginCrumb } from '@/components/OriginCrumb';
import {
  Button,
  DataAgeBadge,
  IconButton,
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
import { LOCATION_SCOPE } from '@/features/character/characterWhereabouts';
import { useCharacters } from '@/features/character/useCharacters';
import { ROUTER_BASENAME } from '@/app/routerPath';
import { writeToClipboard } from '@/lib/clipboard';
import { useCopyFeedback } from '@/lib/useCopyFeedback';
import { useIsDesktop } from '@/lib/useIsDesktop';
import { useIsNarrow } from '@/lib/useIsNarrow';
import { useUrlParams } from '@/lib/useUrlState';
import { useViewportBoundedHeight } from '@/lib/useViewportBoundedHeight';
import type { TravelTabProps } from '../travelTab';
import { useTripParams, useTripRoute } from '../useTripRoute';
import { MAP_PARAMS } from './mapParams';
import { MAP_LAYERS } from './layers/registry';
import { useColorBy } from './useColorBy';
import { MapLegend } from './MapLegend';
import { MapSearch } from './MapSearch';
import { FollowSelect, FollowStrip } from './follow/Follow';
import { MarkedAreaPanel } from './area/MarkedAreaPanel';
import { useAreaParams } from './area/useMarkedArea';
import { FindNearest } from './nearest/FindNearest';
import { SystemDrawer, SystemSlideOver } from './panel/SystemPanel';
import { StarMap } from './StarMap';
import { SystemMenu } from './SystemMenu';
import { publicMapLink } from './mapLink';
import { mapTrip } from './starMapContext';
import { useMapSelection } from './useMapSelection';
import { useStarMapModel } from './useStarMapModel';

const COPIED_MS = 2000;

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
  const isNarrow = useIsNarrow();
  const [fitRef, fitHeight] = useViewportBoundedHeight(0);
  const { current, ...tripParams } = useTripParams();
  const { state: tripState } = useTripRoute(tripParams);
  const { setParams: setTrip, fromId, stopRefs, stops } = tripParams;
  const trip = useMemo(
    () => mapTrip({ setParams: setTrip, fromId, stopRefs, stops }, tripState),
    [setTrip, fromId, stopRefs, stops, tripState]
  );
  const { layer, data, shownLayer, legendFilter } = useColorBy(params.colorBy);
  const location = useLocation();
  const map = model.status === 'ready' ? model.data : null;
  const { selected, regionId, shownMap, select, openRegion, close } = useMapSelection(
    map,
    params,
    setParams
  );
  const characters = useCharacters();
  const visitor = useVisitorMode();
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
  const { copied, flash } = useCopyFeedback(COPIED_MS);
  const areaParams = useAreaParams();
  const copyPublicLink = () =>
    void writeToClipboard(
      publicMapLink(window.location.origin + ROUTER_BASENAME, {
        ...params,
        colorBy: layer.id,
        area:
          areaParams.centreId === null
            ? null
            : { centreId: areaParams.centreId, radius: areaParams.radius },
      })
    ).then(() => flash());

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
          <IconButton
            icon={copied ? <Icon.Done /> : <Icon.Share />}
            label={copied ? t('travel.starMap.linkCopied') : t('travel.starMap.copyLink')}
            onClick={copyPublicLink}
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
        {visitor && <VisitorSignInCard>{t('travel.starMap.visitorSignIn')}</VisitorSignInCard>}
        {model.status === 'failed' ? (
          <LoadFailedState title={t('travel.starMap.loadFailed')} onRetry={model.retry} />
        ) : !map || !shownMap ? (
          <Spinner block="panel" label={t('travel.starMap.loading')} />
        ) : (
          <div
            ref={fitRef}
            className="flex h-[calc(100dvh-16rem)] min-h-60 flex-col gap-2 md:h-[calc(100dvh-19rem)] md:min-h-[28rem]"
            style={
              fitHeight === null
                ? undefined
                : {
                    height: isNarrow
                      ? `calc(${fitHeight}px - var(--bottom-nav-clearance) - 0.5rem)`
                      : `calc(${fitHeight}px - 1rem)`,
                  }
            }
          >
            <StarMap
              key={regionId ?? 'all'}
              className="min-h-60 flex-1"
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
              footer={!isNarrow && <MapLegend layer={layer} data={data} filter={legendFilter} />}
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
              {isNarrow && (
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
                      <MapLegend layer={layer} data={data} filter={legendFilter} />
                    </PopoverContent>
                  </Popover>
                </div>
              )}
              {!isDesktop && (
                <SystemDrawer
                  placement="page"
                  system={selected}
                  model={map}
                  layer={layer}
                  data={data}
                  trip={trip}
                  onClose={close}
                />
              )}
            </StarMap>
          </div>
        )}
        {map && (
          <MarkedAreaPanel
            model={map}
            currentId={current.systemId}
            selectedId={selected?.id ?? null}
            onPick={select}
          />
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
