import { securityStatusColor, shownSecurity } from '@/engine/securityStatus';
import { fixed1 } from '@/lib/fixedFormat';
import { defineLayer, type LayerData } from './types';

const SECURITY_BANDS = [1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.2, 0.1, 0];
const GAME_DATA: LayerData<never> = {
  values: new Map<number, never>(),
  fetchedAt: null,
  status: 'ready',
};

export default defineLayer<never>({
  id: 'security',
  order: 0,
  labelKey: 'travel.starMap.layer.security',
  useData: () => GAME_DATA,
  dot: (s) => ({ fill: securityStatusColor(s.security), r: 2.5 }),
  figure: (s) => ({
    text: fixed1(shownSecurity(s.security)),
    color: securityStatusColor(s.security),
  }),
  legend: (_data, t) =>
    SECURITY_BANDS.map((v) => ({
      color: securityStatusColor(v),
      label: v === 0 ? t('travel.starMap.securityZeroAndBelow') : fixed1(v),
    })),
  ageNote: (_data, t) => t('travel.starMap.fromGameData'),
});
