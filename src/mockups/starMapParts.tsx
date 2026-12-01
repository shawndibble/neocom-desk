import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  Button,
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
  ValueList,
  ValueRow,
  useTabsId,
} from '@/components/ui';
import { ExternalLink } from '@/components/ui/ExternalLink';
import { Pill } from '@/components/ui/Pill';
import { Well } from '@/components/ui/Well';
import * as Icon from '@/components/ui/icons';
import { securityStatusColor, shownSecurity } from '@/engine/securityStatus';
import { ACCENT_RGB, WARNING_RGB, allianceColor, fwColor, rampColor } from './starMapColors';
import {
  ACTIVE_SYSTEM,
  ALLIANCES,
  AVOIDED,
  COLOR_BY_LABEL,
  FW_FACTIONS,
  GATE_KILLS,
  HOLES,
  JUMP_DRIVE,
  NEAREST_LABEL,
  REGION_NAMES,
  SERVICES,
  STOPS,
  SYSTEMS,
  SYSTEM_BY_ID,
  TRADE_HUBS,
  TRIP,
  activityOf,
  findNearest,
  fwOf,
  incursionOf,
  regionNameOf,
  sovOf,
  stationsOf,
  type ColorBy,
  type MapSystem,
  type NearestKind,
  type StationService,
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
  initialKind = 'service',
  compact = false,
  onPick,
}: {
  defaultOpen?: boolean;
  compact?: boolean;
  initialKind?: NearestKind;
  onPick: (id: number) => void;
}) {
  const [kind, setKind] = useState<NearestKind>(initialKind);
  const [service, setService] = useState<StationService>('Clone bay');
  const results = useMemo(() => findNearest(ACTIVE_SYSTEM, kind, service), [kind, service]);
  return (
    <Popover defaultOpen={defaultOpen}>
      <PopoverTrigger asChild>
        {compact ? (
          <IconButton size="md" icon={<Icon.Location />} label="Find nearest" />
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
                onClick={() => onPick(r.system.id)}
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

export function TripChip() {
  const names = STOPS.map((id) => SYSTEM_BY_ID.get(id)!.name);
  return (
    <div className="absolute top-2 left-2 flex max-w-[calc(100%-7rem)] flex-wrap items-center gap-x-2 gap-y-0.5 md:max-w-[calc(100%-1rem)] rounded-xs border border-line bg-panel/90 px-2.5 py-1.5 text-sm">
      <span className="font-semibold">{names.join(' → ')}</span>
      <span className="text-text-dim tabular-nums">{TRIP.length - 1} jumps</span>
      <Link to="/travel/route" className="text-accent hover:underline">
        Edit on Route
      </Link>
    </div>
  );
}

function Swatch({ color, ring = false, label }: { color: string; ring?: boolean; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <span
        aria-hidden
        className="inline-block size-2.5 rounded-full"
        style={ring ? { border: `2px solid ${color}` } : { background: color }}
      />
      {label}
    </span>
  );
}

function scaleFor(colorBy: ColorBy): { color: string; label: string; ring?: boolean }[] {
  const faint = '#3a4656';
  switch (colorBy) {
    case 'security':
      return [1, 0.7, 0.5, 0.4, 0.1, -0.5].map((v) => ({
        color: securityStatusColor(v),
        label: v.toFixed(1),
      }));
    case 'sov':
      return [
        ...ALLIANCES.slice(0, 10).map((a) => ({ color: allianceColor(a), label: a })),
        { color: faint, label: 'Empire or none' },
      ];
    case 'kills':
      return [
        { color: faint, label: '0' },
        { color: '#e9d39d', label: '1–2' },
        { color: '#f5b94a', label: '3–5' },
        { color: '#fa965a', label: '6–9' },
        { color: '#ff7369', label: '10+ or any pod' },
      ];
    case 'npc':
      return [0, 40, 150, 420].map((v) => ({
        color: rampColor(v, 420, WARNING_RGB),
        label: v === 420 ? '420+' : String(v),
      }));
    case 'jumps':
      return [0, 50, 250, 900].map((v) => ({
        color: rampColor(v, 900, ACCENT_RGB),
        label: v === 900 ? '900+' : String(v),
      }));
    case 'incursions':
      return [
        { color: '#ff7369', label: 'Incursion' },
        { color: faint, label: 'None' },
      ];
    case 'fw':
      return [
        ...FW_FACTIONS.map((f, i) => ({ color: fwColor(i), label: f })),
        { color: faint, label: 'Not in the war' },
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
  fw: 'Updated 20m ago',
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
            <Swatch key={s.label} color={s.color} label={s.label} />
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

export function JumpDriveBanner() {
  const origin = SYSTEM_BY_ID.get(JUMP_DRIVE.originId)!;
  return (
    <div className="absolute top-2 left-2 flex max-w-[calc(100%-7rem)] flex-wrap items-center gap-x-2 gap-y-1 md:max-w-[calc(100%-1rem)] rounded-xs border border-line bg-panel/90 px-2.5 py-1.5 text-sm">
      <span className="font-semibold">Jump Drive Range from {origin.name}</span>
      <span className="text-text-dim">
        {JUMP_DRIVE.shipClass} · Jump Drive Calibration V · {JUMP_DRIVE.ly.toFixed(1)} LY ·{' '}
        {JUMP_DRIVE.reach.size} systems
      </span>
      <Button size="sm">Hide range</Button>
    </div>
  );
}

function facts(s: MapSystem) {
  const a = activityOf(s);
  const sov = sovOf(s);
  const fw = fwOf(s);
  return { a, sov, fw };
}

export function SystemPanelBody({ system }: { system: MapSystem }) {
  const { a, sov, fw } = facts(system);
  const avoided = AVOIDED.has(system.id);
  const onTrip = TRIP.includes(system.id);
  const isStop = STOPS.includes(system.id);
  const gate = onTrip && system.id === GATE_KILLS.systemId;
  const stations = stationsOf(system);
  const hole = HOLES.find((h) => h.systemId === system.id);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
        <SecurityFigure security={system.security} />
        <span className="text-text-dim">
          {regionNameOf(system)}
          {onTrip && ' · on your trip'}
        </span>
        {avoided && <Pill tone="danger">Avoided</Pill>}
        {TRADE_HUBS.has(system.id) && <Pill tone="accent">Trade hub</Pill>}
      </div>

      <div className="flex flex-wrap gap-2">
        <Button variant="primary">{isStop ? 'Remove stop' : 'Add as stop'}</Button>
        <Button>Set as start</Button>
        <Button>Set waypoint in game</Button>
        <Button>{avoided ? 'Stop avoiding' : 'Avoid'}</Button>
        <Button>Jump Drive Range from here</Button>
      </div>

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

      <section className="space-y-1">
        <Eyebrow>Last hour</Eyebrow>
        <ValueList>
          <ValueRow label="Jumps" value={a.jumps} />
          <ValueRow
            label="Ship kills"
            value={a.shipKills}
            tone={a.shipKills ? 'warning' : 'default'}
          />
          <ValueRow label="Pod kills" value={a.podKills} tone={a.podKills ? 'danger' : 'default'} />
          <ValueRow label="NPC kills" value={a.npcKills} />
        </ValueList>
      </section>

      <section className="space-y-1">
        <Eyebrow>Who holds it</Eyebrow>
        <ValueList>
          <ValueRow label="Sov" value={sov ?? 'Empire space'} />
          {fw && (
            <ValueRow
              label="Faction warfare"
              value={`${FW_FACTIONS[fw.faction]}, ${fw.contested}% contested`}
            />
          )}
          {incursionOf(system) && (
            <ValueRow label="Incursion" value="Staging nearby" tone="danger" />
          )}
        </ValueList>
      </section>

      <section className="space-y-1">
        <Eyebrow>In this system</Eyebrow>
        {hole && (
          <p className="text-sm">
            Open {hole.hub} hole · saves {hole.jumpsSaved} jumps to your next stop
          </p>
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

      <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-line pt-3 text-sm">
        <a href={`?info=place-${system.id}`} className="text-accent hover:underline">
          Show info
        </a>
        <ExternalLink href={`https://zkillboard.com/system/${system.id}/`}>zKillboard</ExternalLink>
        <ExternalLink href={`https://evemaps.dotlan.net/system/${system.name}`}>
          DOTLAN
        </ExternalLink>
      </div>
    </div>
  );
}

export function PhoneSystemDrawer({ system }: { system: MapSystem }) {
  return (
    <div className="absolute inset-x-0 bottom-0 z-10 max-h-[55%] overflow-y-auto rounded-t-md border-t border-line bg-panel px-4 pt-2 pb-4 shadow-2xl">
      <div aria-hidden className="mx-auto mb-2 h-1 w-10 rounded-full bg-line-bright" />
      <h2 className="mb-2 text-base font-semibold">{system.name}</h2>
      <SystemPanelBody system={system} />
    </div>
  );
}
