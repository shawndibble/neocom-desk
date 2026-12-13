import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import {
  Button,
  buttonClassName,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui';
import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import { opState } from '@/engine/fleets/ops';
import { useFleetCommand } from './fleetCommandStore';
import { changeOp, useFleetOps } from './fleetStore';

interface CalendarEventFleetOpProps {
  eventId: number;
  title: string;
  startsAt: number;
  onLeave: () => void;
}

export function CalendarEventFleetOp({
  eventId,
  title,
  startsAt,
  onLeave,
}: CalendarEventFleetOpProps) {
  const { t } = useTranslation();
  const ops = useFleetOps() ?? [];
  const [linking, setLinking] = useState(false);
  const [picked, setPicked] = useState<string | undefined>(undefined);
  const linked = ops.filter((op) => op.calendarEventId === eventId && opState(op) !== 'cancelled');
  const linkable = ops.filter((op) => op.calendarEventId === null && opState(op) === 'planned');

  return (
    <div className="space-y-2 border-t border-line pt-2">
      <p className={eyebrowClassName}>{t('fleets.integrations.eventHeading')}</p>
      <div className="flex flex-wrap items-center gap-2">
        {linked.map((op) => (
          <Link
            key={op.id}
            to={`/fleets/${op.id}`}
            onClick={onLeave}
            className={buttonClassName({ size: 'sm' })}
          >
            {t('fleets.integrations.openOp', { name: op.name })}
          </Link>
        ))}
        {linked.length === 0 && (
          <Button
            size="sm"
            onClick={() => {
              onLeave();
              useFleetCommand.getState().run({
                kind: 'new',
                initial: { name: title, startsAt, calendarEventId: eventId },
              });
            }}
          >
            {t('fleets.integrations.makeFromEvent')}
          </Button>
        )}
        {linked.length === 0 && linkable.length > 0 && !linking && (
          <Button size="sm" onClick={() => setLinking(true)}>
            {t('fleets.integrations.linkToOp')}
          </Button>
        )}
      </div>
      {linked.length === 0 && linking && (
        <div className="flex flex-wrap items-center gap-2">
          <Select value={picked} onValueChange={setPicked}>
            <SelectTrigger aria-label={t('fleets.integrations.linkPick')}>
              <SelectValue placeholder={t('fleets.integrations.linkPick')} />
            </SelectTrigger>
            <SelectContent>
              {linkable.map((op) => (
                <SelectItem key={op.id} value={op.id}>
                  {op.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            size="sm"
            disabled={picked === undefined}
            onClick={() => void changeOp(picked!, () => ({ calendarEventId: eventId }))}
          >
            {t('fleets.integrations.link')}
          </Button>
        </div>
      )}
    </div>
  );
}
