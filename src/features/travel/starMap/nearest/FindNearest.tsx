import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SecurityStatus } from '@/components/SecurityStatus';
import {
  Checkbox,
  IconButton,
  LoadFailedState,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Spinner,
} from '@/components/ui';
import {
  focusRingClassName,
  selectTriggerClassName,
  tappableRowClassName,
} from '@/components/ui/controlStyles';
import { SelectChevron } from '@/components/ui/SelectChevron';
import { DividedList } from '@/components/ui/DividedList';
import * as Icon from '@/components/ui/icons';
import { empireFactionOf } from '@/engine/empireFactions';
import {
  FW_CONTESTED_STEPS,
  FW_SIDES,
  type FwFilter,
  type FwSide,
} from '@/engine/starMap/fwNearest';
import type { StarMapModel } from '@/engine/starMap/model';
import { loadFwStats } from '@/features/character/factionWarfare';
import { AGENT_LEVELS, type AgentLevel } from '@/engine/standings';
import { useJumpBasis } from '@/features/route/jumpBasis';
import { AgentAccessLabel } from '@/features/standings/AgentAccessLabel';
import { cx } from '@/lib/cx';
import { fixed0, fixed1 } from '@/lib/fixedFormat';
import { useIsNarrow } from '@/lib/useIsNarrow';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import type { StationServiceKey } from '@/sde/marketTypes';
import { useActiveCharacter } from '@/stores/activeCharacter';
import {
  AGENT_DIVISIONS,
  NEAREST_KINDS,
  loadNearest,
  nearestUsesCharacter,
  type AgentDivision,
  type NearestKind,
  type NearestQuery,
} from './loadNearest';
import { STATION_SERVICES } from '@/features/places';

const DIVISIONS = Object.keys(AGENT_DIVISIONS) as AgentDivision[];
const levelsOf = (division: AgentDivision) =>
  division === 'security' ? AGENT_LEVELS : AGENT_LEVELS.filter((level) => level < 5);

export interface FindNearestProps {
  model: StarMapModel;
  selectedId: number | null;
  currentId: number | null;
  onPick: (systemId: number) => void;
}

export function FindNearest({ model, selectedId, currentId, onPick }: FindNearestProps) {
  const { t } = useTranslation();
  const isNarrow = useIsNarrow();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<NearestKind>('hub');
  const [service, setService] = useState<StationServiceKey>('clone');
  const [division, setDivision] = useState<AgentDivision>('security');
  const [level, setLevel] = useState<AgentLevel>(4);
  const [side, setSide] = useState<FwSide>('enemy');
  const [minContested, setMinContested] = useState(0);
  const [vulnerableOnly, setVulnerableOnly] = useState(false);
  const characterId = useActiveCharacter((state) => state.activeCharacterId);
  const enlistment = useKeyedLoad(
    kind === 'fw' && characterId !== null ? String(characterId) : null,
    useCallback(
      () => (characterId === null ? Promise.resolve(null) : loadFwStats(characterId)),
      [characterId]
    )
  );
  const pilotFaction = empireFactionOf(enlistment.data?.factionId);
  const fw: FwFilter = { side, pilotFaction, minContested, vulnerableOnly };
  const label = t('travel.starMap.nearest.button');

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        {isNarrow ? (
          <IconButton size="md" icon={<Icon.RetargetGroup />} label={label} />
        ) : (
          <button type="button" className={selectTriggerClassName('md')}>
            <span>{label}</span>
            <SelectChevron size="md" />
          </button>
        )}
      </PopoverTrigger>
      <PopoverContent
        aria-label={label}
        align="start"
        className="w-[min(22rem,calc(100vw-2rem))] space-y-3 p-3"
      >
        <div className="flex flex-wrap gap-2">
          <Select value={kind} onValueChange={(v) => setKind(v as NearestKind)}>
            <SelectTrigger
              aria-label={t('travel.starMap.nearest.kindLabel')}
              className="w-52 max-w-full"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {NEAREST_KINDS.map((k) => (
                <SelectItem key={k} value={k}>
                  {t(`travel.starMap.nearest.kind.${k}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {kind === 'station' && (
            <Select value={service} onValueChange={(v) => setService(v as StationServiceKey)}>
              <SelectTrigger aria-label={t('travel.starMap.nearest.serviceLabel')} className="w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STATION_SERVICES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {t(`travel.starMap.nearest.service.${s}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          {kind === 'agent' && (
            <div className="flex gap-2">
              <Select
                value={division}
                onValueChange={(v) => {
                  const next = v as AgentDivision;
                  setDivision(next);
                  if (!levelsOf(next).includes(level)) setLevel(4);
                }}
              >
                <SelectTrigger
                  aria-label={t('travel.starMap.nearest.divisionLabel')}
                  className="w-36"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DIVISIONS.map((d) => (
                    <SelectItem key={d} value={d}>
                      {t(`travel.starMap.nearest.division.${d}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select
                value={String(level)}
                onValueChange={(v) => setLevel(Number(v) as AgentLevel)}
              >
                <SelectTrigger aria-label={t('travel.starMap.nearest.levelLabel')} className="w-28">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {levelsOf(division).map((l) => (
                    <SelectItem key={l} value={String(l)}>
                      {t('travel.starMap.nearest.level', { level: l })}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          {kind === 'fw' && (
            <>
              {pilotFaction !== null && (
                <Select value={side} onValueChange={(v) => setSide(v as FwSide)}>
                  <SelectTrigger
                    aria-label={t('travel.starMap.nearest.sideLabel')}
                    className="w-40"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {FW_SIDES.map((s) => (
                      <SelectItem key={s} value={s}>
                        {t(`travel.starMap.nearest.side.${s}`, {
                          faction: t(`travel.starMap.faction.${pilotFaction}`),
                        })}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              <Select
                value={String(minContested)}
                onValueChange={(v) => setMinContested(Number(v))}
              >
                <SelectTrigger
                  aria-label={t('travel.starMap.nearest.contestedLabel')}
                  className="w-40"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {FW_CONTESTED_STEPS.map((pct) => (
                    <SelectItem key={pct} value={String(pct)}>
                      {pct === 0
                        ? t('travel.starMap.nearest.contestedAny')
                        : t('travel.starMap.nearest.contestedAtLeast', { pct })}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <label className={`flex items-center gap-2 text-sm ${tappableRowClassName}`}>
                <Checkbox
                  checked={vulnerableOnly}
                  onChange={(e) => setVulnerableOnly(e.target.checked)}
                />
                <span>{t('travel.starMap.nearest.vulnerableOnly')}</span>
              </label>
            </>
          )}
        </div>
        <NearestResults
          model={model}
          query={{ kind, service, division, level, fw, characterId }}
          waiting={enlistment.status === 'loading'}
          originId={selectedId ?? currentId}
          fromSelected={selectedId !== null}
          onPick={(id) => {
            onPick(id);
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

interface NearestResultsProps {
  model: StarMapModel;
  query: NearestQuery;
  waiting: boolean;
  originId: number | null;
  fromSelected: boolean;
  onPick: (systemId: number) => void;
}

function NearestResults({
  model,
  query,
  waiting,
  originId,
  fromSelected,
  onPick,
}: NearestResultsProps) {
  const { t } = useTranslation();
  const basis = useJumpBasis();
  const { rules, network } = basis;
  const { kind, service, division, level } = query;
  const { side, pilotFaction, minContested, vulnerableOnly } = query.fw;
  const characterId = nearestUsesCharacter(query) ? query.characterId : null;
  const fwKey = kind === 'fw' ? `${side}|${pilotFaction}|${minContested}|${vulnerableOnly}` : '';
  const key =
    originId !== null && basis.hydrated && !waiting
      ? `${kind}|${service}|${division}|${level}|${fwKey}|${characterId}|${originId}|${basis.key}`
      : null;
  const loader = useCallback(
    () =>
      loadNearest(
        {
          kind,
          service,
          division,
          level,
          fw: { side, pilotFaction, minContested, vulnerableOnly },
          characterId,
        },
        originId ?? 0,
        { rules, network },
        model
      ),
    [
      kind,
      service,
      division,
      level,
      side,
      pilotFaction,
      minContested,
      vulnerableOnly,
      characterId,
      originId,
      rules,
      network,
      model,
    ]
  );
  const results = useKeyedLoad(key, loader);
  const origin = originId === null ? undefined : model.byId.get(originId);

  if (!origin)
    return <p className="text-sm text-text-dim">{t('travel.starMap.nearest.noOrigin')}</p>;

  return (
    <>
      <p className="text-xs text-text-dim">
        {t(
          fromSelected
            ? 'travel.starMap.nearest.fromSelected'
            : 'travel.starMap.nearest.fromCurrent',
          {
            system: origin.name,
          }
        )}
        {kind === 'station' && ` ${t('travel.starMap.nearest.npcOnly')}`}
      </p>
      {results.status === 'failed' ? (
        <LoadFailedState title={t('travel.starMap.nearest.failed')} onRetry={results.retry} />
      ) : results.status !== 'ready' ? (
        <Spinner block="panel" label={t('travel.starMap.nearest.loading')} />
      ) : results.data.length === 0 ? (
        <p className="text-sm text-text-dim">{t('travel.starMap.nearest.none')}</p>
      ) : (
        <DividedList as="ul" surface="none" aria-label={t('travel.starMap.nearest.resultsLabel')}>
          {results.data.map((place) => (
            <li key={place.ref ?? place.systemId}>
              <button
                type="button"
                onClick={() => onPick(place.systemId)}
                className={cx(
                  'flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-panel-2',
                  focusRingClassName
                )}
              >
                <span className="min-w-0">
                  <span className="text-accent">{place.name}</span>{' '}
                  <SecurityStatus security={model.byId.get(place.systemId)?.security ?? 0} />
                  {place.detail && (
                    <span className="block truncate text-xs text-text-dim">{place.detail}</span>
                  )}
                </span>
                <span className="ml-auto flex shrink-0 flex-col items-end">
                  <span className="tabular-nums">
                    {place.jumps === 0
                      ? t('travel.starMap.nearest.here')
                      : t('travel.starMap.nearest.jumps', { count: place.jumps })}
                  </span>
                  {place.access && <AgentAccessLabel access={place.access} />}
                  {place.taxPct !== undefined && (
                    <span className="text-xs whitespace-nowrap text-text-dim tabular-nums">
                      {t('travel.starMap.nearest.reprocessingTax', {
                        pct: Math.round(place.taxPct * 10) === 0 ? fixed0(0) : fixed1(place.taxPct),
                      })}
                    </span>
                  )}
                </span>
              </button>
            </li>
          ))}
        </DividedList>
      )}
    </>
  );
}
