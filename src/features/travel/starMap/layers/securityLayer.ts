import type { MapSystem } from '@/engine/starMap/model';
import { securityStatusColor, shownSecurity } from '@/engine/securityStatus';
import { fixed1 } from '@/lib/fixedFormat';
import { NO_FEED } from './plain';
import { defineLayer } from './types';

const SECURITY_BANDS = [1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.2, 0.1, 0];

const securityFigure = (s: MapSystem) => ({
  text: fixed1(shownSecurity(s.security)),
  color: securityStatusColor(s.security),
});

export default defineLayer<never>({
  id: 'security',
  order: 0,
  labelKey: 'travel.starMap.layer.security',
  load: NO_FEED,
  dot: (s) => ({ fill: securityStatusColor(s.security), r: 2.5 }),
  figure: (s) => securityFigure(s),
  badge: (s) => securityFigure(s),
  figureInPanelHeader: true,
  legend: (_data, t) =>
    SECURITY_BANDS.map((v) => ({
      color: securityStatusColor(v),
      label: v === 0 ? t('travel.starMap.securityZeroAndBelow') : fixed1(v),
    })),
  ageNote: (_data, t) => t('travel.starMap.fromGameData'),
});
