import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Well } from '@/components/ui/Well';
import * as Icon from '@/components/ui/icons';
import { GATE_KILL_RANGE_KM, GATE_KILL_WINDOW_MS, gateExits } from '@/engine/starMap/gateKills';
import { MINUTE_MS, formatAge } from '@/lib/age';
import { useTripParams, useTripRoute } from '../../useTripRoute';
import { useGateKills } from '../gateKills/useGateKills';
import type { PanelSectionProps } from './types';

export const order = 30;

export default function GateKillsSection({ system, model }: PanelSectionProps) {
  const { t } = useTranslation();
  const { state } = useTripRoute(useTripParams());
  const rows = state.kind === 'route' ? (state.trip?.rows ?? null) : null;
  const exits = useMemo(() => gateExits(rows ?? []).get(system.id), [rows, system.id]);
  const systemIds = useMemo(() => [system.id], [system.id]);
  const bySystem = useGateKills(systemIds, model);
  const gates = bySystem === undefined ? undefined : (bySystem?.get(system.id) ?? null);

  if (gates === undefined || gates?.length === 0) return null;
  const source = <p className="text-xs text-text-dim">{t('travel.starMap.gateKills.source')}</p>;
  if (gates === null) {
    return (
      <Well className="space-y-1 text-sm">
        <p>{t('travel.starMap.gateKills.unknown')}</p>
        {source}
      </Well>
    );
  }
  return (
    <Well tone="warning" className="space-y-1 text-sm">
      <p className="flex items-center gap-1.5 font-semibold">
        <Icon.Warn aria-hidden className="text-warning" /> {t('travel.starMap.gateKills.title')}
      </p>
      {gates.map((gate) => (
        <p key={gate.destinationId}>
          {t('travel.starMap.gateKills.kills', {
            count: gate.kills,
            km: GATE_KILL_RANGE_KM,
            gate: gate.destinationName,
            minutes: GATE_KILL_WINDOW_MS / MINUTE_MS,
          })}{' '}
          {t('travel.starMap.gateKills.newest', { age: formatAge(gate.newestAgeMs, t) })}
          {exits?.has(gate.destinationId) && ` ${t('travel.starMap.gateKills.tripLeaves')}`}
        </p>
      ))}
      {source}
    </Well>
  );
}
