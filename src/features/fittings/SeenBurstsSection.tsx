import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, IconButton, SearchSelect, TextInput } from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import {
  BURST_BUFFS,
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
  const [buffId, setBuffId] = useState<number | null>(null);
  const [percentText, setPercentText] = useState('');
  const percent = parseSeenPercent(percentText);
  const free = BURST_BUFFS.filter((buff) => !seen.some((s) => s.buffId === buff.id));

  function add() {
    if (buffId === null || percent === null) return;
    onChange([...seen, { buffId, percent }]);
    setBuffId(null);
    setPercentText('');
  }

  return (
    <StatGroup label={t('fittings.projected.seen.title')}>
      {seen.length > 0 && (
        <StatRows>
          {seen.map((entry) => {
            const name = burstBuff(entry.buffId)
              ? t(`fittings.projected.burstBuff.${entry.buffId}`)
              : String(entry.buffId);
            const lost = notUsed(entry.buffId, entry.percent);
            return (
              <li key={entry.buffId} className={statRowClassName()}>
                <StatRowContent
                  inline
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
          <SearchSelect
            options={free.map((buff) => ({
              id: buff.id,
              name: t(`fittings.projected.burstBuff.${buff.id}`),
              group: t(`fittings.projected.seen.kind.${buff.kind}`),
            }))}
            value={buffId}
            onChange={setBuffId}
            placeholder={t('fittings.projected.seen.pickPlaceholder')}
            searchPlaceholder={t('fittings.projected.seen.search')}
            noResultsLabel={t('fittings.projected.seen.noMatch')}
            aria-label={t('fittings.projected.seen.pick')}
            size="sm"
            className="min-w-0 flex-1 sm:w-56"
          />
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
          <Button size="sm" type="submit" disabled={buffId === null || percent === null}>
            {t('fittings.projected.seen.add')}
          </Button>
        </form>
      )}
      <StatNote>{t('fittings.projected.seen.hint')}</StatNote>
    </StatGroup>
  );
}
