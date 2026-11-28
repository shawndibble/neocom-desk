import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  IconButton,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
  TextInput,
} from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import {
  BURST_BUFFS,
  BURST_KINDS,
  MAX_SEEN_PERCENT,
  burstBuff,
  parseSeenPercent,
  type SeenBurst,
} from '@/engine/fittings/commandBursts';
import { InlinePercent } from '@/features/refining/InlinePercent';
import { StatGroup, StatNote, StatRowContent, StatRows } from './StatFacts';
import { STAT_NOT_USED, statRowClassName } from './statKit';

const MIN_PERCENT = 0.01;
const MAX_PERCENT = MAX_SEEN_PERCENT - MIN_PERCENT;

export function SeenBurstsSection({
  seen,
  onChange,
  notUsed,
}: {
  seen: readonly SeenBurst[];
  onChange: (seen: SeenBurst[]) => void;
  notUsed: (buffId: number, strength: number) => string | undefined;
}) {
  const { t } = useTranslation();
  const [buffId, setBuffId] = useState<string>('');
  const [percentText, setPercentText] = useState('');
  const percent = parseSeenPercent(percentText);
  const free = BURST_BUFFS.filter((buff) => !seen.some((s) => s.buffId === buff.id));

  function add() {
    if (!buffId || percent === null) return;
    onChange([...seen, { buffId: Number(buffId), percent }]);
    setBuffId('');
    setPercentText('');
  }

  return (
    <StatGroup label={t('fittings.projected.seen.title')}>
      {seen.length > 0 && (
        <StatRows>
          {seen.map((entry) => {
            const name = burstBuff(entry.buffId)?.name ?? String(entry.buffId);
            const lost = notUsed(entry.buffId, entry.percent);
            return (
              <li key={entry.buffId} className={statRowClassName()}>
                <StatRowContent
                  name={<span className={lost ? STAT_NOT_USED : undefined}>{name}</span>}
                  detail={lost}
                  action={
                    <IconButton
                      variant="plain"
                      size="sm"
                      icon={<Icon.Close />}
                      label={t('fittings.projected.seen.remove', { name })}
                      onClick={() => onChange(seen.filter((s) => s.buffId !== entry.buffId))}
                    />
                  }
                  figure={
                    <InlinePercent
                      fraction={entry.percent / 100}
                      name={t('fittings.projected.seen.edit', { name })}
                      min={MIN_PERCENT}
                      max={MAX_PERCENT}
                      onCommit={(fraction) =>
                        onChange(
                          seen.map((s) =>
                            s.buffId === entry.buffId
                              ? { ...s, percent: Number((fraction * 100).toFixed(2)) }
                              : s
                          )
                        )
                      }
                    />
                  }
                />
              </li>
            );
          })}
        </StatRows>
      )}
      {free.length > 0 && (
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            add();
          }}
        >
          <Select value={buffId} onValueChange={setBuffId}>
            <SelectTrigger
              aria-label={t('fittings.projected.seen.pick')}
              size="sm"
              className="min-w-0 flex-1 sm:w-56"
            >
              <SelectValue placeholder={t('fittings.projected.seen.pickPlaceholder')} />
            </SelectTrigger>
            <SelectContent>
              {BURST_KINDS.map((kind) => {
                const options = free.filter((buff) => buff.kind === kind);
                if (options.length === 0) return null;
                return (
                  <SelectGroup key={kind}>
                    <SelectLabel>{t(`fittings.projected.seen.kind.${kind}`)}</SelectLabel>
                    {options.map((buff) => (
                      <SelectItem key={buff.id} value={String(buff.id)}>
                        {buff.name}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                );
              })}
            </SelectContent>
          </Select>
          <span className="flex items-center gap-1">
            <TextInput
              size="sm"
              inputMode="decimal"
              aria-label={t('fittings.projected.seen.percent')}
              value={percentText}
              onChange={(event) => setPercentText(event.target.value)}
              className="w-16 text-right tabular-nums"
            />
            <span className="text-text-dim">%</span>
          </span>
          <Button size="sm" type="submit" disabled={!buffId || percent === null}>
            {t('fittings.projected.seen.add')}
          </Button>
        </form>
      )}
      <StatNote>{t('fittings.projected.seen.hint')}</StatNote>
    </StatGroup>
  );
}
