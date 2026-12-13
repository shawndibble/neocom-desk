import type { Meta, StoryObj } from '@storybook/react-vite';
import { TypeIconLabel } from '@/components/TypeIconLabel';
import { Button, Modal } from '@/components/ui';
import { ExternalLink } from '@/components/ui/ExternalLink';
import { Pill } from '@/components/ui/Pill';
import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import * as Icon from '@/components/ui/icons';
import { ItemInfoLink } from '@/features/entities';
import { KillAttackers, KillHero } from '@/features/travel/KillReport';
import type { KillReportData } from '@/features/travel/useKillReport';
import { cx } from '@/lib/cx';
import { useIsPhone } from '@/lib/useIsPhone';
import type { KillmailDetail } from '@/lib/zkillboard';
import { NewComponent } from './NewComponent';

const TYPE_NAMES: Record<number, string> = {
  24698: 'Drake',
  2410: 'Heavy Missile Launcher II',
  209: 'Scourge Heavy Missile',
  3841: 'Large Shield Extender II',
  2281: 'Multispectrum Shield Hardener II',
  22291: 'Ballistic Control System II',
  2048: 'Damage Control II',
  621: 'Caracal',
  587: 'Rifter',
};
const typeLabel = (typeId: number) => TYPE_NAMES[typeId] ?? `Type ${typeId}`;

const NAMES = new Map([
  [95000001, 'Ilsa Morrow'],
  [95000002, 'Mira Talvos'],
  [95000003, 'Koro Vance'],
  [98000001, 'Brave Little Miners'],
  [98000002, 'Outer Ring Wardens'],
  [30000142, 'Jita'],
]);

const ATTACKERS = [
  {
    characterId: 95000002,
    corporationId: 98000002,
    shipTypeId: 621,
    weaponTypeId: 2410,
    damage: 31200,
  },
  {
    characterId: 95000003,
    corporationId: 98000002,
    shipTypeId: 587,
    damage: 17010,
    finalBlow: true,
  },
];

const DETAIL = {
  time: '2026-12-12T20:14:00Z',
  systemId: 30000142,
  victim: { ship_type_id: 24698 },
  victimParty: { characterId: 95000001, corporationId: 98000001, shipTypeId: 24698 },
  finalBlow: null,
  damageTaken: 48210,
  attackers: ATTACKERS,
} as unknown as KillmailDetail;

const REPORT = {
  shown: ATTACKERS,
  more: 0,
  total: ATTACKERS.length,
  names: NAMES,
  place: { name: 'Jita', security: 0.9, region: 'The Forge' },
} as unknown as KillReportData;

type Mark = 'on' | 'off';

const FIT: { rack: string; lines: { typeId: number; note: string; mark?: Mark }[] }[] = [
  {
    rack: 'High slots',
    lines: [
      { typeId: 2410, note: 'x6 · 2 dropped', mark: 'on' },
      { typeId: 209, note: 'x180 · 30 dropped' },
    ],
  },
  {
    rack: 'Mid slots',
    lines: [
      { typeId: 3841, note: 'x2 · 1 dropped', mark: 'on' },
      { typeId: 2281, note: '', mark: 'off' },
    ],
  },
  { rack: 'Low slots', lines: [{ typeId: 22291, note: 'x3', mark: 'on' }] },
];

function DoctrineSummary() {
  return (
    <div className="space-y-1 text-xs">
      <p className="text-text-dim">Checked against Drake, shield fleet</p>
      <p className="flex items-center gap-1 text-warning">
        <Icon.Warn size={Icon.ICON_SIZE.sm} aria-hidden="true" />1 module off doctrine · Missing:
        Damage Control II
      </p>
    </div>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className={eyebrowClassName}>{label}</p>
      <p className="text-xl font-semibold text-text tabular-nums">{value}</p>
    </div>
  );
}

function Band({ role }: { role: 'officer' | 'member' }) {
  return (
    <NewComponent name="SrpBand">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        {role === 'member' ? (
          <div>
            <p className={eyebrowClassName}>SRP pays</p>
            <p className="flex items-center gap-2">
              <span className="text-3xl font-semibold text-text tabular-nums">39,200,000 ISK</span>
              <Pill tone="success">Covered</Pill>
            </p>
            <p className="text-xs text-text-dim">Doctrine hull and fit, less insurance</p>
          </div>
        ) : (
          <div className="flex flex-wrap gap-x-6 gap-y-2">
            <Figure label="Lost" value="55,587,000" />
            <Figure label="Doctrine" value="52,100,000" />
            <Figure label="Difference" value="+6.7%" />
            <Figure label="Claimed" value="39,200,000" />
          </div>
        )}
        <DoctrineSummary />
      </div>
    </NewComponent>
  );
}

function MarkedFit() {
  return (
    <NewComponent name="FitMarks">
      <section className="space-y-3 text-xs">
        <div className="flex items-baseline justify-between gap-2">
          <h4 className={eyebrowClassName}>Fit and cargo</h4>
          <span className="text-success">Highlighted = dropped</span>
        </div>
        {FIT.map(({ rack, lines }) => (
          <div key={rack}>
            <h5 className={eyebrowClassName}>{rack}</h5>
            <ul>
              {lines.map(({ typeId, note, mark }) => (
                <li
                  key={typeId}
                  className={cx(
                    '-mx-1 flex items-center gap-2 rounded-xs px-1 py-0.5',
                    note.includes('dropped') && 'bg-success/10'
                  )}
                >
                  <TypeIconLabel typeId={typeId}>
                    <ItemInfoLink typeId={typeId}>{typeLabel(typeId)}</ItemInfoLink>
                    {note && <span className="text-text-dim"> {note}</span>}
                  </TypeIconLabel>
                  {mark && (
                    <span
                      className={cx(
                        'ml-auto flex items-center gap-1',
                        mark === 'on' ? 'text-success' : 'text-warning'
                      )}
                    >
                      {mark === 'on' ? (
                        <Icon.Done size={Icon.ICON_SIZE.sm} aria-label="In doctrine" />
                      ) : (
                        <>
                          <Icon.Warn size={Icon.ICON_SIZE.sm} aria-hidden="true" />
                          Off doctrine
                        </>
                      )}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>
    </NewComponent>
  );
}

function SrpKillmail({ role }: { role: 'officer' | 'member' }) {
  const phone = useIsPhone();
  return (
    <Modal
      open
      onClose={() => undefined}
      closeOnBack={false}
      title="Killmail"
      placement={phone ? 'sheet-full' : 'wide'}
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-3">
          <ExternalLink href="https://zkillboard.com/kill/1/" className="text-xs">
            View on zKillboard
          </ExternalLink>
          <div className="flex gap-2">
            <Button variant="ghost">Open in Fittings</Button>
            {role === 'member' ? (
              <Button variant="primary">File claim</Button>
            ) : (
              <>
                <Button>Reject</Button>
                <Button variant="success">Approve</Button>
              </>
            )}
          </div>
        </div>
      }
    >
      <div className="space-y-3">
        <KillHero detail={DETAIL} report={REPORT} typeLabel={typeLabel} />
        <Band role={role} />
        <div className="grid gap-x-6 gap-y-4 md:grid-cols-2">
          <div className="min-w-0">
            <KillAttackers detail={DETAIL} report={REPORT} typeLabel={typeLabel} />
          </div>
          <div className="min-w-0">
            <MarkedFit />
          </div>
        </div>
      </div>
    </Modal>
  );
}

const meta = {
  title: 'mockups/SrpKillmail',
  tags: ['!manifest'],
  parameters: { layout: 'fullscreen' },
  component: SrpKillmail,
} satisfies Meta<typeof SrpKillmail>;

export default meta;
type Story = StoryObj<typeof meta>;

const phoneGlobals = { viewport: { value: 'mobile1', isRotated: false } };

export const Officer: Story = { args: { role: 'officer' } };

export const OfficerPhone: Story = { args: { role: 'officer' }, globals: phoneGlobals };

export const Member: Story = { args: { role: 'member' } };

export const MemberPhone: Story = { args: { role: 'member' }, globals: phoneGlobals };
