import type { Meta, StoryObj } from '@storybook/react-vite';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/components/ui';
import { Widget } from '@/features/overview/widgets/Widget';
import { allKindIds, buildView, ensureBuilders } from '@/features/overview/widgets/data/models';
import type { BuildContext } from '@/features/overview/widgets/data/types';
import type { WidgetSize } from '@/features/overview/widgets/kinds';
import type { Widget as WidgetModel } from '@/features/overview/widgets/layout';
import {
  RATTING_NOW,
  rattingFeed,
  rattingJournal,
} from '@/features/overview/widgets/rattingSample';

const meta = {
  title: 'mockups/RattingWidget',
  tags: ['!manifest'],
  parameters: { layout: 'fullscreen' },
  loaders: [() => ensureBuilders(allKindIds())],
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const VIEWS: readonly WidgetModel['view'][] = ['number', 'chart', 'table'];

function Board({
  size,
  range = 30,
  empty = false,
}: {
  size: WidgetSize;
  range?: BuildContext['range'];
  empty?: boolean;
}) {
  const { t } = useTranslation();
  const feed = rattingFeed(empty ? [] : rattingJournal());
  const built = buildView(
    'ratting',
    { ratting: { data: feed, error: false, loading: false } },
    {
      t,
      now: RATTING_NOW,
      range,
      activeCharacterId: 91,
      scopeAll: false,
      notTrainingAlert: false,
    }
  );
  return (
    <div className="mx-auto grid max-w-page gap-3 px-4 pt-3 pb-8">
      <PageHeader title="Overview" meta="Mirae Hask" />
      <div className="grid items-start gap-3">
        {VIEWS.map((view) => (
          <Widget
            key={view}
            widget={{ id: `${size}-${view}`, kind: 'ratting', size, view, scope: 'header' }}
            previewView={built}
          />
        ))}
      </div>
    </div>
  );
}

const PHONE = { viewport: { value: 'mobile1', isRotated: false } } as const;

export const Small: Story = { render: () => <Board size="S" /> };
export const Medium: Story = { render: () => <Board size="M" /> };
export const Large: Story = { render: () => <Board size="L" /> };
export const Full: Story = { render: () => <Board size="F" /> };
export const Phone: Story = { globals: PHONE, render: () => <Board size="M" /> };
export const EmptyMedium: Story = { render: () => <Board size="M" empty /> };
export const PartialCoverage: Story = { render: () => <Board size="M" range={90} /> };
