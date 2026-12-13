import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  CharacterAvatar,
  DataTable,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Modal,
  StatChip,
  StatChips,
  TabPanel,
  Tabs,
  useTabsId,
  type TabItem,
} from '@/components/ui';
import { CorporationLogoGlyph } from '@/features/character/CorporationLogoGlyph';
import { allianceLogoUrl } from '@/lib/eveImages';
import { useIsPhone } from '@/lib/useIsPhone';
import { FleetOpLink } from './fleetAppSrpParts';
import { OPS } from './fleetOpsFixtures';
import type { InfoSubject } from './fleetShellShowInfoFixtures';
import { NewComponent } from './NewComponent';

function FleetPilotActions() {
  return (
    <NewComponent name="FleetPilotInfoActions">
      <div className="flex flex-wrap gap-2 pt-1">
        <Button size="sm">Invite to fleet</Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="sm">Add to a fleet op</Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {OPS.filter((op) => op.state === 'planned' && op.creator === 'Aria Voss').map((op) => (
              <DropdownMenuItem key={op.id}>{`${op.title} · ${op.startsAt}`}</DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem>New op</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </NewComponent>
  );
}

function FleetOpsTab({
  fleets,
  name,
}: {
  fleets: NonNullable<InfoSubject['fleets']>;
  name: string;
}) {
  return (
    <NewComponent name="FleetOpsInfoTab">
      <div className="space-y-3">
        <StatChips>
          {fleets.figures.map((figure) => (
            <StatChip key={figure.label} label={figure.label} value={figure.value} />
          ))}
        </StatChips>
        <DataTable
          label="Fleet ops"
          stackLayout="dense"
          rows={fleets.ops}
          rowKey={(op) => op.id}
          columns={[
            { id: 'op', header: 'Op', render: (op) => <FleetOpLink op={op} />, primary: true },
            { id: 'when', header: 'When', render: (op) => op.when },
            {
              id: 'theirs',
              header: fleets.theirsHeader,
              stackAffix:
                fleets.theirsHeader === 'Pilots seen'
                  ? { after: ' pilots' }
                  : { before: `${name} ` },
              render: (op) => op.theirs,
            },
            {
              id: 'yours',
              header: 'Your time',
              stackAffix: { before: 'you ' },
              render: (op) => op.yours,
              align: 'right',
            },
          ]}
        />
        <p className="text-xs text-text-dim">Only ops you are in the audience of are counted.</p>
      </div>
    </NewComponent>
  );
}

export function FleetShowInfo({
  subject,
  initialTab,
}: {
  subject: InfoSubject;
  initialTab: string;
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
  if (subject.fleets) tabs.push({ id: 'fleets', label: 'Fleet ops' });

  return (
    <Modal
      open={open}
      onClose={() => setOpen(false)}
      title={subject.name}
      placement={isPhone ? 'sheet-full' : 'wide'}
    >
      <div className="space-y-3">
        {subject.characterId !== undefined && <FleetPilotActions />}
        <Tabs
          tabsId={tabsId}
          tabs={tabs}
          value={tab}
          onChange={setTab}
          label={t('publicInfo.tabsLabel')}
        />
        <TabPanel tabsId={tabsId} tabId={tab}>
          {tab === 'fleets' && subject.fleets ? (
            <FleetOpsTab fleets={subject.fleets} name={subject.name.split(' ')[0]!} />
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
