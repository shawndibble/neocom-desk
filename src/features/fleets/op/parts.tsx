import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { CharacterAvatar, IconButton } from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { Pill, type PillTone } from '@/components/ui/Pill';
import { StandingTag } from '@/features/character/StandingTag';
import type { EffectiveStanding } from '@/features/character/contactStandings';
import { CharacterLink, ItemInfoLink } from '@/features/entities/EntityLink';
import { useIsPhone } from '@/lib/useIsPhone';
import type { FleetOp, FleetOpState, FleetPilotShip } from '@/engine/fleets/types';
import { CanFlyMark, MissingSkillsMark } from '../FitMarks';

const STATE_TONE: Record<FleetOpState, PillTone> = {
  planned: 'accent',
  live: 'success',
  done: 'neutral',
  cancelled: 'danger',
};

export function StatePill({ state }: { state: FleetOpState }) {
  const { t } = useTranslation();
  return <Pill tone={STATE_TONE[state]}>{t(`fleets.op.state.${state}`)}</Pill>;
}

export function ShipName({ typeId, name }: { typeId: number; name: string }) {
  return (
    <ItemInfoLink typeId={typeId} itemName={name}>
      {name}
    </ItemInfoLink>
  );
}

export function PilotName({
  characterId,
  name,
  portrait = true,
  standing,
  mark,
  detail,
}: {
  characterId: number;
  name: string | undefined;
  portrait?: boolean;
  standing?: EffectiveStanding;
  mark?: ReactNode;
  detail?: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <span className="inline-flex items-center gap-2">
      {portrait && <CharacterAvatar characterId={characterId} size={detail ? 'md' : 'sm'} />}
      <span className="min-w-0">
        <span className="flex flex-wrap items-center gap-1.5">
          <CharacterLink id={characterId}>{name ?? t('fleets.op.unnamedPilot')}</CharacterLink>
          {standing && <StandingTag standing={standing} />}
          {mark}
        </span>
        {detail && (
          <span className="flex flex-wrap items-center gap-x-1.5 text-xs font-normal text-text-dim">
            {detail}
          </span>
        )}
      </span>
    </span>
  );
}

export function SkillCheck({
  op,
  pilot,
  own,
}: {
  op: FleetOp;
  pilot: FleetPilotShip;
  own: boolean;
}) {
  const { t } = useTranslation();
  const phone = useIsPhone();
  const report = pilot.skills;
  if (report === null) {
    const label = t('fleets.signups.skillsNotShared');
    return phone ? (
      <IconButton
        size="sm"
        variant="plain"
        label={label}
        tooltip={label}
        openOnTap
        icon={<Icon.Skills className="text-text-dim" />}
      />
    ) : (
      <Pill>{label}</Pill>
    );
  }
  if (report.missing.length === 0) return <CanFlyMark />;
  const canFly = op.fits
    .filter((fit) => report.canFlyFitIds.includes(fit.id))
    .map((fit) => fit.name)
    .join(', ');
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
      <MissingSkillsMark characterId={own ? pilot.characterId : null} skills={report.missing} />
      {!phone && canFly && (
        <span className="text-xs text-text-dim">
          {t('fleets.signups.canFlyNow', { fits: canFly })}
        </span>
      )}
    </span>
  );
}

export function NoSignUpPill() {
  const { t } = useTranslation();
  return <Pill>{t('fleets.attendance.noSignUp')}</Pill>;
}
