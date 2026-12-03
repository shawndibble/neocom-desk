import { useCallback, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Eyebrow } from '@/components/ui';
import { DataAgeBadge } from '@/components/ui/DataAgeBadge';
import { CaretToggle } from '@/components/ui/Disclosure';
import { IskAmount } from '@/components/ui/IskAmount';
import { inlineLinkClassName } from '@/components/ui/controlStyles';
import { assetPathHref } from '@/engine/assetPath';
import { sum } from '@/engine/math';
import {
  yoursHereIsEmpty,
  type JobLike,
  type YoursHere,
  type YoursHereGroup,
} from '@/engine/starMap/yoursHere';
import { summarizeJobs } from '@/features/industry/jobs';
import { MINUTE_MS } from '@/lib/age';
import { formatCountdown } from '@/lib/duration';
import { formatNumber } from '@/lib/numberLocale';
import { useTicker } from '@/lib/ticker';
import type { Translate } from '@/lib/translate';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { useIsBelowDesktop } from '@/lib/useIsBelowDesktop';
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
  fetchedAt: Date | null;
  summary: ReactNode;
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

function ordersText(sell: number, buy: number, isk: number, t: Translate): ReactNode {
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
    row: (row: Row, i: number) => ShownRow
  ) => {
    const label = t(`${KEY_PREFIX}.${key}`);
    if (group.status === 'notLoaded') {
      shown.push({ key, label, href, fetchedAt: null, summary: null, rows: [] });
    } else if (group.rows.length > 0) {
      const rows = group.rows.map(row);
      shown.push({
        key,
        label,
        href,
        fetchedAt: group.fetchedAt,
        summary: summary(group.rows),
        rows,
      });
    }
  };
  const owner = (r: { characterId: number; characterName: string }, key: string | number) => ({
    key: `${r.characterId}:${key}`,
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
      ...owner(r, r.locationId),
      detail: (
        <>
          <Link to={assetPathHref(r.locationId, [])} className={inlineLinkClassName}>
            {placeNames.get(r.locationId)}
          </Link>{' '}
          <IskAmount value={r.value} />
        </>
      ),
    })
  );
  add(
    'clones',
    '/clones',
    groups.clones,
    (rows) => t(`${KEY_PREFIX}.cloneCount`, { count: sum(rows.map((r) => r.clones)) }),
    (r, i) => ({ ...owner(r, i), detail: formatNumber(r.clones) })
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
    (r, i) => ({ ...owner(r, i), detail: jobsText(r.jobs, now, t) })
  );
  add(
    'orders',
    '/market/orders',
    groups.orders,
    (rows) =>
      ordersText(
        sum(rows.map((r) => r.sell)),
        sum(rows.map((r) => r.buy)),
        sum(rows.map((r) => r.isk)),
        t
      ),
    (r, i) => ({ ...owner(r, i), detail: ordersText(r.sell, r.buy, r.isk, t) })
  );
  add(
    'colonies',
    '/planetary-industry',
    groups.colonies,
    (rows) => t(`${KEY_PREFIX}.colonyCount`, { count: sum(rows.map((r) => r.planetTypes.length)) }),
    (r, i) => ({
      ...owner(r, i),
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
  return (
    <li className="py-1.5 text-sm">
      <div className="flex min-h-9 items-center gap-2">
        <Link to={group.href} className={inlineLinkClassName}>
          {group.label}
        </Link>
        <span className="min-w-0 flex-1 truncate text-text-dim">
          {group.fetchedAt === null ? (
            <Link to={group.href} className={inlineLinkClassName}>
              {t(`${KEY_PREFIX}.openToLoad`, { page: group.label })}
            </Link>
          ) : (
            group.summary
          )}
        </span>
        {group.fetchedAt && <DataAgeBadge date={group.fetchedAt} alwaysVisible />}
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
    </li>
  );
}

export default function YoursHereSection({ system }: PanelSectionProps) {
  const { t } = useTranslation();
  const collapsible = useIsBelowDesktop();
  const now = useTicker(MINUTE_MS);
  const load = useCallback(() => readYoursHere(system.id), [system.id]);
  const { data } = useKeyedLoad(String(system.id), load);
  if (!data || yoursHereIsEmpty(data.groups)) return null;
  const groups = shownGroups(data.groups, data.placeNames, now, t);
  return (
    <section className="space-y-1.5">
      <Eyebrow>{t(`${KEY_PREFIX}.title`)}</Eyebrow>
      <ul className="divide-y divide-line border-y border-line">
        {groups.map((group) => (
          <Group key={group.key} group={group} collapsible={collapsible} />
        ))}
      </ul>
    </section>
  );
}
