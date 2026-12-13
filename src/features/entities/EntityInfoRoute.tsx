import { useCallback, useEffect, useRef } from 'react';
import { useLocation, useNavigate, useNavigationType, type Location } from 'react-router-dom';
import {
  entityInfoHref,
  entityInfoNavigation,
  infoDepth,
  openedInApp,
  infoTabHref,
  parseEntityInfo,
  parseInfoTab,
  withoutEntityInfo,
} from '@/lib/entityInfo';
import { usePageLeave } from '@/lib/usePageLeave';
import { registerEntityInfoNavigator } from '@/stores/entityInfoNavigator';
import { useItemInfoModalStore } from '@/stores/itemInfoModal';
import { usePlaceInfoModalStore } from '@/stores/placeInfoModal';
import { hasOpenOverlay } from '@/lib/useOverlayHistory';
import { useKillmailInfoModalStore } from '@/stores/killmailInfoModal';
import { usePublicInfoModalStore } from '@/stores/publicInfoModal';
import { useSkillDetailModalStore } from '@/stores/skillDetailModal';
import { useOnSkillType } from './useOnSkillType';

export function EntityInfoRoute() {
  const navigate = useNavigate();
  const location = useLocation();
  const locationRef = useRef(location);
  const closingTo = useRef<string | null>(null);
  const stepping = useRef(false);
  useEffect(() => {
    locationRef.current = location;
  });

  useEffect(
    () =>
      registerEntityInfoNavigator({
        open: (target) => {
          const { to, ...options } = entityInfoNavigation(locationRef.current, target);
          navigate(to, options);
        },
        setTab: (tab) => {
          const here = locationRef.current;
          if (parseEntityInfo(here.search) === null) return;
          navigate(infoTabHref(here, tab), { replace: true, state: here.state });
        },
        back: () => {
          if (stepping.current) return;
          stepping.current = true;
          navigate(-1);
        },
        close: () => {
          if (stepping.current) return;
          const here = locationRef.current;
          if (parseEntityInfo(here.search) === null) {
            usePublicInfoModalStore.getState().clear();
            useSkillDetailModalStore.getState().clear();
            useItemInfoModalStore.getState().clear();
            usePlaceInfoModalStore.getState().clear();
            useKillmailInfoModalStore.getState().clear();
            return;
          }
          const page = `${here.pathname}${withoutEntityInfo(here.search)}${here.hash}`;
          const overOverlay = openedInApp(here.state) && hasOpenOverlay();
          const steps = infoDepth(here.state) - (overOverlay ? 0 : 1);
          if (steps === 0) {
            navigate(page, { replace: true });
            return;
          }
          stepping.current = true;
          closingTo.current = page;
          navigate(-steps);
        },
      }),
    [navigate]
  );

  const navigationType = useNavigationType();
  usePageLeave(
    useCallback(
      (left: Location) => {
        if (navigationType === 'POP' || parseEntityInfo(left.search) === null) return;
        navigate(`${left.pathname}${withoutEntityInfo(left.search)}${left.hash}`, {
          replace: true,
        });
      },
      [navigate, navigationType]
    )
  );

  const info = parseEntityInfo(location.search);
  const kind = info?.kind ?? null;
  const id = info?.id ?? null;
  const itemId = info?.itemId;
  const infoTab = parseInfoTab(location.search);
  useEffect(() => {
    if (closingTo.current !== null) return;
    usePublicInfoModalStore.getState().showTab(kind === null ? null : infoTab);
  }, [kind, id, infoTab]);
  useEffect(() => {
    const publicInfo = usePublicInfoModalStore.getState();
    const skill = useSkillDetailModalStore.getState();
    const item = useItemInfoModalStore.getState();
    const place = usePlaceInfoModalStore.getState();
    if (
      kind !== 'character' &&
      kind !== 'corporation' &&
      kind !== 'alliance' &&
      kind !== 'faction'
    ) {
      publicInfo.clear();
    }
    if (kind !== 'skill') skill.clear();
    if (kind !== 'type') item.clear();
    if (kind !== 'place') place.clear();
    if (kind !== 'killmail') useKillmailInfoModalStore.getState().clear();
    if (kind === null || id === null || closingTo.current !== null) return;
    if (kind === 'type') {
      const staged = item.staged;
      item.show({
        typeId: id,
        itemName: staged?.typeId === id ? staged.itemName : undefined,
        itemId,
      });
      item.stage(id, undefined);
    } else if (kind === 'skill') {
      const staged = skill.staged?.typeID === id ? skill.staged.planEntries : undefined;
      skill.show({ typeID: id, planEntries: staged });
      skill.stage(id, undefined);
    } else if (kind === 'place') {
      place.show({ id });
    } else if (kind === 'killmail') {
      useKillmailInfoModalStore.getState().show({ killmailId: id, hash: info?.hash });
    } else {
      publicInfo.show({ kind, id });
    }
  }, [kind, id, itemId, info?.hash]);

  useOnSkillType(kind === 'type' ? id : null, (skillId) => {
    if (closingTo.current !== null) return;
    const here = locationRef.current;
    navigate(entityInfoHref(here, { kind: 'skill', id: skillId }), {
      replace: true,
      state: here.state,
    });
  });

  useEffect(() => {
    stepping.current = false;
    const page = closingTo.current;
    if (page === null) return;
    closingTo.current = null;
    if (parseEntityInfo(location.search) !== null) navigate(page, { replace: true });
  }, [location, navigate]);
  return null;
}
