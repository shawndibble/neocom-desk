import { useTranslation } from 'react-i18next';
import { CharacterAvatar, RowMoreActions } from '@/components/ui';
import { DividedList } from '@/components/ui/DividedList';
import { Pill } from '@/components/ui/Pill';
import { CharacterLink } from '@/features/entities';
import { label } from '@/engine/corp/members';
import { roleLabel } from '@/engine/corp/roleAudit';

const directorFirst = (roles: readonly string[]) =>
  [...roles].sort(
    (a, b) => Number(b === 'Director') - Number(a === 'Director') || a.localeCompare(b)
  );
import { formatAge } from '@/lib/age';
import { CharacterRowMenu } from './corpRowMenus';
import type { HistoryRow, HolderRow } from './roleAudit';

export function HolderCards({ rows, loadedAt }: { rows: readonly HolderRow[]; loadedAt: number }) {
  const { t } = useTranslation();
  return (
    <DividedList as="ul" surface="none" aria-label={t('corp.roles.tableLabel')}>
      {rows.map((row) => (
        <CharacterRowMenu key={row.characterId} characterId={row.characterId} name={row.name}>
          <li
            className={`flex items-start gap-3 border-l-2 px-3 py-2.5 ${
              row.risk !== null ? 'border-l-warning' : 'border-l-transparent'
            }`}
          >
            <CharacterAvatar characterId={row.characterId} size="md" />
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex items-baseline justify-between gap-2">
                <span className="flex min-w-0 items-center gap-1.5">
                  <CharacterLink id={row.characterId} className="truncate text-sm">
                    {label(row.name, row.characterId)}
                  </CharacterLink>
                  {row.isCeo && <Pill className="shrink-0">{t('corp.members.ceo')}</Pill>}
                </span>
                {row.lastChangeMs !== null && (
                  <span className="shrink-0 text-xs tabular-nums text-text-dim">
                    {formatAge(Math.max(0, loadedAt - row.lastChangeMs), t)}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-1">
                {row.risk?.darkDays != null && (
                  <Pill tone="warning" outlined>
                    {t('corp.roles.riskDark', { days: row.risk.darkDays })}
                  </Pill>
                )}
                {row.risk?.mainLeftId != null && (
                  <Pill tone="warning" outlined>
                    {t('corp.roles.riskMainLeft')}
                  </Pill>
                )}
                {directorFirst(row.roleList).map((role) => (
                  <Pill key={role} tone={role === 'Director' ? 'accent' : 'neutral'}>
                    {roleLabel(role)}
                  </Pill>
                ))}
              </div>
              {row.risk?.mainLeftId != null && (
                <p className="text-xs text-text-dim">
                  {t('corp.roles.riskMainLeftTip', {
                    main: label(row.mainName, row.risk.mainLeftId),
                  })}
                </p>
              )}
              {row.titles !== '' && <p className="text-xs text-text-dim">{row.titles}</p>}
            </div>
            <RowMoreActions />
          </li>
        </CharacterRowMenu>
      ))}
    </DividedList>
  );
}

export function ChangeFeed({ rows, loadedAt }: { rows: readonly HistoryRow[]; loadedAt: number }) {
  const { t } = useTranslation();
  return (
    <DividedList as="ul" surface="none" aria-label={t('corp.roles.historyLabel')}>
      {rows.map((row) => (
        <CharacterRowMenu key={row.key} characterId={row.change.characterId} name={row.member}>
          <li className="flex items-start gap-3 px-3 py-2.5">
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex items-baseline justify-between gap-2">
                <CharacterLink id={row.change.characterId} className="truncate text-sm">
                  {label(row.member, row.change.characterId)}
                </CharacterLink>
                <span className="shrink-0 text-xs tabular-nums text-text-dim">
                  {formatAge(Math.max(0, loadedAt - row.change.changedAtMs), t)}
                </span>
              </div>
              <div className="flex flex-wrap gap-1">
                {row.change.granted.map((role) => (
                  <Pill key={`+${role}`} tone="success">
                    {t('corp.roles.grantedChip', { role: roleLabel(role) })}
                  </Pill>
                ))}
                {row.change.removed.map((role) => (
                  <Pill key={`-${role}`} tone="danger">
                    {t('corp.roles.removedChip', { role: roleLabel(role) })}
                  </Pill>
                ))}
              </div>
              <p className="text-xs text-text-dim">
                {t('corp.roles.byIssuer')}{' '}
                <CharacterLink id={row.change.issuerId}>
                  {label(row.issuer, row.change.issuerId)}
                </CharacterLink>
              </p>
            </div>
            <RowMoreActions />
          </li>
        </CharacterRowMenu>
      ))}
    </DividedList>
  );
}
