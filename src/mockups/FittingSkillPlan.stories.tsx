import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  Button,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from '@/components/ui';
import { inlineLinkClassName } from '@/components/ui/controlStyles';
import { StatsScopePanel, StatsScopeTrigger } from '@/features/fittings/StatsScopePanels';
import { PanelSection } from '@/features/fittings/stats/StatSection';
import { statRowClassName, STAT_EYEBROW } from '@/features/fittings/statKit';
import { NewComponent } from './NewComponent';

const PILOT = 'Kaska Vorn';
const PLAN = 'Loki DPS';

const PLANS = [
  { id: 'loki', name: PLAN, detail: '14 levels · 9d 4h' },
  { id: 'logi', name: 'Logistics V', detail: '6 levels · 31d 2h' },
  { id: 'drones', name: 'Drone basics', detail: 'all trained' },
];

const FIGURES = [
  { label: 'Damage per second', own: '412', plan: '486' },
  { label: 'Effective hit points', own: '38,900', plan: '43,100' },
  { label: 'Capacitor', own: 'Lasts 4m 10s', plan: 'Stable at 31%' },
  { label: 'CPU', own: '512 / 498 tf', plan: '509 / 525 tf' },
];

interface SceneProps {
  offerPlans: boolean;
  initialPlan?: string;
}

function Scene({ offerPlans, initialPlan }: SceneProps) {
  const [choice, setChoice] = useState(initialPlan ?? 'character');
  const plan = PLANS.find((entry) => entry.id === choice);
  const base =
    choice === 'all0' ? 'All 0' : choice === 'allV' ? 'All V' : plan ? plan.name : 'Own skills';

  const planGroup = offerPlans && (
    <>
      <SelectSeparator />
      <NewComponent name="Plans">
        <SelectGroup>
          <SelectLabel>Own skills plus a plan</SelectLabel>
          {PLANS.map((entry) => (
            <SelectItem key={entry.id} value={entry.id}>
              <span className="flex w-full items-baseline justify-between gap-4">
                <span>{entry.name}</span>
                <span className="text-xs text-text-dim">{entry.detail}</span>
              </span>
            </SelectItem>
          ))}
        </SelectGroup>
      </NewComponent>
    </>
  );

  return (
    <div className="min-h-screen bg-bg p-4">
      <div className="max-w-sm rounded-xs border border-line bg-panel/85">
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2 text-xs">
          <StatsScopeTrigger label="Pilot" open onClick={() => {}}>
            {plan ? (
              <>
                <span className="text-accent">after {plan.name}</span>
                <span className="text-warning"> · 3 missing</span>
              </>
            ) : (
              <span className="text-warning">3 missing</span>
            )}
          </StatsScopeTrigger>
          <StatsScopeTrigger label="Situation" open={false} onClick={() => {}}>
            No weather
          </StatsScopeTrigger>
        </div>
        {FIGURES.map((figure) => (
          <div key={figure.label} className={`${statRowClassName()} justify-between px-3`}>
            <span className={STAT_EYEBROW}>{figure.label}</span>
            <span className="tabular-nums">{plan?.id === 'loki' ? figure.plan : figure.own}</span>
          </div>
        ))}
      </div>

      <StatsScopePanel
        open
        onClose={() => {}}
        title="Pilot"
        subtitle={plan ? `${PILOT}, after ${plan.name}` : `${PILOT}, own skills`}
        returnFocusFallback={() => null}
      >
        <div className="space-y-2 border-b border-line px-3 py-2">
          <div className="flex items-center gap-2 text-xs">
            <Button size="sm">Implants: none</Button>
            <Select value={choice} onValueChange={setChoice}>
              <SelectTrigger
                aria-label="Skills"
                size="sm"
                active={choice !== 'character'}
                className="min-w-0 flex-1"
              >
                <span className="min-w-0 truncate">
                  <span className="text-text-dim">Skills: </span>
                  <SelectValue>{plan ? `Own + ${base}` : base}</SelectValue>
                </span>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="character">Own skills</SelectItem>
                <SelectItem value="all0">All 0</SelectItem>
                <SelectItem value="allV">All V</SelectItem>
                {planGroup}
                <SelectSeparator />
                <SelectItem value="custom">Custom levels</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {plan && (
            <NewComponent name="Applied plan line">
              <p className="text-xs text-text-dim">
                {plan.id === 'loki'
                  ? '14 levels added, 9d 4h of training. Covers all 3 missing skills. '
                  : `${plan.detail}. `}
                <button type="button" className={inlineLinkClassName}>
                  Open plan
                </button>
              </p>
            </NewComponent>
          )}
        </div>
        <div className="border-b border-line px-3 py-2">
          <Button variant="warning">Missing 3 skills · 2d 6h</Button>
        </div>
        <PanelSection id="whatToTrain" title="What to train">
          <p className="text-xs text-text-dim">
            {choice === 'character'
              ? '(Ranked list of skills, as today)'
              : "Clear the skill overrides to rank skills. Each +1 level is counted from the Character's real skills."}
          </p>
        </PanelSection>
      </StatsScopePanel>
    </div>
  );
}

const meta = {
  title: 'mockups/FittingSkillPlan',
  tags: ['!manifest'],
  component: Scene,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof Scene>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Today: Story = { args: { offerPlans: false } };

export const PickPlan: Story = { args: { offerPlans: true } };

export const Applied: Story = { args: { offerPlans: true, initialPlan: 'loki' } };
