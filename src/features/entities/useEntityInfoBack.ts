import { useLocation } from 'react-router-dom';
import { infoDepth, parseEntityInfo } from '@/lib/entityInfo';
import { getEntityInfoNavigator } from '@/stores/entityInfoNavigator';

export function useEntityInfoBack(): (() => void) | undefined {
  const { search, state } = useLocation();
  return parseEntityInfo(search) !== null && infoDepth(state) > 1
    ? getEntityInfoNavigator()?.back
    : undefined;
}
