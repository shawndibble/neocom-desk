import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { KnownBlock, LoyaltyLine, StandingBlock, StationsBlock, WhereBlock } from './NpcInfoBlocks';
import type { NpcInfoTarget, OwnerTarget } from './npcInfoLoaders';
import { asAgentLevel } from '@/engine/standings';
import { cx } from '@/lib/cx';
import { accessModel, standingModel } from './npcInfoModel';
import {
  useChainData,
  useKnownRows,
  useLoyalty,
  useStationsModel,
  useWhereRows,
} from './useNpcInfo';

export default function NpcInfoView({ kind, id }: NpcInfoTarget) {
  const { t } = useTranslation();
  const target = useMemo<NpcInfoTarget>(() => ({ kind, id }), [kind, id]);
  const owner = useMemo<OwnerTarget | null>(
    () => (kind === 'agent' ? null : { kind, id }),
    [kind, id]
  );
  const chainLoad = useChainData(target);
  const data = chainLoad.data;
  const stations = useStationsModel(owner, data);
  const where = useWhereRows(target);
  const known = useKnownRows(owner, data);
  const loyaltyCorporationId = kind === 'corporation' ? id : (data?.corporationId ?? null);
  const loyalty = useLoyalty(loyaltyCorporationId);

  const standing = useMemo(
    () => (data ? standingModel(data.chain, data.nameOf, data.skills !== null) : null),
    [data]
  );
  const access = useMemo(
    () =>
      data?.skills
        ? accessModel(data.chain, data.agent ? asAgentLevel(data.agent.level) : null, data.nameOf)
        : null,
    [data]
  );

  const stationRows = stations.data;
  const knownRows = known.data;
  const whereRows = where.data;
  const loyaltyModel = loyalty.data;
  const shownStations = stationRows && stationRows.rows.length > 0 ? stationRows : null;
  const shownWhere = whereRows && whereRows.length > 0 ? whereRows : null;
  const shownKnown = knownRows && knownRows.rows.length > 0 ? knownRows : null;
  const hasLeft = standing !== null || shownStations !== null || shownWhere !== null;
  return (
    <div className="flex flex-col gap-3 text-sm">
      {chainLoad.status === 'failed' && (
        <p className="text-xs text-text-dim">{t('publicInfo.npc.standing.unavailable')}</p>
      )}
      {(hasLeft || shownKnown !== null) && (
        <div
          className={cx(
            'grid gap-3',
            hasLeft && shownKnown !== null && 'md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]'
          )}
        >
          {hasLeft && (
            <div className="flex min-w-0 flex-col gap-3">
              {standing && <StandingBlock model={standing} access={access} />}
              {shownStations && <StationsBlock model={shownStations} />}
              {shownWhere && <WhereBlock rows={shownWhere} />}
            </div>
          )}
          {shownKnown && <KnownBlock known={shownKnown} />}
        </div>
      )}
      {loyaltyModel && loyaltyCorporationId !== null && (
        <LoyaltyLine corporationId={loyaltyCorporationId} model={loyaltyModel} />
      )}
    </div>
  );
}
