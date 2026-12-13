import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { SecurityStatus } from '@/components/SecurityStatus';
import { TypeIconLabel } from '@/components/TypeIconLabel';
import { CharacterAvatar, ProgressBar, TypeIcon } from '@/components/ui';
import { Pill } from '@/components/ui/Pill';
import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import type { ItemCount, KillItemGroup, KillItemLine } from '@/engine/losses/killItems';
import type { RecentKillAttacker } from '@/engine/route/recentKills';
import { CharacterLink, ItemInfoLink, SystemLink } from '@/features/entities';
import { formatAge } from '@/lib/age';
import { typeRenderUrl } from '@/lib/eveImages';
import { formatCount } from '@/lib/formatCount';
import { shareText } from '@/lib/share';
import { useTimeZone } from '@/lib/timeFormat';
import { cx } from '@/lib/cx';
import { formatTimestamp } from '@/lib/timestamp';
import { useNow } from '@/lib/useNow';
import type { KillmailDetail } from '@/lib/zkillboard';
import { PilotAffiliation } from './PilotAffiliation';
import type { KillReportData } from './useKillReport';
import type { TypeLabel } from './useTypeLabel';

type Names = ReadonlyMap<number, string>;

function Affiliation({
  of,
  names,
}: {
  of: { corporationId?: number | null; allianceId?: number | null };
  names: Names;
}) {
  const corporationId = of.corporationId ?? null;
  const allianceId = of.allianceId ?? null;
  return (
    <PilotAffiliation
      className="text-xs text-text-dim"
      wrap
      row={{
        corporationId,
        corporationName: corporationId === null ? null : (names.get(corporationId) ?? null),
        allianceId,
        allianceName: allianceId === null ? null : (names.get(allianceId) ?? null),
      }}
    />
  );
}

export function KillHero({
  detail,
  report: { names, place },
  fitPrice,
  typeLabel,
}: {
  detail: KillmailDetail;
  report: KillReportData;
  fitPrice?: ReactNode;
  typeLabel: TypeLabel;
}) {
  const { t } = useTranslation();
  const zone = useTimeZone();
  const now = useNow();
  const { characterId, shipTypeId } = detail.victimParty;
  const hullId = shipTypeId ?? detail.victim.ship_type_id;
  const pilot = characterId === null ? undefined : names.get(characterId);
  const time = detail.time === null ? null : new Date(detail.time);
  const systemName =
    detail.systemId === null ? undefined : (place?.name ?? names.get(detail.systemId));

  return (
    <div className="-mx-3 -mt-3 flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-line bg-panel-2 p-3">
      <div className="flex shrink-0 gap-1.5">
        <img
          src={typeRenderUrl(hullId, 256)}
          alt=""
          crossOrigin="anonymous"
          width={64}
          height={64}
          className="size-16 rounded-xs border border-line md:size-24"
        />
        {characterId !== null && (
          <CharacterAvatar characterId={characterId} size="lg" className="md:size-24" />
        )}
      </div>
      <div className="min-w-0 flex-1 space-y-0.5">
        {pilot !== undefined && (
          <CharacterLink id={characterId!} className="block truncate text-base font-semibold">
            {pilot}
          </CharacterLink>
        )}
        <ItemInfoLink typeId={hullId}>{typeLabel(hullId)}</ItemInfoLink>
        <Affiliation of={detail.victimParty} names={names} />
      </div>
      <div className="flex w-full items-end justify-between gap-4 md:w-auto md:flex-col md:items-end md:gap-2">
        {fitPrice !== undefined && (
          <p className="md:text-right">
            <span className={eyebrowClassName}>{t('travel.killReport.fitPrice')}</span>
            <span className="block text-xl font-semibold text-text tabular-nums">{fitPrice}</span>
          </p>
        )}
        <div
          className={cx(
            'text-sm tabular-nums',
            fitPrice === undefined ? 'md:ml-auto md:text-right' : 'ml-auto text-right'
          )}
        >
          {systemName !== undefined && (
            <p>
              <SystemLink systemId={detail.systemId!}>{systemName}</SystemLink>{' '}
              {place && <SecurityStatus security={place.security} />}
              {place?.region && <span className="text-text-dim"> · {place.region}</span>}
            </p>
          )}
          {time !== null && (
            <p className="text-xs text-text-dim">
              {formatTimestamp(time, zone)} · {formatAge(Math.max(0, now - time.getTime()), t)}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function AttackerRow({
  attacker,
  names,
  typeLabel,
  damageTaken,
}: {
  attacker: RecentKillAttacker;
  names: Names;
  typeLabel: TypeLabel;
  damageTaken: number;
}) {
  const { t } = useTranslation();
  const { characterId, shipTypeId, weaponTypeId, damage } = attacker;
  const pilot = characterId === undefined ? undefined : names.get(characterId);
  const item = (typeId: number) => <ItemInfoLink typeId={typeId}>{typeLabel(typeId)}</ItemInfoLink>;
  const hasWeapon = weaponTypeId !== undefined && weaponTypeId !== shipTypeId;
  return (
    <li className="flex items-start gap-2.5 py-2">
      <div className="relative mr-1 size-8 shrink-0">
        {characterId !== undefined ? (
          <CharacterAvatar characterId={characterId} size="md" loading="lazy" />
        ) : (
          shipTypeId !== undefined && (
            <TypeIcon typeId={shipTypeId} size={64} width={32} height={32} />
          )
        )}
        {characterId !== undefined && shipTypeId !== undefined && (
          <TypeIcon
            typeId={shipTypeId}
            size={32}
            width={18}
            height={18}
            className="absolute -right-1.5 -bottom-1.5 rounded-xs border border-line bg-panel"
          />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 text-sm">
            {pilot !== undefined && <CharacterLink id={characterId!}>{pilot}</CharacterLink>}
            {attacker.finalBlow && <Pill tone="accent">{t('travel.kills.modal.finalBlow')}</Pill>}
          </span>
          {damage !== undefined && (
            <span className="shrink-0 text-sm text-text tabular-nums">
              {formatCount(damage)}
              {damageTaken > 0 && (
                <span className="ml-2 inline-block w-9 text-right text-xs text-text-dim">
                  {shareText(damage, damageTaken)}
                </span>
              )}
            </span>
          )}
        </div>
        <div className="text-xs text-text-dim">
          {shipTypeId !== undefined && item(shipTypeId)}
          {shipTypeId !== undefined && hasWeapon && ' · '}
          {hasWeapon && item(weaponTypeId)}
        </div>
        <Affiliation of={attacker} names={names} />
        {damage !== undefined && damageTaken > 0 && (
          <ProgressBar
            decorative
            label={t('travel.killReport.damage')}
            value={damage}
            max={damageTaken}
            tone="danger"
            size="xs"
            surface="panel-2"
            className="mt-1"
          />
        )}
      </div>
    </li>
  );
}

export function KillAttackers({
  detail,
  report: { shown, more, total, names },
  typeLabel,
}: {
  detail: KillmailDetail;
  report: KillReportData;
  typeLabel: TypeLabel;
}) {
  const { t } = useTranslation();
  if (total === 0) return null;
  const damageTaken = detail.damageTaken ?? 0;
  const heading = t('travel.killReport.attackers');
  return (
    <section>
      <div className="flex items-baseline justify-between gap-2">
        <h4 className={eyebrowClassName}>
          {heading} ({formatCount(total)})
        </h4>
        {damageTaken > 0 && (
          <span className="text-xs text-text-dim tabular-nums">
            {t('travel.killReport.damageTaken', { amount: formatCount(damageTaken) })}
          </span>
        )}
      </div>
      <ul aria-label={heading} className="divide-y divide-line">
        {shown.map((attacker, index) => (
          <AttackerRow
            key={index}
            attacker={attacker}
            names={names}
            typeLabel={typeLabel}
            damageTaken={damageTaken}
          />
        ))}
      </ul>
      {more > 0 && (
        <p className="text-xs text-text-dim">
          {t('travel.kills.modal.attackersMore', { count: more })}
        </p>
      )}
    </section>
  );
}

export function KillItems({
  groups,
  typeLabel,
  mark,
}: {
  groups: readonly KillItemGroup[];
  typeLabel: TypeLabel;
  mark?: (line: KillItemLine) => ReactNode;
}) {
  const { t } = useTranslation();
  if (groups.length === 0) return null;
  const heading = (key: KillItemGroup['key']) => {
    if (key === 'drones') return t('fittings.list.drones');
    if (key === 'cargo') return t('fittings.list.cargo');
    if (key === 'other') return t('travel.killReport.other');
    return t(`fittings.list.rack.${key}`);
  };
  const entry = (
    { typeId, quantity, dropped }: ItemCount,
    { nested = false, marked = null }: { nested?: boolean; marked?: ReactNode } = {}
  ) => (
    <div
      className={cx(
        '-mx-1 rounded-xs px-1 py-0.5',
        Boolean(marked) && 'flex items-center gap-2',
        nested && 'pl-6',
        dropped > 0 && 'bg-success/10'
      )}
    >
      <TypeIconLabel typeId={typeId}>
        <ItemInfoLink typeId={typeId}>{typeLabel(typeId)}</ItemInfoLink>
        {quantity > 1 && <span className="text-text-dim"> x{formatCount(quantity)}</span>}
        {dropped > 0 && (
          <span className="text-success">
            {' '}
            · {t('travel.killReport.droppedCount', { quantity: formatCount(dropped) })}
          </span>
        )}
      </TypeIconLabel>
      {marked}
    </div>
  );
  const anyDropped = groups.some(({ lines }) =>
    lines.some((line) => line.dropped > 0 || (line.charge?.dropped ?? 0) > 0)
  );
  return (
    <section className="space-y-3 text-xs">
      <div className="flex items-baseline justify-between gap-2">
        <h4 className={eyebrowClassName}>{t('travel.killReport.items')}</h4>
        {anyDropped && <span className="text-success">{t('travel.killReport.droppedKey')}</span>}
      </div>
      {groups.map(({ key, lines }) => (
        <div key={key} role="group" aria-label={heading(key)}>
          <h5 className={eyebrowClassName}>{heading(key)}</h5>
          <ul>
            {lines.map((line, index) => (
              <li key={index}>
                {entry(line, { marked: mark?.(line) })}
                {line.charge && entry(line.charge, { nested: true })}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
