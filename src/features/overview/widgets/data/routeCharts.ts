import { isGankChokepoint } from '@/engine/route/chokepoints';
import { securityBand } from '@/engine/securityStatus';
import type { Translate } from '@/lib/translate';
import type { ChartModel, RouteChartModel, RouteLabels, RouteSystem } from '../charts/types';
import type { WidgetSize } from '../kinds';
import { joinNotes } from './builderKit';

const C = 'overview.widgets.chart.routeSafety';

export interface RouteChartStop {
  systemId: number;
  name: string;
  security: number | null;
  kills: number | null;
}

interface RouteChartInput {
  t: Translate;
  stops: readonly RouteChartStop[];
}

interface RouteFacts {
  low: string[];
  nul: string[];
  unknown: number;
  chokepoints: string[];
}

function routeFacts(stops: readonly RouteChartStop[]): RouteFacts {
  const facts: RouteFacts = { low: [], nul: [], unknown: 0, chokepoints: [] };
  for (const stop of stops) {
    if (isGankChokepoint(stop.systemId)) facts.chokepoints.push(stop.name);
    if (stop.security === null) {
      facts.unknown += 1;
      continue;
    }
    const band = securityBand(stop.security);
    if (band === 'lowsec') facts.low.push(stop.name);
    if (band === 'nullsec') facts.nul.push(stop.name);
  }
  return facts;
}

function bandNote(t: Translate, stops: readonly RouteChartStop[], facts: RouteFacts): string {
  const bands = t(`${C}.bands`, {
    count: stops.length,
    low: facts.low.length,
    nul: facts.nul.length,
  });
  return facts.unknown > 0 ? `${bands} ${t(`${C}.bandsUnknown`, { count: facts.unknown })}` : bands;
}

function summaryOf(
  { t, stops }: RouteChartInput,
  facts: RouteFacts,
  { showKills, flags }: { showKills: boolean; flags: boolean }
): string {
  const none = t(`${C}.none`);
  const list = (names: readonly string[]) => (names.length === 0 ? none : names.join(', '));
  const parts = [
    t(`${C}.route.summary`, {
      count: stops.length,
      from: stops[0]?.name ?? '',
      to: stops[stops.length - 1]?.name ?? '',
      low: list(facts.low),
      nul: list(facts.nul),
    }),
  ];
  if (facts.unknown > 0) parts.push(t(`${C}.bandsUnknown`, { count: facts.unknown }));
  if (flags) parts.push(t(`${C}.route.chokepoints`, { names: list(facts.chokepoints) }));
  if (showKills) {
    const hot = stops.filter((stop) => (stop.kills ?? 0) > 0);
    const unread = stops.filter((stop) => stop.kills === null).length;
    parts.push(
      t(`${C}.route.kills`, {
        items: hot.length === 0 ? none : hot.map((stop) => `${stop.name} ${stop.kills}`).join(', '),
      })
    );
    if (unread > 0) parts.push(t(`${C}.unread`, { count: unread }));
  }
  return parts.join(' ');
}

function routeModel(
  input: RouteChartInput,
  facts: RouteFacts,
  {
    labels,
    showKills,
    flags,
    quiet = false,
  }: { labels: RouteLabels; showKills: boolean; flags: boolean; quiet?: boolean }
): RouteChartModel {
  const { t, stops } = input;
  const flagText = t('travel.chokepoint');
  const systems = stops.map((stop, index): RouteSystem => ({
    key: `${index}-${stop.systemId}`,
    name: stop.name,
    security: stop.security,
    ...(showKills && stop.kills !== null ? { kills: stop.kills } : {}),
    ...(flags && isGankChokepoint(stop.systemId) ? { flag: flagText } : {}),
  }));
  const marked = flags && facts.chokepoints.length > 0;
  const note = joinNotes(
    bandNote(t, stops, facts),
    marked && t(`${C}.route.flagged`),
    quiet && t(`${C}.route.quiet`)
  );
  return {
    kind: 'route',
    systems,
    showKills,
    labels,
    ...(showKills ? { killsLabel: t(`${C}.route.killsLabel`) } : {}),
    note,
    summary: summaryOf(input, facts, { showKills, flags }),
  };
}

export function routeSafetyCharts(input: RouteChartInput): Partial<Record<WidgetSize, ChartModel>> {
  if (input.stops.length === 0) return {};
  const facts = routeFacts(input.stops);
  const killed = input.stops.some((stop) => (stop.kills ?? 0) > 0);
  const big = { showKills: killed, flags: true, quiet: !killed };
  return {
    S: routeModel(input, facts, { labels: 'ends', showKills: false, flags: false }),
    M: routeModel(input, facts, { labels: 'danger', showKills: false, flags: true }),
    L: routeModel(input, facts, { labels: 'danger', ...big }),
    F: routeModel(input, facts, { labels: 'all', ...big }),
  };
}
