import { useCallback, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { DataAgeBadge } from '@/components/ui/DataAgeBadge';
import { CaretToggle, Disclosure } from '@/components/ui/Disclosure';
import { IskAmount } from '@/components/ui/IskAmount';
import { inlineLinkClassName } from '@/components/ui/controlStyles';
import { assetPathHref } from '@/engine/assetPath';
import { sum } from '@/engine/math';
import {
  yoursHereIsEmpty,
  type JobLike,
  type OrdersRow,
  type YoursHere,
  type YoursHereGroup,
} from '@/engine/starMap/yoursHere';
import { summarizeJobs } from '@/features/industry/jobs';
import { MINUTE_MS } from '@/lib/age';
import { formatCountdown } from '@/lib/duration';
import { formatIskCompact } from '@/lib/isk';
import { formatNumber } from '@/lib/numberLocale';
import { useTicker } from '@/lib/ticker';
import type { Translate } from '@/lib/translate';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { useIsBelowDesktop } from '@/lib/useIsBelowDesktop';
import { NearestPilotRow } from './nearestPilot';
import { useNearestPilot } from './useNearestPilot';
import type { NearestPilotLine } from './nearestPilotData';
import type { PanelSectionProps } from './types';
import { readYoursHere } from './yoursHereData';

export const order = 22;

interface ShownRow {
  key: string;
  characterName: string;
  detail: ReactNode;
}

interface ShownGroup {
  key: string;
  label: string;
  href: string;
  ready: { fetchedAt: Date; summary: ReactNode; notLoaded: string[] } | null;
  rows: ShownRow[];
}

const KEY_PREFIX = 'travel.starMap.panel.yoursHere';

function jobsText(jobs: readonly JobLike[], now: number, t: Translate): string {
  const { running, done, next } = summarizeJobs(jobs, now);
  return [
    running > 0 && t(`${KEY_PREFIX}.running`, { count: running }),
    next && t(`${KEY_PREFIX}.nextDone`, { time: formatCountdown(next.seconds) }),
    done > 0 && t(`${KEY_PREFIX}.ready`, { count: done }),
  ]
    .filter(Boolean)
    .join(' · ');
}

function ordersText(
  { sell, buy, isk }: Pick<OrdersRow, 'sell' | 'buy' | 'isk'>,
  t: Translate
): ReactNode {
  const counts = [
    sell > 0 && t(`${KEY_PREFIX}.sell`, { count: sell }),
    buy > 0 && t(`${KEY_PREFIX}.buy`, { count: buy }),
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <>
      {counts} · <IskAmount value={isk} />
    </>
  );
}

function shownGroups(
  groups: YoursHere,
  placeNames: ReadonlyMap<number, string>,
  now: number,
  t: Translate
): ShownGroup[] {
  const shown: ShownGroup[] = [];
  const add = <Row,>(
    key: keyof YoursHere,
    href: string,
    group: YoursHereGroup<Row>,
    summary: (rows: Row[]) => ReactNode,
    row: (row: Row) => ShownRow
  ) => {
    const label = t(`${KEY_PREFIX}.${key}`);
    if (group.status === 'notLoaded') {
      shown.push({ key, label, href, ready: null, rows: [] });
    } else if (group.rows.length > 0 || group.notLoaded.length > 0) {
      const { fetchedAt, notLoaded } = group;
      const ready = {
        fetchedAt,
        notLoaded,
        summary: group.rows.length > 0 ? summary(group.rows) : null,
      };
      shown.push({ key, label, href, ready, rows: group.rows.map(row) });
    }
  };
  const owner = (r: { characterId: number; characterName: string }) => ({
    key: String(r.characterId),
    characterName: r.characterName,
  });

  add(
    'assets',
    assetPathHref(null, []),
    groups.assets,
    (rows) => (
      <>
        <IskAmount value={sum(rows.map((r) => r.value))} /> ·{' '}
        {t(`${KEY_PREFIX}.places`, { count: new Set(rows.map((r) => r.locationId)).size })}
      </>
    ),
    (r) => ({
      key: `${r.characterId}:${r.locationId}`,
      characterName: r.characterName,
      detail: (
        <>
          <Link to={assetPathHref(r.locationId, [])} className={inlineLinkClassName}>
            {placeNames.get(r.locationId)}
          </Link>{' '}
          <IskAmount value={r.value} /> <DataAgeBadge date={r.fetchedAt} dotOnly alwaysVisible />
        </>
      ),
    })
  );
  add(
    'clones',
    '/clones',
    groups.clones,
    (rows) => t(`${KEY_PREFIX}.cloneCount`, { count: sum(rows.map((r) => r.clones)) }),
    (r) => ({ ...owner(r), detail: formatNumber(r.clones) })
  );
  add(
    'jobs',
    '/industry',
    groups.jobs,
    (rows) =>
      jobsText(
        rows.flatMap((r) => r.jobs),
        now,
        t
      ),
    (r) => ({ ...owner(r), detail: jobsText(r.jobs, now, t) })
  );
  add(
    'orders',
    '/market/orders',
    groups.orders,
    (rows) =>
      ordersText(
        {
          sell: sum(rows.map((r) => r.sell)),
          buy: sum(rows.map((r) => r.buy)),
          isk: sum(rows.map((r) => r.isk)),
        },
        t
      ),
    (r) => ({ ...owner(r), detail: ordersText(r, t) })
  );
  add(
    'colonies',
    '/planetary-industry',
    groups.colonies,
    (rows) => t(`${KEY_PREFIX}.colonyCount`, { count: sum(rows.map((r) => r.planetTypes.length)) }),
    (r) => ({
      ...owner(r),
      detail: r.planetTypes.map((type) => t(`pi.planetType.${type}`)).join(', '),
    })
  );
  return shown;
}

function Group({ group, collapsible }: { group: ShownGroup; collapsible: boolean }) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const toggle = useCallback(() => setExpanded((open) => !open), []);
  const showRows = !collapsible || expanded;
  const { ready } = group;
  return (
    <li className="py-1.5 text-sm">
      <div className="flex min-h-9 items-center gap-2">
        {ready ? (
          <Link to={group.href} className={inlineLinkClassName}>
            {group.label}
          </Link>
        ) : (
          <span>{group.label}</span>
        )}
        <span className="min-w-0 flex-1 truncate text-text-dim">
          {ready ? (
            ready.summary
          ) : (
            <Link to={group.href} className={inlineLinkClassName}>
              {t(`${KEY_PREFIX}.openToLoad`, { page: group.label })}
            </Link>
          )}
        </span>
        {ready && <DataAgeBadge date={ready.fetchedAt} alwaysVisible />}
        {collapsible && group.rows.length > 0 && (
          <CaretToggle
            expanded={expanded}
            label={t(`${KEY_PREFIX}.perCharacter`, { group: group.label })}
            onClick={toggle}
          />
        )}
      </div>
      {showRows && group.rows.length > 0 && (
        <ul className="space-y-1 pl-3">
          {group.rows.map((row) => (
            <li key={row.key} className="flex min-w-0 flex-wrap items-baseline gap-x-2">
              <span className="text-text-dim">{row.characterName}</span>
              <span className="min-w-0 break-words">{row.detail}</span>
            </li>
          ))}
        </ul>
      )}
      {ready && ready.notLoaded.length > 0 && (
        <p className="pl-3 text-text-dim">
          {t(`${KEY_PREFIX}.notLoadedFor`, {
            names: ready.notLoaded.join(', '),
            page: group.label,
          })}
        </p>
      )}
    </li>
  );
}

function headline(groups: YoursHere | null, pilot: NearestPilotLine | null, t: Translate): string {
  const ready = <Row,>(group: YoursHereGroup<Row> | undefined) =>
    group?.status === 'ready' && group.rows.length > 0 ? group.rows : null;
  const assets = ready(groups?.assets);
  const clones = ready(groups?.clones);
  const jobs = ready(groups?.jobs);
  const orders = ready(groups?.orders);
  const colonies = ready(groups?.colonies);
  return [
    assets &&
      t(`${KEY_PREFIX}.summary.assets`, {
        isk: formatIskCompact(sum(assets.map((r) => r.value))),
      }),
    clones && t(`${KEY_PREFIX}.cloneCount`, { count: sum(clones.map((r) => r.clones)) }),
    jobs && t(`${KEY_PREFIX}.summary.jobs`, { count: sum(jobs.map((r) => r.jobs.length)) }),
    orders && t(`${KEY_PREFIX}.summary.orders`, { count: sum(orders.map((r) => r.sell + r.buy)) }),
    colonies &&
      t(`${KEY_PREFIX}.colonyCount`, {
        count: sum(colonies.map((r) => r.planetTypes.length)),
      }),
    pilot?.jumps === 0 && t(`${KEY_PREFIX}.summary.pilotHere`),
  ]
    .filter(Boolean)
    .join(' · ');
}

function YoursHereFold({ systemId }: { systemId: number }) {
  const { t } = useTranslation();
  const collapsible = useIsBelowDesktop();
  const now = useTicker(MINUTE_MS);
  const [open, setOpen] = useState(true);
  const load = useCallback(() => readYoursHere(systemId), [systemId]);
  const { data } = useKeyedLoad(String(systemId), load);
  const pilot = useNearestPilot(systemId);
  const held = data && !yoursHereIsEmpty(data.groups) ? data : null;
  if (!held && !pilot) return null;
  const groups = held ? shownGroups(held.groups, held.placeNames, now, t) : [];
  return (
    <Disclosure
      label={t(`${KEY_PREFIX}.title`)}
      trailing={headline(held?.groups ?? null, pilot, t)}
      expanded={open}
      onToggle={() => setOpen((o) => !o)}
    >
      <ul className="divide-y divide-line px-2.5">
        {groups.map((group) => (
          <Group key={group.key} group={group} collapsible={collapsible} />
        ))}
        {pilot && (
          <li className="py-2">
            <NearestPilotRow best={pilot} />
          </li>
        )}
      </ul>
    </Disclosure>
  );
}

export default function YoursHereSection({ system }: PanelSectionProps) {
  return <YoursHereFold key={system.id} systemId={system.id} />;
}
