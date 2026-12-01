import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { Button, Popover, PopoverContent, PopoverTrigger, SlideOver } from '@/components/ui';
import { Toast } from '@/components/ui/Toast';
import * as Icon from '@/components/ui/icons';
import { useIsDesktop } from '@/lib/useIsDesktop';
import { useIsPhone } from '@/lib/useIsPhone';
import { NewComponent } from './NewComponent';
import { StarMapCanvas, type MapFocus } from './StarMapCanvas';
import {
  ColorBySelect,
  FindNearest,
  JumpDriveChip,
  MapLegend,
  MapSearch,
  SystemDrawer,
  SystemPanelBody,
  SystemSubtitle,
  TravelChrome,
  TripChip,
  type LayerAge,
  type SystemActions,
} from './starMapParts';
import {
  ACTIVE_SYSTEM,
  INITIAL_TRIP,
  NO_TRIP,
  SYSTEM_BY_ID,
  jumpDriveFrom,
  makeTrip,
  systemNamed,
  type ColorBy,
  type JumpDrive,
  type ShipClass,
  type Trip as TripState,
} from './starMapFixtures';

interface MockupProps {
  colorBy?: ColorBy;
  age?: LayerAge;
  focus?: MapFocus;
  selected?: string;
  rangeFrom?: string;
  showTrip?: boolean;
  findOpen?: boolean;
}

const DEFAULT_CLASS: ShipClass = 'Carrier, dread, FAX';

function StarMapMockup({
  colorBy: initialColorBy = 'security',
  age = 'fresh',
  focus: initialFocus = 'trip',
  selected: initialSelected,
  rangeFrom,
  showTrip = true,
  findOpen = false,
}: MockupProps) {
  const isPhone = useIsPhone();
  const isDesktop = useIsDesktop();
  const [colorBy, setColorBy] = useState<ColorBy>(initialColorBy);
  const [focus, setFocus] = useState<MapFocus>(initialFocus);
  const [trip, setTrip] = useState<TripState>(showTrip ? INITIAL_TRIP : NO_TRIP);
  const [jumpDrive, setJumpDrive] = useState<JumpDrive | null>(
    rangeFrom ? jumpDriveFrom(systemNamed(rangeFrom).id, DEFAULT_CLASS) : null
  );
  const [selectedId, setSelectedId] = useState<number | null>(
    initialSelected ? systemNamed(initialSelected).id : null
  );
  const [toast, setToast] = useState<{ message: string; n: number } | null>(null);
  const say = (message: string) => setToast((t) => ({ message, n: (t?.n ?? 0) + 1 }));

  const pick = (id: number) => {
    setSelectedId(id);
    setFocus(id);
  };
  const selected = selectedId === null ? null : SYSTEM_BY_ID.get(selectedId)!;
  const replan = (stops: number[], avoided = trip.avoided) => setTrip(makeTrip(stops, avoided));
  const withStart = trip.stops.length > 0 ? trip.stops : [ACTIVE_SYSTEM];

  const actions = (id: number): SystemActions => ({
    onAddStop: () => replan([...withStart.filter((s) => s !== id), id]),
    onRemoveStop: () => replan(trip.stops.filter((s) => s !== id)),
    onSetStart: () => replan([id, ...trip.stops.slice(1).filter((s) => s !== id)]),
    onWaypoint: () => say('Destination set in game (mock)'),
    onToggleAvoid: () => {
      const next = new Set(trip.avoided);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      replan(trip.stops, next);
    },
    onToggleRange: () =>
      setJumpDrive((jd) =>
        jd?.originId === id ? null : jumpDriveFrom(id, jd?.shipClass ?? DEFAULT_CLASS)
      ),
  });

  const panel = selected && (
    <SystemPanelBody
      system={selected}
      trip={trip}
      colorBy={colorBy}
      rangeOn={jumpDrive?.originId === selected.id}
      actions={actions(selected.id)}
    />
  );
  const tripShown = trip.stops.length > 1;
  const legend = (
    <MapLegend colorBy={colorBy} age={age} jumpDrive={jumpDrive !== null} showTrip={tripShown} />
  );

  return (
    <TravelChrome>
      <NewComponent name="StarMap">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <MapSearch onPick={pick} />
            <ColorBySelect value={colorBy} onChange={setColorBy} />
            <FindNearest
              defaultOpen={findOpen}
              compact={isPhone}
              avoided={trip.avoided}
              onPick={pick}
            />
          </div>
          <StarMapCanvas
            className="h-[calc(100dvh-16rem)] min-h-[24rem] md:h-[calc(100dvh-19rem)] md:min-h-[28rem]"
            colorBy={age === 'loading' ? null : colorBy}
            focus={focus}
            selectedId={selectedId}
            onSelect={(id) => (id === null ? setSelectedId(null) : pick(id))}
            trip={trip}
            jumpDrive={jumpDrive}
            drawerOpen={!isDesktop && selected !== null}
            overlay={
              <>
                {jumpDrive ? (
                  <JumpDriveChip
                    jumpDrive={jumpDrive}
                    onShipClass={(c) => setJumpDrive(jumpDriveFrom(jumpDrive.originId, c))}
                    onClear={() => setJumpDrive(null)}
                  />
                ) : (
                  tripShown && (
                    <TripChip
                      trip={trip}
                      onEdit={() => say('Opens the Route tab with this trip')}
                    />
                  )
                )}
                {isPhone && (
                  <div className="absolute top-2 right-2">
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button size="sm">
                          Legend
                          <Icon.Expanded />
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent
                        aria-label="Legend"
                        align="end"
                        className="w-[min(20rem,calc(100vw-2rem))] p-3"
                      >
                        {legend}
                      </PopoverContent>
                    </Popover>
                  </div>
                )}
                {!isDesktop && selected && (
                  <SystemDrawer system={selected} onClose={() => setSelectedId(null)}>
                    {panel}
                  </SystemDrawer>
                )}
              </>
            }
          />
          {!isPhone && legend}
        </div>
      </NewComponent>
      {isDesktop && (
        <SlideOver
          open={selected !== null}
          onClose={() => setSelectedId(null)}
          title={selected?.name ?? ''}
          subtitle={selected && <SystemSubtitle system={selected} />}
          closeOnBack={false}
        >
          {panel}
        </SlideOver>
      )}
      {toast && <Toast message={toast.message} instance={toast.n} onClose={() => setToast(null)} />}
    </TravelChrome>
  );
}

const NEW_COMPONENTS =
  'New components in this mockup: StarMap (canvas map, camera, zoom buttons, trip chip), MapSearch, Color by select, FindNearest popover, MapLegend, SystemPanel (SlideOver body from lg up, SystemDrawer below lg), ActionTile, SystemLinkRows, JumpDriveChip.';

const meta = {
  title: 'mockups/StarMap',
  tags: ['!manifest'],
  component: StarMapMockup,
  parameters: {
    layout: 'fullscreen',
    shell: {
      path: '/travel/route',
      scopes: [
        'esi-wallet.read_character_wallet.v1',
        'esi-characters.read_loyalty.v1',
        'esi-characters.read_standings.v1',
      ],
    },
    docs: {
      description: {
        component: `Travel › Map, a second view of the Route Safety trip. Every control works on story state. ${NEW_COMPONENTS}`,
      },
    },
  },
} satisfies Meta<typeof StarMapMockup>;

export default meta;
type Story = StoryObj<typeof meta>;

const PHONE = { globals: { viewport: { value: 'mobile1', isRotated: false } } } as const;
const about = (story: string) => ({ docs: { description: { story } } });

export const Trip: Story = {
  args: {},
  parameters: about('A trip of Jita → Dodixie → Amarr, fitted to the screen, Color by Security.'),
};

export const NoTrip: Story = {
  args: { focus: 'active', showTrip: false },
  parameters: about('No trip: opens centred on the active Character.'),
};

export const Universe: Story = {
  args: { focus: 'all' },
  parameters: about('All of New Eden at the widest zoom: region names, no system names.'),
};

export const SystemPanel: Story = {
  args: { selected: 'Uedama', focus: systemNamed('Uedama').id },
  parameters: about(
    'A route system with Gate kills selected: its gate links drawn bold, every neighbour named.'
  ),
};

export const AvoidedSystem: Story = {
  args: { selected: 'Rancer', focus: systemNamed('Rancer').id, colorBy: 'kills' },
  parameters: about('An avoided system: ringed and slashed on the map, the Avoided tile pressed.'),
};

export const TheraHole: Story = {
  args: { selected: 'Oursulaert', focus: systemNamed('Oursulaert').id },
  parameters: about('A Thera hole exit: dashed ring and its hub in the label.'),
};

export const AnsiblexLines: Story = {
  args: { focus: systemNamed('1DQ1-A').id, colorBy: 'sov', showTrip: false },
  parameters: about('Ansiblex lines from this device’s list, over Sov holder.'),
};

export const ColorBySov: Story = {
  args: { colorBy: 'sov', focus: 'all' },
  parameters: about(
    'Sov holder: the ten largest holders in their own hue, the rest grey, no sov an empty ring.'
  ),
};

export const ColorByKills: Story = {
  args: { colorBy: 'kills' },
  parameters: about(
    'Last-hour ship and pod kills on the shared count scale; any pod kill adds a red ring.'
  ),
};

export const ColorByNpcKills: Story = {
  args: { colorBy: 'npc', focus: 'all' },
  parameters: about('Last-hour NPC kills on the shared count scale.'),
};

export const ColorByJumps: Story = {
  args: { colorBy: 'jumps' },
  parameters: about('Last-hour jumps on the shared count scale.'),
};

export const ColorByIncursions: Story = {
  args: { colorBy: 'incursions', focus: systemNamed('Tannolen').id, showTrip: false },
  parameters: about('Incursions: one colour per system role.'),
};

export const ColorByFactionWarfare: Story = {
  args: { colorBy: 'fw', focus: systemNamed('Tama').id, showTrip: false },
  parameters: about('Faction warfare: occupier hue, contested shown as a ring in quarters.'),
};

export const CloudJumps: Story = {
  args: { colorBy: 'jumps', focus: 'all' },
  parameters: about('Universe zoom, Color by Jumps: heat clouds instead of thousands of dots.'),
};

export const CloudKills: Story = {
  args: { colorBy: 'kills', focus: 'all' },
  parameters: about('Universe zoom, Color by Ship and pod kills: heat clouds.'),
};

export const StaleLayer: Story = {
  args: { colorBy: 'kills', age: 'stale' },
  parameters: about('A layer whose last fetch is two hours old, refreshing.'),
};

export const LoadingLayer: Story = {
  args: { colorBy: 'kills', age: 'loading' },
  parameters: about('A layer still loading: systems grey, never zero.'),
};

export const JumpDriveRange: Story = {
  args: { rangeFrom: 'Tama', selected: 'Tama', focus: systemNamed('Tama').id, showTrip: false },
  parameters: about('Jump Drive Range from Tama: ship class picked in the chip, Clear range.'),
};

export const FindNearestOpen: Story = {
  args: { findOpen: true, focus: 'active', showTrip: false },
  parameters: about('Find nearest: station with a Clone bay from the Current System.'),
};

export const TripPhone: Story = { ...Trip, ...PHONE };
export const SystemPanelPhone: Story = { ...SystemPanel, ...PHONE };
export const FindNearestPhone: Story = { ...FindNearestOpen, ...PHONE };
export const JumpDriveRangePhone: Story = { ...JumpDriveRange, ...PHONE };
