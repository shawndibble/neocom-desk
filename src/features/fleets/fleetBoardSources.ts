import type { BoardCalendarEventSource, BoardClockSource } from '@/engine/character/board';
import { opState } from '@/engine/fleets/ops';
import type { FleetOp, FleetSignUp } from '@/engine/fleets/types';
import type { Translate } from '@/lib/translate';
import { audienceLabel } from './fleetLabels';

function responseOf(signUps: readonly FleetSignUp[], mine: ReadonlySet<number>) {
  const answers = signUps.filter((s) => mine.has(s.characterId)).map((s) => s.answer);
  if (answers.includes('coming')) return 'accepted' as const;
  return answers.includes('maybe') ? ('tentative' as const) : null;
}

export function toFleetOpSources(
  ops: readonly FleetOp[],
  mine: ReadonlySet<number>,
  t: Translate
): (BoardClockSource | BoardCalendarEventSource)[] {
  return ops.flatMap((op) => {
    const state = opState(op);
    if (state === 'cancelled') return [];
    const unanswered = state === 'planned' && op.takesSignUps && !mine.has(op.characterId);
    const response =
      responseOf(op.signUps, mine) ?? (unanswered ? ('not_responded' as const) : null);
    const note = [
      op.formUp,
      audienceLabel(op.audience, t),
      op.calendarEventId === null ? '' : t('fleets.integrations.inGameEvent'),
    ]
      .filter(Boolean)
      .join(' · ');
    return [
      {
        id: op.id,
        subject: op.name,
        detail: '',
        note,
        deadlineMs: op.startsAt,
        ...(state === 'live' ? { pastLabelKey: 'fleets.integrations.liveNow' } : {}),
        ...(state === 'done'
          ? { pastLabelKey: 'fleets.integrations.state.done', muted: true }
          : {}),
        ...(response && state !== 'done' ? { response, important: false } : {}),
      },
    ];
  });
}
