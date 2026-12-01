import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { Button, Popover, PopoverContent, PopoverTrigger, SlideOver } from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { useIsPhone } from '@/lib/useIsPhone';
import { NewComponent } from './NewComponent';
import { StarMapCanvas, type MapFocus } from './StarMapCanvas';
import {
  ColorBySelect,
  FindNearest,
  JumpDriveBanner,
  MapLegend,
  MapSearch,
  PhoneSystemDrawer,
  SystemPanelBody,
  TravelChrome,
  TripChip,
  type LayerAge,
} from './starMapParts';
import { JUMP_DRIVE, SYSTEM_BY_ID, systemNamed, type ColorBy } from './starMapFixtures';

interface MockupProps {
  colorBy?: ColorBy;
  age?: LayerAge;
  focus?: MapFocus;
  selected?: string;
  jumpDrive?: boolean;
  showTrip?: boolean;
  findOpen?: boolean;
}

function StarMapMockup({
  colorBy: initialColorBy = 'security',
  age = 'fresh',
  focus: initialFocus = 'trip',
  selected: initialSelected,
  jumpDrive = false,
  showTrip = true,
  findOpen = false,
}: MockupProps) {
  const isPhone = useIsPhone();
  const [colorBy, setColorBy] = useState<ColorBy>(initialColorBy);
  const [focus, setFocus] = useState<MapFocus>(initialFocus);
  const [selectedId, setSelectedId] = useState<number | null>(
    initialSelected ? systemNamed(initialSelected).id : jumpDrive ? JUMP_DRIVE.originId : null
  );
  const pick = (id: number) => {
    setSelectedId(id);
    setFocus(id);
  };
  const selected = selectedId === null ? null : SYSTEM_BY_ID.get(selectedId)!;
  const legend = (
    <MapLegend
      colorBy={colorBy}
      age={age}
      jumpDrive={jumpDrive}
      showTrip={showTrip && !jumpDrive}
    />
  );

  return (
    <TravelChrome>
      <NewComponent name="StarMap">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <MapSearch onPick={pick} />
            <ColorBySelect value={colorBy} onChange={setColorBy} />
            <FindNearest defaultOpen={findOpen} compact={isPhone} onPick={pick} />
          </div>
          <StarMapCanvas
            className="h-[calc(100dvh-16rem)] min-h-[24rem] md:h-[calc(100dvh-19rem)] md:min-h-[28rem]"
            colorBy={age === 'loading' ? null : colorBy}
            focus={focus}
            selectedId={selectedId}
            onSelect={setSelectedId}
            jumpDrive={jumpDrive}
            showTrip={showTrip && !jumpDrive}
            overlay={
              <>
                {jumpDrive ? <JumpDriveBanner /> : showTrip && <TripChip />}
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
                {isPhone && selected && <PhoneSystemDrawer system={selected} />}
              </>
            }
          />
          {!isPhone && legend}
        </div>
      </NewComponent>
      {!isPhone && (
        <SlideOver
          open={selected !== null}
          onClose={() => setSelectedId(null)}
          title={selected?.name ?? ''}
          closeOnBack={false}
        >
          {selected && <SystemPanelBody system={selected} />}
        </SlideOver>
      )}
    </TravelChrome>
  );
}

const NEW_COMPONENTS =
  'New components in this mockup: StarMap (canvas map, camera, zoom buttons, trip chip), MapSearch, Color by select, FindNearest popover, MapLegend, SystemPanel (a SlideOver body), PhoneSystemDrawer, JumpDriveBanner.';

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
        component: `Travel › Map, a second view of the Route Safety trip. ${NEW_COMPONENTS}`,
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
  args: { selected: 'Uedama' },
  parameters: about('A route system with Gate kills selected: the panel opens as a SlideOver.'),
};

export const AvoidedSystem: Story = {
  args: { selected: 'Rancer', focus: systemNamed('Rancer').id, colorBy: 'kills' },
  parameters: about(
    'An avoided system: ringed and slashed on the map, Stop avoiding in the panel.'
  ),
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
  parameters: about('Sov holder by alliance, with a ten-largest legend.'),
};

export const ColorByKills: Story = {
  args: { colorBy: 'kills' },
  parameters: about('Last-hour ship and pod kills: Kill heat tint, size grows with the count.'),
};

export const ColorByNpcKills: Story = {
  args: { colorBy: 'npc', focus: 'all' },
  parameters: about('Last-hour NPC kills: one hue, dark to light.'),
};

export const ColorByJumps: Story = {
  args: { colorBy: 'jumps' },
  parameters: about('Last-hour jumps (traffic): one hue, dark to light.'),
};

export const ColorByIncursions: Story = {
  args: { colorBy: 'incursions', focus: 'all' },
  parameters: about('Incursions.'),
};

export const ColorByFactionWarfare: Story = {
  args: { colorBy: 'fw', focus: systemNamed('Tama').id, showTrip: false },
  parameters: about('Faction warfare: occupier colour, contested % beside the name.'),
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
  args: { jumpDrive: true, focus: systemNamed('Tama').id },
  parameters: about('Jump Drive Range from Tama for a Dreadnought at JDC V.'),
};

export const FindNearestOpen: Story = {
  args: { findOpen: true, focus: 'active', showTrip: false },
  parameters: about('Find nearest: station with a Clone bay from the Current System.'),
};

export const TripPhone: Story = { ...Trip, ...PHONE };
export const SystemPanelPhone: Story = { ...SystemPanel, ...PHONE };
export const FindNearestPhone: Story = { ...FindNearestOpen, ...PHONE };
export const JumpDriveRangePhone: Story = { ...JumpDriveRange, ...PHONE };
