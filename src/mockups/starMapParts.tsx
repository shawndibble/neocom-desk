import { useMemo, useState, type ReactNode } from 'react';
import {
  Button,
  Checkbox,
  DataAgeBadge,
  Eyebrow,
  IconButton,
  PageHeader,
  Popover,
  PopoverContent,
  PopoverTrigger,
  SearchInput,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Spinner,
  Tabs,
  useTabsId,
} from '@/components/ui';
import { ExternalLink, ExternalMark } from '@/components/ui/ExternalLink';
import { Pill } from '@/components/ui/Pill';
import { RowCaret } from '@/components/ui/RowCaret';
import { Well } from '@/components/ui/Well';
import { focusRingClassName, interactiveClassName } from '@/components/ui/controlStyles';
import * as Icon from '@/components/ui/icons';
import { securityStatusColor, shownSecurity } from '@/engine/securityStatus';
import { routeStopsHref } from '@/features/route/routeSafetyLink';
import { cx } from '@/lib/cx';
import { NewComponent } from './NewComponent';
import {
  FAINT_DOT,
  INCURSION_COLORS,
  INCURSION_ROLES,
  JUMP_SCALE,
  KILL_SCALE,
  NO_SOV_RING,
  NPC_SCALE,
  OTHER_ALLIANCE_COLOR,
  TOP_HOLDERS,
  allianceColor,
  fwColor,
  type Bucket,
} from './starMapColors';
import {
  ACTIVE_SYSTEM,
  COLOR_BY_LABEL,
  FW_FACTIONS,
  GATE_KILLS,
  HOLES,
  NEAREST_LABEL,
  REGION_NAMES,
  SERVICES,
  SHIP_CLASSES,
  SYSTEMS,
  SYSTEM_BY_ID,
  TRADE_HUBS,
  activityOf,
  constellationNameOf,
  findNearest,
  fwOf,
  incursionRoleOf,
  jumpsFromYou,
  regionNameOf,
  sovOf,
  stationsOf,
  type ColorBy,
  type JumpDrive,
  type MapSystem,
  type NearestKind,
  type ShipClass,
  type StationService,
  type Trip,
} from './starMapFixtures';

export type LayerAge = 'fresh' | 'stale' | 'loading';

const MINUTE = 60_000;
const NOW = Date.now();

export function TravelChrome({ children }: { children: ReactNode }) {
  const tabsId = useTabsId();
  return (
    <div className="mx-auto max-w-page space-y-4 px-4 pt-4 md:px-0">
      <PageHeader
        title="Travel"
        meta={<DataAgeBadge date={new Date(NOW - 12 * MINUTE)} note="Last-hour reports" />}
      />
      <Tabs
        tabsId={tabsId}
        label="Travel"
        value="map"
        onChange={() => {}}
        tabs={[
          { id: 'route', label: 'Route' },
          { id: 'map', label: 'Map' },
          { id: 'pilot', label: 'Pilot Lookup' },
        ]}
      />
      {children}
    </div>
  );
}

export function ColorBySelect({
  value,
  onChange,
}: {
  value: ColorBy;
  onChange: (v: ColorBy) => void;
}) {
  return (
    <label className="flex min-w-0 items-center gap-2 text-sm text-text-dim">
      <span className="shrink-0">Color by</span>
      <Select value={value} onValueChange={(v) => onChange(v as ColorBy)}>
        <SelectTrigger aria-label="Color by" className="w-36 max-w-full sm:w-48">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {(Object.keys(COLOR_BY_LABEL) as ColorBy[]).map((k) => (
            <SelectItem key={k} value={k}>
              {COLOR_BY_LABEL[k]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </label>
  );
}

export function MapSearch({ onPick }: { onPick: (id: number) => void }) {
  const [q, setQ] = useState('');
  const hits = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (needle.length < 2) return [];
    const regions = Object.values(REGION_NAMES)
      .filter((r) => r.toLowerCase().startsWith(needle))
      .slice(0, 2)
      .map((r) => ({
        label: r,
        kind: 'Region',
        id: SYSTEMS.find((s) => regionNameOf(s) === r)!.id,
      }));
    const systems = SYSTEMS.filter((s) => s.name.toLowerCase().startsWith(needle))
      .slice(0, 6)
      .map((s) => ({ label: s.name, kind: regionNameOf(s), id: s.id }));
    return [...regions, ...systems];
  }, [q]);
  return (
    <div className="relative w-full sm:w-64">
      <SearchInput
        aria-label="Find a system or region"
        placeholder="Find a system or region"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      {hits.length > 0 && (
        <ul className="absolute top-full right-0 left-0 z-20 mt-1 rounded-xs border border-line bg-panel-2 py-1 shadow-lg">
          {hits.map((h) => (
            <li key={`${h.kind}-${h.label}`}>
              <button
                type="button"
                className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left text-sm hover:bg-panel"
                onClick={() => {
                  onPick(h.id);
                  setQ('');
                }}
              >
                <span className="text-accent">{h.label}</span>
                <span className="text-xs text-text-dim">{h.kind}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function SecurityFigure({ security }: { security: number }) {
  return (
    <span className="font-semibold tabular-nums" style={{ color: securityStatusColor(security) }}>
      {shownSecurity(security).toFixed(1)}
    </span>
  );
}

export function FindNearest({
  defaultOpen = false,
  compact = false,
  avoided,
  onPick,
}: {
  defaultOpen?: boolean;
  compact?: boolean;
  avoided: ReadonlySet<number>;
  onPick: (id: number) => void;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const [kind, setKind] = useState<NearestKind>('service');
  const [service, setService] = useState<StationService>('Clone bay');
  const results = useMemo(
    () => findNearest(ACTIVE_SYSTEM, kind, service, avoided),
    [kind, service, avoided]
  );
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        {compact ? (
          <IconButton size="md" icon={<Icon.RetargetGroup />} label="Find nearest" />
        ) : (
          <Button>
            Find nearest
            <Icon.Expanded />
          </Button>
        )}
      </PopoverTrigger>
      <PopoverContent
        aria-label="Find nearest"
        align="start"
        className="w-[min(22rem,calc(100vw-2rem))] space-y-3 p-3"
      >
        <div className="flex flex-wrap gap-2">
          <Select value={kind} onValueChange={(v) => setKind(v as NearestKind)}>
            <SelectTrigger aria-label="What to find" className="w-52 max-w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(NEAREST_LABEL) as NearestKind[]).map((k) => (
                <SelectItem key={k} value={k}>
                  {NEAREST_LABEL[k]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {kind === 'service' && (
            <Select value={service} onValueChange={(v) => setService(v as StationService)}>
              <SelectTrigger aria-label="Service" className="w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SERVICES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {s}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
        <p className="text-xs text-text-dim">
          From {SYSTEM_BY_ID.get(ACTIVE_SYSTEM)!.name}, your Current System, counted with your
          Travel Settings. NPC stations only.
        </p>
        <ul className="divide-y divide-line rounded-xs border border-line">
          {results.map((r) => (
            <li key={r.system.id}>
              <button
                type="button"
                onClick={() => {
                  onPick(r.system.id);
                  setOpen(false);
                }}
                className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-panel-2"
              >
                <span className="text-accent">{r.system.name}</span>
                <SecurityFigure security={r.system.security} />
                <span className="truncate text-xs text-text-dim">{regionNameOf(r.system)}</span>
                <span className="ml-auto shrink-0 tabular-nums">
                  {r.jumps === 0 ? 'Here' : `${r.jumps} ${r.jumps === 1 ? 'jump' : 'jumps'}`}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}

const CHIP_CLASS =
  'absolute top-2 left-2 flex max-w-[calc(100%-7rem)] flex-wrap items-center gap-x-2 gap-y-1 rounded-xs border border-line bg-panel/90 px-2.5 py-1.5 text-sm md:max-w-[calc(100%-1rem)]';

export function TripChip({ trip, onEdit }: { trip: Trip; onEdit: () => void }) {
  const names = trip.stops.map((id) => SYSTEM_BY_ID.get(id)!.name);
  return (
    <div className={CHIP_CLASS}>
      <span className="font-semibold">{names.join(' → ')}</span>
      <span className="text-text-dim tabular-nums">{trip.route.length - 1} jumps</span>
      <a
        href={routeStopsHref(trip.stops[0], trip.stops.slice(1))}
        onClick={(e) => {
          e.preventDefault();
          onEdit();
        }}
        className="text-accent hover:underline"
      >
        Edit on Route
      </a>
    </div>
  );
}

export function JumpDriveChip({
  jumpDrive,
  onShipClass,
  onClear,
}: {
  jumpDrive: JumpDrive;
  onShipClass: (c: ShipClass) => void;
  onClear: () => void;
}) {
  const origin = SYSTEM_BY_ID.get(jumpDrive.originId)!;
  return (
    <div className={CHIP_CLASS}>
      <span className="font-semibold">Jump Drive Range from {origin.name}</span>
      <Select value={jumpDrive.shipClass} onValueChange={(v) => onShipClass(v as ShipClass)}>
        <SelectTrigger aria-label="Ship class" size="sm" className="w-48">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {(Object.keys(SHIP_CLASSES) as ShipClass[]).map((c) => (
            <SelectItem key={c} value={c}>
              {c}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <span className="text-text-dim">
        JDC V · {jumpDrive.ly.toFixed(1)} LY · {jumpDrive.reach.size} systems
      </span>
      <Button size="sm" onClick={onClear}>
        Clear range
      </Button>
    </div>
  );
}

function Swatch({
  color,
  ring = false,
  label,
}: {
  color: string | null;
  ring?: boolean;
  label: string;
}) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <span
        aria-hidden
        className="inline-block size-2.5 rounded-full"
        style={
          ring || color === null
            ? { border: `2px solid ${color ?? NO_SOV_RING}` }
            : { background: color }
        }
      />
      {label}
    </span>
  );
}

const SECURITY_BANDS = [1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.2, 0.1, 0];

const fromBuckets = (scale: Bucket[]) => scale.map((b) => ({ color: b.color, label: b.label }));

function scaleFor(colorBy: ColorBy): { color: string | null; label: string; ring?: boolean }[] {
  switch (colorBy) {
    case 'security':
      return SECURITY_BANDS.map((v) => ({
        color: securityStatusColor(v),
        label: v === 0 ? '0.0 and below' : v.toFixed(1),
      }));
    case 'sov':
      return [
        ...TOP_HOLDERS.map((a) => ({ color: allianceColor(a), label: a })),
        { color: OTHER_ALLIANCE_COLOR, label: 'Other alliance' },
        { color: null, label: 'No sov' },
      ];
    case 'kills':
      return [...fromBuckets(KILL_SCALE), { color: '#ff7369', ring: true, label: 'Any pod kill' }];
    case 'npc':
      return fromBuckets(NPC_SCALE);
    case 'jumps':
      return fromBuckets(JUMP_SCALE);
    case 'incursions':
      return [
        ...INCURSION_ROLES.map((r) => ({ color: INCURSION_COLORS[r], label: r })),
        { color: FAINT_DOT, label: 'No incursion' },
      ];
    case 'fw':
      return [
        ...FW_FACTIONS.map((f, i) => ({ color: fwColor(i), label: f })),
        { color: FAINT_DOT, label: 'Not in the war' },
      ];
  }
}

const AGE_NOTE: Record<ColorBy, string> = {
  security: 'From the game data',
  sov: 'Updated 40m ago',
  kills: 'Last hour · updated 12m ago',
  npc: 'Last hour · updated 12m ago',
  jumps: 'Last hour · updated 12m ago',
  incursions: 'Updated 5m ago',
  fw: 'Updated 20m ago · ring shows contested, in quarters',
};

export function MapLegend({
  colorBy,
  age = 'fresh',
  jumpDrive = false,
  showTrip = true,
}: {
  colorBy: ColorBy;
  age?: LayerAge;
  jumpDrive?: boolean;
  showTrip?: boolean;
}) {
  return (
    <div className="space-y-2 text-xs">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <Eyebrow>{COLOR_BY_LABEL[colorBy]}</Eyebrow>
        {age === 'fresh' && <span className="text-text-dim">{AGE_NOTE[colorBy]}</span>}
        {age === 'stale' && (
          <span className="inline-flex items-center gap-1 text-warning">
            <Icon.Warn aria-hidden /> Last hour as of 2h ago · refreshing
            <Spinner size="sm" />
          </span>
        )}
        {age === 'loading' && (
          <span className="inline-flex items-center gap-1 text-text-dim">
            <Spinner size="sm" /> Loading — systems show grey until it arrives
          </span>
        )}
      </div>
      {age !== 'loading' && (
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-text-dim">
          {scaleFor(colorBy).map((s) => (
            <Swatch key={s.label} color={s.color} ring={s.ring} label={s.label} />
          ))}
        </div>
      )}
      <div className="flex flex-wrap gap-x-3 gap-y-1 border-t border-line pt-2 text-text-dim">
        {showTrip && <Swatch color="#57c7f4" label="Your trip" />}
        <Swatch color="#ff7369" ring label="Avoided" />
        <Swatch color="#d8beff" ring label="Thera / Turnur hole" />
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden className="inline-block w-4 border-t-2 border-dashed border-accent" />
          Ansiblex
        </span>
        {showTrip && (
          <span className="inline-flex items-center gap-1 text-warning">
            <Icon.Warn aria-hidden /> <span className="text-text-dim">Gate kills</span>
          </span>
        )}
        {jumpDrive && <Swatch color="#57c7f4" ring label="In Jump Drive Range" />}
      </div>
    </div>
  );
}

export interface SystemActions {
  onAddStop: () => void;
  onRemoveStop: () => void;
  onSetStart: () => void;
  onWaypoint: () => void;
  onToggleAvoid: () => void;
  onToggleRange: () => void;
}

const TILE_CLASS = cx(
  'flex min-h-14 flex-col items-center justify-center gap-1 rounded-xs px-1 py-2 text-center text-[0.6875rem] leading-tight font-semibold tracking-widest uppercase',
  interactiveClassName,
  focusRingClassName
);

const TILE_TONE = {
  primary: 'bg-accent text-accent-contrast hover:bg-accent/85',
  neutral: 'bg-panel-2 text-text hover:bg-line',
  danger: 'bg-danger/15 text-danger hover:bg-danger/25',
} as const;

function ActionTile({
  icon,
  label,
  name,
  tone = 'neutral',
  pressed,
  disabled = false,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  name: string;
  tone?: keyof typeof TILE_TONE;
  pressed?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={name}
      aria-pressed={pressed}
      aria-disabled={disabled || undefined}
      onClick={disabled ? undefined : onClick}
      className={cx(TILE_CLASS, TILE_TONE[tone], disabled && 'opacity-50')}
    >
      <span aria-hidden className="text-base">
        {icon}
      </span>
      {label}
    </button>
  );
}

function Fact({ caption, children }: { caption: string; children: ReactNode }) {
  return (
    <div className="min-w-0 px-2 sm:first:pl-0">
      <div className="truncate text-[0.6875rem] text-text-dim">{caption}</div>
      <div className="truncate text-sm font-semibold tabular-nums">{children}</div>
    </div>
  );
}

function colorByFact(s: MapSystem, colorBy: ColorBy): { caption: string; value: ReactNode } {
  const a = activityOf(s);
  switch (colorBy) {
    case 'security':
      return { caption: 'Security', value: <SecurityFigure security={s.security} /> };
    case 'sov':
      return { caption: 'Sov holder', value: sovOf(s) ?? 'No sov' };
    case 'kills':
      return {
        caption: 'Ship + pod kills 1h',
        value: `${a.shipKills} + ${a.podKills}`,
      };
    case 'npc':
      return { caption: 'NPC kills 1h', value: a.npcKills };
    case 'jumps':
      return { caption: 'Jumps 1h', value: a.jumps };
    case 'incursions':
      return { caption: 'Incursion', value: incursionRoleOf(s) ?? 'None' };
    case 'fw': {
      const fw = fwOf(s);
      return {
        caption: 'Faction warfare',
        value: fw ? `${fw.contested}% contested` : 'Not in the war',
      };
    }
  }
}

function FactStrip({
  system,
  colorBy,
  avoided,
}: {
  system: MapSystem;
  colorBy: ColorBy;
  avoided: ReadonlySet<number>;
}) {
  const a = activityOf(system);
  const away = jumpsFromYou(system.id, avoided);
  const layer = colorByFact(system, colorBy);
  const defaults = [
    { caption: 'Ship kills 1h', value: a.shipKills as ReactNode },
    { caption: 'Jumps 1h', value: a.jumps as ReactNode },
    { caption: 'Sov holder', value: (sovOf(system) ?? 'No sov') as ReactNode },
  ].filter((f) => !layer.caption.startsWith(f.caption.split(' ')[0]));
  const cells = [
    { caption: 'Jumps from you', value: away === null ? 'No route' : away === 0 ? 'Here' : away },
    layer,
    ...defaults,
  ].slice(0, 4);
  return (
    <div className="grid grid-cols-2 gap-y-2 border-y border-line py-2 sm:grid-cols-4 sm:divide-x sm:divide-line">
      {cells.map((c) => (
        <Fact key={c.caption} caption={c.caption}>
          {c.value}
        </Fact>
      ))}
    </div>
  );
}

const LINK_ROW_CLASS = cx(
  'flex min-h-11 w-full items-center gap-3 px-1 text-sm text-text hover:bg-panel-2',
  interactiveClassName,
  focusRingClassName
);

export function SystemSubtitle({ system }: { system: MapSystem }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-x-1.5">
      <SecurityFigure security={system.security} />
      <span>
        {regionNameOf(system)} · {constellationNameOf(system)}
      </span>
    </span>
  );
}

export function SystemPanelBody({
  system,
  trip,
  colorBy,
  rangeOn,
  actions,
}: {
  system: MapSystem;
  trip: Trip;
  colorBy: ColorBy;
  rangeOn: boolean;
  actions: SystemActions;
}) {
  const avoided = trip.avoided.has(system.id);
  const isStop = trip.stops.includes(system.id);
  const isStart = trip.stops[0] === system.id;
  const onRoute = trip.route.includes(system.id);
  const gate = onRoute && system.id === GATE_KILLS.systemId;
  const stations = stationsOf(system);
  const hole = HOLES.find((h) => h.systemId === system.id);
  return (
    <div className="space-y-4">
      {(avoided || TRADE_HUBS.has(system.id) || onRoute) && (
        <div className="flex flex-wrap gap-1.5">
          {onRoute && <Pill tone="accent">{isStop ? 'Stop on your trip' : 'On your trip'}</Pill>}
          {TRADE_HUBS.has(system.id) && <Pill>Trade hub</Pill>}
          {avoided && <Pill tone="danger">Avoided</Pill>}
        </div>
      )}

      <NewComponent name="ActionTile">
        <div className="grid grid-cols-4 gap-2">
          {isStop && !isStart ? (
            <ActionTile
              tone="primary"
              icon={<Icon.Decrease />}
              label="Remove stop"
              name={`Remove ${system.name} from your stops`}
              onClick={actions.onRemoveStop}
            />
          ) : (
            <ActionTile
              tone="primary"
              icon={<Icon.AddToPlan />}
              label="Add stop"
              name={`Add ${system.name} as a stop`}
              disabled={isStart}
              onClick={actions.onAddStop}
            />
          )}
          <ActionTile
            icon={<Icon.Milestone />}
            label="Set start"
            name={`Start your trip in ${system.name}`}
            disabled={isStart}
            onClick={actions.onSetStart}
          />
          <ActionTile
            icon={<Icon.Location />}
            label="Waypoint"
            name={`Set waypoint in game: ${system.name}`}
            onClick={actions.onWaypoint}
          />
          <ActionTile
            tone={avoided ? 'danger' : 'neutral'}
            icon={<Icon.Blocked />}
            label={avoided ? 'Avoided' : 'Avoid'}
            name={`Avoid ${system.name}`}
            pressed={avoided}
            onClick={actions.onToggleAvoid}
          />
        </div>
      </NewComponent>

      <FactStrip system={system} colorBy={colorBy} avoided={trip.avoided} />

      {gate && (
        <Well tone="warning" className="space-y-1 text-sm">
          <p className="flex items-center gap-1.5 font-semibold">
            <Icon.Warn aria-hidden className="text-warning" /> Gate kills
          </p>
          <p>
            {GATE_KILLS.kills} kills within {GATE_KILLS.km} km of the {GATE_KILLS.gate} gate, last{' '}
            {GATE_KILLS.minutes} min. Your trip leaves by that gate.
          </p>
          <p className="text-xs text-text-dim">
            From zKillboard. A gate with no kills can still have someone waiting on it.
          </p>
        </Well>
      )}

      <section className="space-y-1.5">
        <Eyebrow>In this system</Eyebrow>
        {hole && (
          <p className="text-sm">
            Open {hole.hub} hole · saves {hole.jumpsSaved} jumps to your next stop
          </p>
        )}
        {fwOf(system) && (
          <p className="text-sm">
            Faction warfare: {FW_FACTIONS[fwOf(system)!.faction]}, {fwOf(system)!.contested}%
            contested
          </p>
        )}
        {incursionRoleOf(system) && (
          <p className="text-sm">Incursion: {incursionRoleOf(system)} system</p>
        )}
        {stations.length === 0 ? (
          <p className="text-sm text-text-dim">No NPC stations.</p>
        ) : (
          <ul className="space-y-2">
            {stations.map((st) => (
              <li key={st.name} className="text-sm">
                <span className="text-accent">{st.name}</span>
                <span className="mt-1 flex flex-wrap gap-1">
                  {st.services.map((sv) => (
                    <Pill key={sv}>{sv}</Pill>
                  ))}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <NewComponent name="SystemLinkRows">
        <div className="divide-y divide-line border-y border-line">
          <label className={cx(LINK_ROW_CLASS, 'cursor-pointer')}>
            <Icon.PiLaunchpad aria-hidden className="text-text-dim" />
            <span className="flex-1">Jump Drive Range from here</span>
            <Checkbox checked={rangeOn} onChange={actions.onToggleRange} />
          </label>
          <a href={`?info=place-${system.id}`} className={cx(LINK_ROW_CLASS, 'group')}>
            <Icon.Info aria-hidden className="text-text-dim" />
            <span className="flex-1">Show info</span>
            <RowCaret />
          </a>
          <ExternalLink
            variant="bare"
            mark="none"
            href={`https://zkillboard.com/system/${system.id}/`}
            className={LINK_ROW_CLASS}
          >
            <Icon.ChargeLoaded aria-hidden className="text-text-dim" />
            <span className="flex-1">zKillboard</span>
            <ExternalMark className="text-text-dim" />
          </ExternalLink>
          <ExternalLink
            variant="bare"
            mark="none"
            href={`https://evemaps.dotlan.net/system/${system.name}`}
            className={LINK_ROW_CLASS}
          >
            <Icon.Location aria-hidden className="text-text-dim" />
            <span className="flex-1">DOTLAN</span>
            <ExternalMark className="text-text-dim" />
          </ExternalLink>
        </div>
      </NewComponent>
    </div>
  );
}

export function SystemDrawer({
  system,
  onClose,
  children,
}: {
  system: MapSystem;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <div className="absolute inset-x-0 bottom-0 z-10 h-1/2 overflow-y-auto rounded-t-md border-t border-line bg-panel px-4 pt-2 pb-4 shadow-2xl">
      <div aria-hidden className="mx-auto mb-2 h-1 w-10 rounded-full bg-line-bright" />
      <div className="mb-3 flex items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold">{system.name}</h2>
          <p className="text-xs text-text-dim">
            <SystemSubtitle system={system} />
          </p>
        </div>
        <IconButton size="md" icon={<Icon.Close />} label="Close" onClick={onClose} />
      </div>
      {children}
    </div>
  );
}
