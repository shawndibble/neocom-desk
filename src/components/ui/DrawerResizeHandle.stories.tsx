import type { Meta, StoryObj } from '@storybook/react-vite';
import { DrawerResizeHandle } from './DrawerResizeHandle';
import { useDrawerResize } from './useDrawerResize';

function Demo() {
  const resize = useDrawerResize({
    min: 120,
    initial: 200,
    step: 24,
    maxFraction: 0.6,
    onDismiss: () => {},
    enabled: true,
  });
  return (
    <div className="relative h-[32rem] w-80 border border-line bg-bg">
      <section
        style={resize.style}
        className="absolute inset-x-0 bottom-0 flex flex-col border-t border-line bg-panel"
      >
        <DrawerResizeHandle resize={resize} label="Resize the panel" />
        <p className="px-3 text-sm text-text-dim">
          Drag the bar, or focus it and use the arrow keys.
        </p>
      </section>
    </div>
  );
}

/** @summary The grab bar atop a drag-to-resize bottom drawer: drag or arrow keys set its height. */
const meta = {
  title: 'ui/DrawerResizeHandle',
  component: Demo,
  tags: ['autodocs'],
  parameters: { layout: 'centered' },
} satisfies Meta<typeof Demo>;

export default meta;
type Story = StoryObj<typeof meta>;

/** @summary A bottom drawer sized by its handle. */
export const Default: Story = {};
