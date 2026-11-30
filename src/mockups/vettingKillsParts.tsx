import { useState } from 'react';
import {
  CharacterAvatar,
  DataTable,
  Disclosure,
  Eyebrow,
  Panel,
  SegmentedControl,
  SeverityIcon,
  Tabs,
  TabPanel,
  textActionClassName,
  useTabsId,
  ValueList,
  ValueRow,
  type DataTableColumn,
} from '@/components/ui';
import { Pill } from '@/components/ui/Pill';
import { VettingEntity } from '@/features/corp/vetting/VettingEntity';
import { cx } from '@/lib/cx';
import { formatCompactNumber } from '@/lib/compactNumber';
import { useTimeZone } from '@/lib/timeFormat';
import { formatTimestamp } from '@/lib/timestamp';
import { NewComponent } from './NewComponent';
import {
  FLAG_KILLED_BY_OURS,
  FLAG_KILLED_OURS,
  FLAG_WATCHLIST,
  KILL_ROWS,
  KILL_TOTALS,
  OUR_ALLIANCE,
  OUR_CORP,
  TOP_SHIPS,
  TOP_SYSTEMS,
  type KillFlagRef,
  type KillRow,
} from './vettingKillsFixtures';
import { PILOT_BY_ID, PILOTS, ROWS, SOURCE_IDS, SOURCE_LABEL } from './vettingRawDataFixtures';

const stay = (e: { preventDefault: () => void }) => e.preventDefault();
const first = (name: string) => name.split(' ')[0];
const isk = (value: number) => `${formatCompactNumber(value)} ISK`;
const ALL = 'all';

const rowsFor = (flag: KillFlagRef) => KILL_ROWS.filter((row) => row.flag?.id === flag.id);

interface FindingCopy {
  flag: KillFlagRef;
  finding: string;
}

const FINDINGS: FindingCopy[] = [
  {
    flag: FLAG_KILLED_OURS,
    finding: `Tamsin Vell was on 3 kills of ${OUR_CORP} or ${OUR_ALLIANCE} pilots, the latest 9 days ago. 2 were ${OUR_CORP}, 1 was ${OUR_ALLIANCE}.`,
  },
  {
    flag: FLAG_KILLED_BY_OURS,
    finding: `Tamsin Vell lost a ship to a ${OUR_CORP} pilot 27 days ago.`,
  },
  {
    flag: FLAG_WATCHLIST,
    finding:
      'Tamsin Vell was on 2 kills with pilots from the watchlist: Black Kite Syndicate (1) and Quiet Harbor Freight (1). Killing a watchlist pilot is not flagged; flying with one is.',
  },
];

function KillFlagItem({ copy, open }: { copy: FindingCopy; open: boolean }) {
  const [expanded, setExpanded] = useState(open);
  const rows = rowsFor(copy.flag);
  const critical = copy.flag.severity === 'critical';
  return (
    <li id={`flag-${copy.flag.id}`} className="scroll-mt-4 space-y-2 px-3 py-3">
      <div className="flex items-start gap-2">
        <SeverityIcon severity={copy.flag.severity} className="mt-1" />
        <div className="min-w-0 flex-1 space-y-1">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold">
            {copy.flag.title}
            <Pill tone={critical ? 'danger' : 'warning'}>{critical ? 'Serious' : 'Ask about'}</Pill>
          </p>
          <p className="text-sm">{copy.finding}</p>
          <p className="text-xs text-text-dim">On Tamsin Vell · from Kill history</p>
        </div>
      </div>
      <div className="pl-6">
        <Disclosure
          label={`${rows.length} ${rows.length === 1 ? 'killmail' : 'killmails'} behind this`}
          expanded={expanded}
          onToggle={() => setExpanded((value) => !value)}
        >
          <ul className="divide-y divide-line text-sm">
            {rows.map((row) => (
              <li
                key={row.key}
                className="grid grid-cols-[9rem_1fr_auto] items-baseline gap-x-3 gap-y-0.5 px-3 py-1.5 max-sm:grid-cols-1"
              >
                <span className="text-xs text-text-dim tabular-nums">
                  <WhenText at={row.at} />
                </span>
                <span className="min-w-0">
                  <span className="font-semibold">{row.ship}</span>
                  <span className="text-text-dim">{roleVerb(row)}</span>
                  {row.otherName}
                  <span className="text-text-dim"> · {row.otherCorporation}</span>
                  <span className="block text-xs text-text-dim">
                    {row.system} ({row.security})
                  </span>
                </span>
                <span className="text-right tabular-nums max-sm:text-left">{isk(row.value)}</span>
              </li>
            ))}
          </ul>
          <a
            href="#"
            onClick={stay}
            className={cx(textActionClassName(), 'inline-flex px-3 py-1.5 text-sm')}
          >
            Open the {rows.length} rows in Kill history
          </a>
        </Disclosure>
      </div>
    </li>
  );
}

function roleVerb(row: KillRow): string {
  if (row.flag?.id === 'flewWithWatchlist') return ' flew with ';
  return row.side === 'Kill' ? ' killed ' : ' lost to ';
}

function roleLabel(row: KillRow): string {
  if (row.flag?.id === 'flewWithWatchlist') return 'Flew with';
  return row.side === 'Kill' ? 'Victim' : 'Killer';
}

function WhenText({ at }: { at: string }) {
  const timeZone = useTimeZone();
  return <>{formatTimestamp(new Date(at), timeZone)}</>;
}

export function KillHistoryPanel({
  state = 'found',
}: {
  state?: 'found' | 'clean' | 'unreachable';
}) {
  return (
    <NewComponent name="KillHistoryPanel">
      <Panel
        title="Kill history"
        metaOwnRow
        meta={
          state === 'found'
            ? `From zKillboard, ${KILL_TOTALS.window}, all 3 characters`
            : 'From zKillboard'
        }
        padded={false}
      >
        {state === 'unreachable' && <Unreachable />}
        {state === 'clean' && <Clean />}
        {state === 'found' && <Found />}
      </Panel>
    </NewComponent>
  );
}

function Unreachable() {
  return (
    <div className="space-y-1 p-3 text-sm">
      <p className="flex items-center gap-2 font-semibold">
        <SeverityIcon severity="warning" />
        This check could not run
      </p>
      <p>
        zKillboard did not answer when the report was made. "Nothing found" does not apply to kills
        or losses. Ask {first(PILOTS[0].name)} about their history, or send a new request to read it
        again.
      </p>
    </div>
  );
}

function Clean() {
  return (
    <div className="space-y-1 p-3 text-sm">
      <p className="font-semibold">No kills or losses found</p>
      <p>
        zKillboard has nothing for these characters in the last 12 months. That is a result, not a
        clearance: it shows only what has been posted to it, and a pilot who never fights, or whose
        corporation blocks posting, looks the same.
      </p>
    </div>
  );
}

function Found() {
  return (
    <div className="divide-y divide-line">
      <ul className="divide-y divide-line">
        {FINDINGS.map((copy, index) => (
          <KillFlagItem key={copy.flag.id} copy={copy} open={index === 0} />
        ))}
      </ul>
      <div className="grid gap-x-6 gap-y-4 p-3 md:grid-cols-2">
        <ValueList>
          <ValueRow
            label="Kills"
            value={String(KILL_TOTALS.kills)}
            note={isk(KILL_TOTALS.iskDestroyed)}
          />
          <ValueRow
            label="Losses"
            value={String(KILL_TOTALS.losses)}
            note={isk(KILL_TOTALS.iskLost)}
          />
          <ValueRow label="Flies alone" value="12%" note="of their kills" />
          <ValueRow label="Last on a killmail" value={KILL_TOTALS.lastActive} />
        </ValueList>
        <div className="space-y-3 text-sm">
          <div className="space-y-1">
            <Eyebrow>Most flown</Eyebrow>
            <p>{TOP_SHIPS.map((ship) => `${ship.name} ${ship.flown}`).join(' · ')}</p>
          </div>
          <div className="space-y-1">
            <Eyebrow>Most active in</Eyebrow>
            <ul className="space-y-0.5">
              {TOP_SYSTEMS.map((system) => (
                <li key={system.name}>
                  <span className="font-semibold">{system.name}</span>
                  <span className="text-text-dim">
                    {' '}
                    · {system.where} · {system.count}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
      <p className="p-3 text-sm">
        <a href="#" onClick={stay} className={textActionClassName()}>
          Open all {KILL_ROWS.length} kills and losses in Kill history
        </a>
        <span className="text-text-dim">
          {' '}
          (the totals above count everything; the list holds the 200 newest per character)
        </span>
      </p>
    </div>
  );
}

function useKillColumns(allCharacters: boolean): DataTableColumn<KillRow>[] {
  const timeZone = useTimeZone();
  const columns: DataTableColumn<KillRow>[] = [
    {
      id: 'at',
      header: 'When',
      primary: true,
      stickyStart: true,
      stickyStartOnPanel: true,
      width: '20ch',
      className: 'whitespace-nowrap tabular-nums text-text-dim',
      sortValue: (row) => Date.parse(row.at),
      render: (row) => formatTimestamp(new Date(row.at), timeZone),
    },
    {
      id: 'side',
      header: 'Side',
      width: '9ch',
      sortValue: (row) => row.side,
      render: (row) => (
        <Pill tone={row.side === 'Kill' ? 'success' : 'neutral'} outlined>
          {row.side}
        </Pill>
      ),
    },
    {
      id: 'ship',
      header: 'Ship',
      width: '14ch',
      sortValue: (row) => row.ship,
      render: (row) => row.ship,
    },
    {
      id: 'other',
      header: 'Other pilot',
      minWidth: '30ch',
      sortValue: (row) => row.otherName,
      render: (row) => (
        <span className="min-w-0">
          <VettingEntity id={2118100000} category="character">
            {row.otherName}
          </VettingEntity>
          <span className="block truncate text-xs text-text-dim">
            {roleLabel(row)} · {row.otherCorporation}
            {row.otherAlliance ? ` · ${row.otherAlliance}` : ''}
          </span>
        </span>
      ),
    },
    {
      id: 'system',
      header: 'System',
      width: '16ch',
      sortValue: (row) => row.system,
      render: (row) => (
        <span className="whitespace-nowrap">
          {row.system} <span className="text-text-dim">({row.security})</span>
        </span>
      ),
    },
    {
      id: 'value',
      header: 'Value',
      align: 'right',
      width: '14ch',
      className: 'whitespace-nowrap tabular-nums',
      sortValue: (row) => row.value,
      render: (row) => isk(row.value),
    },
    {
      id: 'flag',
      header: 'Flag',
      width: '28ch',
      sortValue: (row) => row.flag?.title,
      render: (row) =>
        row.flag ? (
          <span
            data-new-component="NewFlagLink"
            className="inline-flex items-center gap-1.5 rounded-xs border border-dashed border-warning px-1.5 py-0.5"
          >
            <SeverityIcon severity={row.flag.severity} />
            <a href="#" onClick={stay} className={textActionClassName()}>
              {row.flag.title}
            </a>
          </span>
        ) : (
          <span className="text-text-faint">-</span>
        ),
    },
  ];
  if (!allCharacters) return columns;
  columns.splice(1, 0, {
    id: 'character',
    header: 'Character',
    width: '18ch',
    sortValue: (row) => PILOT_BY_ID.get(row.characterId)?.name,
    render: (row) => (
      <span className="flex items-center gap-2 whitespace-nowrap">
        <CharacterAvatar characterId={row.characterId} size="sm" loading="lazy" />
        {first(PILOT_BY_ID.get(row.characterId)?.name ?? '')}
      </span>
    ),
  });
  return columns;
}

type Scope = 'all' | 'kills' | 'losses' | 'flagged';

export function KillHistoryPage({ scope = 'all' }: { scope?: Scope }) {
  const tabsId = useTabsId();
  const [side, setSide] = useState<Scope>(scope);
  const [who, setWho] = useState<string>(ALL);
  const rows = KILL_ROWS.filter((row) => {
    if (who !== ALL && String(row.characterId) !== who) return false;
    if (side === 'kills') return row.side === 'Kill';
    if (side === 'losses') return row.side === 'Loss';
    if (side === 'flagged') return row.flag !== undefined;
    return true;
  });
  const columns = useKillColumns(who === ALL);
  const tabs = [
    ...SOURCE_IDS.map((id) => ({
      id: id as string,
      label: SOURCE_LABEL[id],
      count: ROWS[id].length,
    })),
    { id: 'kills', label: 'Kill history', count: KILL_ROWS.length },
  ];
  return (
    <div className="mx-auto max-w-page space-y-4 px-4 py-4">
      <a href="#" onClick={stay} className={cx(textActionClassName(), 'inline-flex w-fit text-sm')}>
        <span aria-hidden="true">‹&nbsp;</span>Report: Tamsin Vell
      </a>
      <div className="space-y-1">
        <h1 className="text-xl font-semibold">Data we read</h1>
        <p className="text-sm text-text-dim">
          Application · Tamsin Vell and 2 more · read 14 Nov 2026, 10:00. Every row the read
          returned, not only the ones a check flagged.
        </p>
      </div>
      <NewComponent name="KillHistoryTab">
        <Panel padded={false}>
          <div className="space-y-3 p-3">
            <Tabs
              tabsId={tabsId}
              label="Data sources"
              value="kills"
              onChange={() => undefined}
              tabs={tabs}
            />
            <TabPanel tabsId={tabsId} tabId="kills">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wide text-text-dim">
                      Character
                    </span>
                    <SegmentedControl
                      label="Character"
                      uppercase={false}
                      value={who}
                      onChange={setWho}
                      options={[
                        { value: ALL, label: `All ${PILOTS.length}` },
                        ...PILOTS.map((p) => ({ value: String(p.characterId), label: p.name })),
                      ]}
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wide text-text-dim">
                      Show
                    </span>
                    <SegmentedControl
                      label="Show"
                      uppercase={false}
                      value={side}
                      onChange={(v) => setSide(v as Scope)}
                      options={[
                        { value: 'all', label: 'All' },
                        { value: 'kills', label: 'Kills' },
                        { value: 'losses', label: 'Losses' },
                        { value: 'flagged', label: 'Flagged' },
                      ]}
                    />
                  </div>
                </div>
                <p className="text-xs text-text-dim" aria-live="polite">
                  {rows.length} of {KILL_ROWS.length} rows. zKillboard, the newest 200 kills and 200
                  losses per character, last 12 months.
                </p>
                <DataTable
                  label="Kill history"
                  rows={rows}
                  columns={columns}
                  defaultSort={{ columnId: 'at', direction: 'desc' }}
                  rowKey={(row) => row.key}
                  density="compact"
                  responsive="table"
                  rowClassName={(row) =>
                    row.flag?.severity === 'critical'
                      ? 'bg-danger/10'
                      : row.flag
                        ? 'bg-warning/10'
                        : undefined
                  }
                />
              </div>
            </TabPanel>
          </div>
        </Panel>
      </NewComponent>
    </div>
  );
}

const READS: { name: string; note: string; added?: boolean }[] = [
  { name: 'Corporation history', note: 'Public. Every corporation you have been in' },
  { name: 'Wallet journal', note: 'Every row from the last 30 days' },
  { name: 'Contacts and standings', note: 'Every contact' },
  { name: 'Mail', note: 'Who sent and who received each mail. Never the subject or the text' },
  { name: 'Contracts', note: 'Every contract from the last 30 days' },
  { name: 'Skills', note: 'Every trained skill' },
  {
    name: 'Kill history',
    note: 'Public, from zKillboard. Your kills and losses from the last 12 months: who was on them, and where. You do not have to share anything for this',
    added: true,
  },
];

export function KillConsentTerms() {
  return (
    <NewComponent name="ConsentTermsKills">
      <div className="space-y-4 text-sm">
        <Eyebrow>The officers reviewing you will see</Eyebrow>
        <ul className="space-y-1.5">
          {READS.map((read) => (
            <li
              key={read.name}
              className={cx(
                'flex flex-col gap-0.5 rounded-xs px-2 py-1',
                read.added && 'border border-line bg-panel-2'
              )}
            >
              <span className="font-semibold">
                {read.name}
                {read.added && (
                  <span className="ml-2">
                    <Pill tone="accent">New</Pill>
                  </span>
                )}
              </span>
              <span className="text-text-dim">{read.note}</span>
            </li>
          ))}
        </ul>
        <p className="text-text-dim">
          Kill history is public: anyone can read it on zKillboard. It is the one source we read
          without your EVE sign-in, so it is read for every character you declare.
        </p>
      </div>
    </NewComponent>
  );
}
