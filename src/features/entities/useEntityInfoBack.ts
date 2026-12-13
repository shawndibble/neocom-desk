import { useLocation } from 'react-router-dom';
import { infoDepth, openedInApp, parseEntityInfo } from '@/lib/entityInfo';
import { hasOpenOverlay } from '@/lib/useOverlayHistory';
import { getEntityInfoNavigator } from '@/stores/entityInfoNavigator';

export function useEntityInfoBack(): (() => void) | undefined {
  const { search, state } = useLocation();
  const behind = infoDepth(state) > 1 || (openedInApp(state) && hasOpenOverlay());
  return parseEntityInfo(search) !== null && behind ? getEntityInfoNavigator()?.back : undefined;
}
