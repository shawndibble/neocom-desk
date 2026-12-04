import { useTranslation } from 'react-i18next';
import { Navigate, useLocation } from 'react-router-dom';
import { OriginCrumb } from '@/components/OriginCrumb';
import {
  LoadFailedState,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Spinner,
} from '@/components/ui';
import { TRAVEL_TABS } from '@/app/pageTabs';
import { useCharacterCountOrLoading } from '@/features/character/useCharacters';
import { ShareShell } from '@/features/share/ShareShell';
import { tabPath } from '@/lib/pageTabs';
import { useIsDesktop } from '@/lib/useIsDesktop';
import { useIsPhone } from '@/lib/useIsPhone';
import { useUrlParams } from '@/lib/useUrlState';
import { PLAIN_LAYER } from './layers/plain';
import { MAP_LAYERS, layerById } from './layers/registry';
import { useLayerFeed } from './layers/useLayerFeed';
import { MAP_PARAMS } from './mapParams';
import { MapLegend } from './MapLegend';
import { MapSearch } from './MapSearch';
import { SystemDrawer, SystemSlideOver } from './panel/SystemPanel';
import { PUBLIC_PANEL_SECTIONS } from './panel/publicRegistry';
import { StarMap } from './StarMap';
import { NO_TRIP } from './starMapContext';
import { useMapSelection } from './useMapSelection';
import { useStarMapModel } from './useStarMapModel';

function withoutRegion(search: string): string {
  const params = new URLSearchParams(search);
  params.delete('region');
  const rest = params.toString();
  return rest ? `?${rest}` : '';
}

function withoutFollow(search: string): string {
  const params = new URLSearchParams(search);
  params.delete('follow');
  const rest = params.toString();
  return rest ? `?${rest}` : '';
}

export function PublicStarMap() {
  const { t } = useTranslation();
  const location = useLocation();
  const characterCount = useCharacterCountOrLoading();
  const [params, setParams] = useUrlParams(MAP_PARAMS);
  const model = useStarMapModel();
  const isDesktop = useIsDesktop();
  const isPhone = useIsPhone();
  const layer = layerById(params.colorBy);
  const data = useLayerFeed(layer);
  const shownLayer = data.status === 'ready' ? layer : PLAIN_LAYER;
  const map = model.status === 'ready' ? model.data : null;
  const { selected, regionId, shownMap, select, openRegion, close } = useMapSelection(
    map,
    params,
    setParams
  );
  const travelPath = `${tabPath(TRAVEL_TABS, 'map')}${withoutFollow(location.search)}`;

  if (characterCount === undefined) {
    return (
      <ShareShell title={t('travel.starMap.public.title')} wide>
        <div className="flex justify-center py-10">
          <Spinner label={t('common.loading')} />
        </div>
      </ShareShell>
    );
  }
  if (characterCount > 0) return <Navigate to={travelPath} replace />;

  return (
    <ShareShell
      title={t('travel.starMap.public.title')}
      wide
      openInApp={{ path: travelPath }}
      notice={t('travel.starMap.public.logIn')}
    >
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
        {data.status === 'loading' && (
          <span className="flex items-center gap-1 text-sm text-text-dim">
            <Spinner size="sm" /> {t('travel.starMap.layerLoading')}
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
          className="h-[calc(100dvh-18rem)] min-h-[24rem] md:min-h-[28rem]"
          model={shownMap}
          view={regionId === null ? params.view : '2d'}
          onViewChange={(view) => setParams({ view })}
          viewLockedReason={regionId === null ? undefined : t('travel.starMap.view.regionFlat')}
          layer={shownLayer}
          data={data}
          selectedId={selected?.id ?? null}
          onSelect={select}
          hideMyLocation
          cover={selected === null ? null : isDesktop ? 'right' : 'bottom'}
          onOpenRegion={openRegion}
          footer={!isPhone && <MapLegend layer={layer} data={data} />}
        >
          {!isDesktop && (
            <SystemDrawer
              system={selected}
              model={map}
              layer={layer}
              data={data}
              trip={NO_TRIP}
              sections={PUBLIC_PANEL_SECTIONS}
              onClose={close}
            />
          )}
        </StarMap>
      )}
      {isDesktop && map && (
        <SystemSlideOver
          system={selected}
          model={map}
          layer={layer}
          data={data}
          trip={NO_TRIP}
          sections={PUBLIC_PANEL_SECTIONS}
          onClose={close}
        />
      )}
    </ShareShell>
  );
}
