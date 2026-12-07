import { fixed1 } from '@/lib/fixedFormat';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Caret } from '@/components/ui';
import { focusRingInsetClassName, rowInteractiveClassName } from '@/components/ui/controlStyles';
import { cx } from '@/lib/cx';
import type { RouteSafetyRow } from '@/engine/route/routeSafety';
import { shipBarredFromHighsec, useRouteShipMass } from '@/features/route/routeShip';
import { LegBody, type LegWaysProps } from './LegWays';
import { RouteSystemsTable, type HoleRowProps, type KillWindow } from './RouteSystemsTable';
import type { RouteSafetyLeg } from './useRouteSafety';

export function TripLegs({
  legs,
  nameOf,
  killWindow,
  avoidAction,
  holes,
  ways,
  fuelLeg,
  onUse,
}: {
  legs: readonly RouteSafetyLeg[];
  nameOf: (systemId: number) => string;
  killWindow: KillWindow;
  avoidAction: (leg: RouteSafetyLeg, row: RouteSafetyRow) => (() => void) | null;
  holes?: HoleRowProps;
  ways: Pick<LegWaysProps, 'now' | 'holes' | 'bridges' | 'onSetUpBridges' | 'startNote' | 'fuel'>;
  fuelLeg?: number | null;
  onUse: (index: number, pin: string | null) => void;
}) {
  const { t } = useTranslation();
  const { ship } = useRouteShipMass();
  const barredShip = shipBarredFromHighsec(ship) ? ship : null;
  const [open, setOpen] = useState<ReadonlySet<number>>(() => new Set([0]));
  const toggle = (index: number) =>
    setOpen((current) => {
      const next = new Set(current);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });

  return (
    <ol aria-label={t('travel.legs.label')} className="divide-y divide-line border-y border-line">
      {legs.map((leg, index) => {
        const number = index + 1;
        const expanded = open.has(index);
        const parts = [
          t('travel.legs.leg', { number }),
          t('travel.legs.ends', { from: nameOf(leg.from), to: nameOf(leg.to) }),
        ];
        if (leg.summary) {
          parts.push(t('travel.legs.jumps', { count: leg.summary.jumps }));
          if (leg.summary.lowestSecurity !== null) {
            parts.push(
              t('travel.summary.lowest', { security: fixed1(leg.summary.lowestSecurity) })
            );
          }
          if (leg.summary.chokepoints.length > 0) {
            parts.push(
              t('travel.summary.chokepoints', { names: leg.summary.chokepoints.join(', ') })
            );
          }
        } else {
          parts.push(t('travel.legs.noRoute'));
        }
        return (
          <li key={`${index}-${leg.from}-${leg.to}`}>
            <button
              type="button"
              aria-expanded={expanded}
              aria-label={parts.join(' · ')}
              onClick={() => toggle(index)}
              className={cx(
                'flex min-h-9 w-full items-center gap-1.5 py-1.5 text-left text-sm md:min-h-0',
                rowInteractiveClassName,
                focusRingInsetClassName
              )}
            >
              <Caret expanded={expanded} />
              <span className="flex flex-wrap gap-x-2">
                {parts.map((part, at) => (
                  <span key={at} className={at === 0 ? 'font-semibold' : 'text-text-dim'}>
                    {at > 0 && (
                      <span aria-hidden="true" className="mr-2 text-text-faint">
                        ·
                      </span>
                    )}
                    {part}
                  </span>
                ))}
              </span>
            </button>
            {expanded && (
              <div className="pb-3">
                <LegBody
                  leg={leg}
                  number={number}
                  multiStop
                  nameOf={nameOf}
                  onUse={(pin) => onUse(index, pin)}
                  {...ways}
                  startNote={index === 0 ? ways.startNote : undefined}
                  fuel={index === fuelLeg ? ways.fuel : undefined}
                >
                  {leg.rows ? (
                    <RouteSystemsTable
                      rows={leg.rows}
                      waits={leg.ways.find((way) => way.inUse)?.jump?.waits}
                      killWindow={killWindow}
                      avoidAction={(row) => avoidAction(leg, row)}
                      label={t('travel.legs.tableLabel', { number })}
                      {...holes}
                    />
                  ) : (
                    <p className="text-text-dim">
                      {barredShip
                        ? t('travel.legs.noRouteHighsecHint', {
                            from: nameOf(leg.from),
                            to: nameOf(leg.to),
                            ship: barredShip.name,
                          })
                        : t('travel.legs.noRouteHint', {
                            from: nameOf(leg.from),
                            to: nameOf(leg.to),
                          })}
                    </p>
                  )}
                </LegBody>
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
