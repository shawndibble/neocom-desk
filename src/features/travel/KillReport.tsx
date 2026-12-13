import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { SecurityStatus } from '@/components/SecurityStatus';
import { CharacterAvatar, TypeIcon } from '@/components/ui';
import { Pill } from '@/components/ui/Pill';
import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import { capAttackers } from '@/engine/route/recentKills';
import { AllianceLink, CharacterLink, CorporationLink, SystemLink } from '@/features/entities';
import { formatAge } from '@/lib/age';
import { formatCount } from '@/lib/formatCount';
import { useTimeZone } from '@/lib/timeFormat';
import { formatTimestamp } from '@/lib/timestamp';
import { useNow } from '@/lib/useNow';
import type { KillmailAttacker, KillmailDetail } from '@/lib/zkillboard';
import type { TypeLabel } from './KillmailBody';
import { ATTACKER_CAP, rankedAttackers, type KillReportData } from './useKillReport';

type Names = ReadonlyMap<number, string>;

interface Affiliation {
  corporationId?: number | null;
  allianceId?: number | null;
}

function Organisations({ of, names }: { of: Affiliation; names: Names }) {
  const corporation = of.corporationId == null ? undefined : names.get(of.corporationId);
  const alliance = of.allianceId == null ? undefined : names.get(of.allianceId);
  return (
    <span className="block text-xs text-text-dim empty:hidden">
      {corporation !== undefined && (
        <CorporationLink id={of.corporationId!}>{corporation}</CorporationLink>
      )}
      {corporation !== undefined && alliance !== undefined && ' · '}
      {alliance !== undefined && <AllianceLink id={of.allianceId!}>{alliance}</AllianceLink>}
    </span>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className={eyebrowClassName}>{label}</dt>
      <dd className="text-sm text-text tabular-nums">{children}</dd>
    </div>
  );
}

export function KillSummary({
  detail,
  report: { names, place },
  typeLabel,
}: {
  detail: KillmailDetail;
  report: KillReportData;
  typeLabel: TypeLabel;
}) {
  const { t } = useTranslation();
  const zone = useTimeZone();
  const now = useNow();
  const { characterId, shipTypeId } = detail.victimParty;
  const hullId = shipTypeId ?? detail.victim.ship_type_id;
  const pilot = characterId === null ? undefined : names.get(characterId);
  const time = detail.time === null ? null : new Date(detail.time);
  const system = detail.systemId === null ? undefined : names.get(detail.systemId);

  return (
    <div className="space-y-3 border-b border-line pb-3">
      <div className="flex items-center gap-3">
        <TypeIcon typeId={hullId} size={64} width={64} height={64} className="rounded-xs" />
        {characterId !== null && <CharacterAvatar characterId={characterId} size="lg" />}
        <div className="min-w-0">
          {pilot !== undefined && (
            <CharacterLink id={characterId!} className="block truncate font-semibold">
              {pilot}
            </CharacterLink>
          )}
          <span className="block truncate text-sm text-text">{typeLabel(hullId)}</span>
          <Organisations of={detail.victimParty} names={names} />
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-[2fr_2fr_1fr_1fr]">
        <Fact label={t('travel.killReport.where')}>
          {detail.systemId === null || system === undefined ? (
            '—'
          ) : (
            <>
              <SystemLink systemId={detail.systemId}>{system}</SystemLink>{' '}
              {place && <SecurityStatus security={place.security} />}
              <span className="block truncate text-xs text-text-dim">{place?.region}</span>
            </>
          )}
        </Fact>
        <Fact label={t('travel.killReport.when')}>
          {time === null ? (
            '—'
          ) : (
            <>
              {formatTimestamp(time, zone)}
              <span className="block text-xs text-text-dim">
                {formatAge(Math.max(0, now - time.getTime()), t)}
              </span>
            </>
          )}
        </Fact>
        <Fact label={t('travel.killReport.damageTaken')}>
          {detail.damageTaken === undefined ? '—' : formatCount(detail.damageTaken)}
        </Fact>
        <Fact label={t('travel.killReport.attackers')}>
          {formatCount(detail.attackers?.length ?? 0)}
        </Fact>
      </dl>
    </div>
  );
}

function AttackerRow({
  attacker,
  names,
  typeLabel,
  damageTaken,
}: {
  attacker: KillmailAttacker;
  names: Names;
  typeLabel: TypeLabel;
  damageTaken: number | undefined;
}) {
  const { t } = useTranslation();
  const { characterId, shipTypeId, weaponTypeId, damage } = attacker;
  const pilot = characterId === undefined ? undefined : names.get(characterId);
  const ship = shipTypeId === undefined ? undefined : typeLabel(shipTypeId);
  const weapon =
    weaponTypeId === undefined || weaponTypeId === shipTypeId ? undefined : typeLabel(weaponTypeId);
  return (
    <li className="flex items-center gap-2 border-b border-line/50 py-1.5 last:border-b-0">
      {characterId === undefined ? (
        <span className="size-8 shrink-0" aria-hidden="true" />
      ) : (
        <CharacterAvatar characterId={characterId} size="md" loading="lazy" />
      )}
      {shipTypeId !== undefined && (
        <TypeIcon typeId={shipTypeId} size={32} width={32} height={32} className="rounded-xs" />
      )}
      <div className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2 text-sm">
          {pilot === undefined ? (
            <span className="text-text">{ship ?? '—'}</span>
          ) : (
            <CharacterLink id={characterId!}>{pilot}</CharacterLink>
          )}
          {attacker.finalBlow && <Pill tone="accent">{t('travel.kills.modal.finalBlow')}</Pill>}
        </span>
        <span className="block text-xs text-text-dim">
          {[pilot === undefined ? undefined : ship, weapon].filter(Boolean).join(' · ')}
        </span>
        <Organisations of={attacker} names={names} />
      </div>
      {damage !== undefined && (
        <div className="shrink-0 text-right text-sm text-text tabular-nums">
          {formatCount(damage)}
          {damageTaken !== undefined && damageTaken > 0 && (
            <span className="block text-xs text-text-dim">
              {Math.round((damage / damageTaken) * 100)}%
            </span>
          )}
        </div>
      )}
    </li>
  );
}

export function KillAttackers({
  detail,
  report: { names },
  typeLabel,
}: {
  detail: KillmailDetail;
  report: KillReportData;
  typeLabel: TypeLabel;
}) {
  const { t } = useTranslation();
  const ranked = rankedAttackers(detail);
  if (ranked.length === 0) return null;
  const { shown, more } = capAttackers(ranked, ATTACKER_CAP);
  const heading = t('travel.killReport.attackers');
  return (
    <section className="border-t border-line pt-3">
      <h4 className={eyebrowClassName}>{heading}</h4>
      <ul aria-label={heading}>
        {shown.map((attacker, index) => (
          <AttackerRow
            key={index}
            attacker={attacker}
            names={names}
            typeLabel={typeLabel}
            damageTaken={detail.damageTaken}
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
