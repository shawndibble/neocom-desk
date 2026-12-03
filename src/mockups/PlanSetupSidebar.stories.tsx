import { useState, type ReactNode } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Eyebrow, PageHeader, Panel, SlideOver, StatChip, StatChips } from '@/components/ui';
import type { BuildPlanRecord } from '@/db';
import { PlanBuildLocationFields } from '@/features/industry/PlanBuildLocationFields';
import { PlanPricingFields } from '@/features/industry/PlanPricingFields';
import { PlanReactionFields } from '@/features/industry/PlanReactionFields';
import type { PlanPatch } from '@/features/industry/planPatch';
import { PlanSetupStrip } from '@/features/industry/PlanSetupStrip';
import { DEFAULT_TRADE_HUB } from '@/market/hubs';
import { FACILITY_PRESETS } from '@/engine/industry/types';
import { db } from '@/db';
import { ESI_REGISTRY } from '@/esi/registry';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { NewComponent } from './NewComponent';

type SectionId = 'where' | 'reactions' | 'prices';

const SUMMARY: Record<SectionId, { label: string; value: string }> = {
  where: { label: 'Build at', value: 'K2-18 R&D · Raitaru · Badivefi (0.4)' },
  reactions: { label: 'Reactions at', value: 'Amamake Reactor · Athanor' },
  prices: { label: 'Prices', value: 'Jita · Buy now at 90%' },
};

const JITA = DEFAULT_TRADE_HUB;

const SAMPLE_PLAN: BuildPlanRecord = {
  id: 'mockup-plan',
  characterId: 1,
  name: 'Ishtar',
  blueprintTypeID: 12006,
  runs: 10,
  me: 10,
  te: 20,
  facility: 'raitaru',
  rigFit: ['meT2', 'teT1', 'none'],
  security: 'lowsec',
  hubId: 'jita',
  buildSystemId: 30003888,
  buildSystemName: 'Badivefi',
  buildLocationName: 'K2-18 R&D',
  facilityTaxPct: 1.5,
  materialPricePct: 90,
  includeReactions: true,
  reactionBuildSystemId: 30002537,
  reactionBuildSystemName: 'Amamake',
  reactionBuildLocationName: 'Amamake Reactor',
  reactionFacility: 'athanor',
  updatedAt: 0,
};

const RESERVE_PANEL_ROOM = 'min-[80rem]:[body:has([data-slide-over=right])_&]:pr-[26rem]';

function PlanBackdrop({ onOpen }: { onOpen: () => void }) {
  return (
    <div className={`mx-auto max-w-page space-y-4 px-4 pt-4 ${RESERVE_PANEL_ROOM}`}>
      <PageHeader title="Ishtar" meta={<span className="text-xs text-text-dim">Build Plan</span>} />
      <Panel title="10 runs · 10 units">
        <StatChips>
          <StatChip label="Profit" value="+48.6M ISK" tone="success" emphasis />
          <StatChip label="Cost" value="231.4M ISK" />
          <StatChip label="Revenue" value="280.0M ISK" />
          <StatChip label="Margin" value="17.4%" />
          <StatChip label="Time" value="2d 4h" />
        </StatChips>
        <div className="-mx-4 -mb-4 mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-line bg-bg/40 px-4 py-2 text-xs text-text-dim">
          <PlanSetupStrip
            panelOpen={false}
            onEdit={onOpen}
            plan={SAMPLE_PLAN}
            activity="manufacturing"
            hub={JITA}
            facilityPreset={FACILITY_PRESETS.raitaru}
            buildSystemName="Badivefi"
            buildLocationName="K2-18 R&D"
            includeReactions
            reactionBuildSystemName="Amamake"
            reactionBuildLocationName="Amamake Reactor"
            reactionsInHighsec={false}
            resolvedMe={10}
            resolvedTe={20}
            lacksBlueprintRow={false}
          />
        </div>
      </Panel>
      <Panel title="Materials">
        <div className="space-y-2 text-sm">
          {[
            ['Tritanium', '1,240,000', '4.50', '5,580,000'],
            ['Pyerite', '312,000', '9.90', '3,088,800'],
            ['Mexallon', '98,400', '58.50', '5,756,400'],
            ['Ishtar Blueprint', '1', '41,000,000', '8,200,000'],
          ].map(([name, qty, price, total]) => (
            <div key={name} className="grid grid-cols-4 gap-2 border-b border-line pb-2">
              <span>{name}</span>
              <span className="text-right tabular-nums text-text-dim">{qty}</span>
              <span className="text-right tabular-nums">{price}</span>
              <span className="text-right tabular-nums">{total}</span>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}

function SetupSection({
  id,
  openedAt,
  carries,
  children,
}: {
  id: SectionId;
  openedAt: SectionId | null;
  carries?: boolean;
  children: ReactNode;
}) {
  return (
    <NewComponent name="PlanSetupSection">
      <section
        ref={(el) => {
          if (el && openedAt === id && id !== 'where') el.scrollIntoView({ block: 'start' });
        }}
        aria-labelledby={`setup-${id}-title`}
        className="scroll-mt-2"
      >
        <div className="flex items-baseline justify-between gap-3 border-b border-line pb-1">
          <Eyebrow as="h3" id={`setup-${id}-title`}>
            {SUMMARY[id].label}
          </Eyebrow>
          <span className="min-w-0 truncate text-xs text-text">{SUMMARY[id].value}</span>
        </div>
        {carries && (
          <p className="mt-1 text-[0.6875rem] text-text-dim">New plans start with these.</p>
        )}
        <div className="mt-2">{children}</div>
      </section>
    </NewComponent>
  );
}

function SetupPanel({ section, onClose }: { section: SectionId | null; onClose: () => void }) {
  const [plan, setPlan] = useState<BuildPlanRecord>(SAMPLE_PLAN);
  const update = (patch: PlanPatch) => setPlan((current) => ({ ...current, ...patch }));
  return (
    <SlideOver
      open={section !== null}
      onClose={onClose}
      title="Plan setup"
      subtitle="Ishtar · 10 runs · changes apply as you edit"
    >
      <div className="space-y-5 p-4">
        <SetupSection id="where" openedAt={section} carries>
          <div className="flex flex-col gap-3">
            <PlanBuildLocationFields
              plan={plan}
              activity="manufacturing"
              hub={JITA}
              facilityPreset={FACILITY_PRESETS[plan.facility]}
              buildSystem={{ id: 30003888, name: 'Badivefi' }}
              buildLocationName={plan.buildLocationName ?? null}
              costIndexMissing={false}
              snapshot={null}
              update={update}
              movePlan={update}
            />
          </div>
        </SetupSection>

        <SetupSection id="reactions" openedAt={section} carries>
          <PlanReactionFields
            plan={plan}
            includeReactions={plan.includeReactions ?? false}
            reactionBuildSystem={{ id: 30002537, name: 'Amamake' }}
            reactionBuildLocationName="Amamake Reactor"
            reactionsInHighsec={false}
            update={update}
            toggleIncludeReactions={(includeReactions) => update({ includeReactions })}
          />
        </SetupSection>

        <SetupSection id="prices" openedAt={section} carries>
          <PlanPricingFields plan={plan} update={update} />
        </SetupSection>
      </div>
    </SlideOver>
  );
}

function Mockup({ initial }: { initial: SectionId | null }) {
  const [section, setSection] = useState<SectionId | null>(initial);
  return (
    <>
      <PlanBackdrop onOpen={() => setSection('where')} />
      <SetupPanel section={section} onClose={() => setSection(null)} />
    </>
  );
}

const meta = {
  title: 'mockups/PlanSetupSidebar',
  tags: ['!manifest'],
  parameters: { layout: 'fullscreen' },
  loaders: [
    async () => {
      await db.tokens.put({
        characterId: SAMPLE_PLAN.characterId,
        accessToken: 'mockup',
        refreshToken: 'mockup',
        expiresAt: 0,
        scopes: [ESI_REGISTRY.getCharacterSearch.scope],
      });
      useActiveCharacter.setState({
        activeCharacterId: SAMPLE_PLAN.characterId,
        hydrated: true,
      });
      return {};
    },
  ],
  render: () => <Mockup initial={null} />,
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const Closed: Story = {};

export const Open: Story = { render: () => <Mockup initial="where" /> };

export const OpenScrolledToPrices: Story = { render: () => <Mockup initial="prices" /> };

export const Phone: Story = {
  render: () => <Mockup initial="where" />,
  globals: { viewport: { value: 'mobile1', isRotated: false } },
};
