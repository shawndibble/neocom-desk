import type { Meta, StoryObj } from '@storybook/react-vite';
import * as Icon from '@/components/ui/icons';
import { FleetGlyph } from './fleetOpsShell';

const OPTIONS = [
  { name: 'Three ships (mocked)', Glyph: FleetGlyph },
  { name: 'Broadcast', Glyph: Icon.ScheduledPush },
  { name: 'All characters', Glyph: Icon.AllCharacters },
  { name: 'Social', Glyph: Icon.Social },
];

const NEIGHBOURS = [
  { name: 'Calendar', Glyph: Icon.NavCalendar },
  { name: 'Contacts', Glyph: Icon.NavContacts },
  { name: 'Ships', Glyph: Icon.NavShips },
];

function Options() {
  return (
    <div className="flex flex-wrap gap-4 p-4">
      {OPTIONS.map(({ name, Glyph }) => (
        <figure key={name} className="w-52 rounded-xs border border-line bg-panel p-2 text-sm">
          <figcaption className="mb-2 text-xs text-text-dim">{name}</figcaption>
          {[{ name: 'Fleets', Glyph }, ...NEIGHBOURS].map((row) => (
            <div key={row.name} className="flex items-center gap-2 py-1.5">
              <row.Glyph aria-hidden="true" size={Icon.ICON_SIZE.sm} />
              <span>{row.name}</span>
            </div>
          ))}
          <div className="mt-2 flex justify-center border-t border-line pt-3">
            <Glyph aria-hidden="true" size={48} />
          </div>
        </figure>
      ))}
    </div>
  );
}

const meta = {
  title: 'mockups/FleetShellNavIcons',
  tags: ['!manifest'],
  parameters: { layout: 'fullscreen' },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const IconOptions: Story = {
  parameters: {
    docs: { description: { story: '@summary Fleets icon choices beside its rail neighbours.' } },
  },
  render: () => <Options />,
};
