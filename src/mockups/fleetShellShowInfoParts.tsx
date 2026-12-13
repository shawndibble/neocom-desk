import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import {
  CharacterAvatar,
  entityLinkClassName,
  FilterChip,
  IconButton,
  Modal,
  StatChip,
  StatChips,
  TabPanel,
  Tabs,
  useTabsId,
  type TabItem,
} from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { CorporationLogoGlyph } from '@/features/character/CorporationLogoGlyph';
import { allianceLogoUrl } from '@/lib/eveImages';
import { useIsPhone } from '@/lib/useIsPhone';
import type { InfoSubject } from './fleetShellShowInfoFixtures';
import { FleetGlyph } from './fleetOpsShell';
import { NewComponent } from './NewComponent';

const KINDS = ['All', 'Wallet', 'Contracts', 'Mail', 'Kills', 'Fleet ops'] as const;

interface FlownTogether {
  readonly id: string;
  readonly title: string;
  readonly when: string;
  readonly detail: string;
}

const FLOWN: readonly FlownTogether[] = [
  {
    id: 'op-1',
    title: 'Home defence: Ferox roam',
    when: 'Today',
    detail: 'Mira 66 min in a Claymore · you 74 min',
  },
  {
    id: 'op-5',
    title: 'Structure bash: Fountain',
    when: 'Tue 8 Dec',
    detail: 'Mira 54 min in a Claymore · you 60 min',
  },
  {
    id: 'op-5',
    title: 'Gate camp, Y-2ANO',
    when: 'Sat 5 Dec',
    detail: 'Mira 48 min in a Claymore · you 48 min',
  },
];

function FleetInteractions() {
  const [kind, setKind] = useState<(typeof KINDS)[number]>('Fleet ops');
  return (
    <NewComponent name="FleetInteractionKind">
      <div className="space-y-3">
        <div role="group" aria-label="Kind" className="flex flex-wrap gap-2">
          {KINDS.map((id) => (
            <FilterChip key={id} label={id} selected={kind === id} onToggle={() => setKind(id)} />
          ))}
        </div>
        <StatChips>
          <StatChip label="Ops together" value="4" emphasis />
          <StatChip label="First flown" value="Nov 2026" />
        </StatChips>
        <ul className="divide-y divide-line text-sm">
          {FLOWN.map((row) => (
            <li key={row.title} className="flex flex-wrap justify-between gap-x-3 py-2">
              <span className="min-w-0">
                <Link to={`/fleets/${row.id}`} className={entityLinkClassName()}>
                  {row.title}
                </Link>
                <span className="block text-xs text-text-dim">{row.detail}</span>
              </span>
              <span className="text-xs text-text-dim">{row.when}</span>
            </li>
          ))}
        </ul>
      </div>
    </NewComponent>
  );
}

export function FleetShowInfo({
  subject,
  initialTab,
  boss = false,
}: {
  subject: InfoSubject;
  initialTab: string;
  boss?: boolean;
}) {
  const { t } = useTranslation();
  const tabsId = useTabsId();
  const isPhone = useIsPhone();
  const [open, setOpen] = useState(true);
  const [tab, setTab] = useState(initialTab);
  const labels = {
    character: t('publicInfo.characterTab'),
    corporation: t('publicInfo.corporationTab'),
    alliance: t('publicInfo.allianceTab'),
    employment: t('publicInfo.employmentTab'),
    interactions: t('interactions.tab'),
  };
  const tabs: TabItem[] = subject.tabs.map((id) => ({ id, label: labels[id] }));

  return (
    <Modal
      open={open}
      onClose={() => setOpen(false)}
      title={subject.name}
      placement={isPhone ? 'sheet-full' : 'wide'}
      titleActions={
        <span className="inline-flex items-center gap-1">
          {boss && (
            <NewComponent name="InviteToFleetAction">
              <IconButton
                size="sm"
                label="Invite to your fleet"
                tooltip="Invite to your fleet"
                icon={<FleetGlyph />}
              />
            </NewComponent>
          )}
          <IconButton
            size="sm"
            label="Open in EVE"
            tooltip="Open in EVE"
            icon={<Icon.External />}
          />
        </span>
      }
    >
      <div className="space-y-3">
        <Tabs
          tabsId={tabsId}
          tabs={tabs}
          value={tab}
          onChange={setTab}
          label={t('publicInfo.tabsLabel')}
        />
        <TabPanel tabsId={tabsId} tabId={tab}>
          {tab === 'interactions' ? (
            <FleetInteractions />
          ) : (
            <div className="flex items-center gap-3">
              {subject.characterId !== undefined && (
                <CharacterAvatar characterId={subject.characterId} size="lg" />
              )}
              {subject.corporationId !== undefined && (
                <CorporationLogoGlyph
                  characterId={null}
                  corporationId={subject.corporationId}
                  size="lg"
                />
              )}
              {subject.allianceId !== undefined && (
                <img
                  src={allianceLogoUrl(subject.allianceId, 128)}
                  crossOrigin="anonymous"
                  alt=""
                  width={64}
                  height={64}
                  className="size-16 shrink-0 rounded-xs border border-line"
                />
              )}
              <p className="min-w-0 text-sm text-text-dim">{subject.line}</p>
            </div>
          )}
        </TabPanel>
      </div>
    </Modal>
  );
}
