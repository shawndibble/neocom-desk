import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { buttonClassName, Panel, SearchInput } from '@/components/ui';
import type { FleetOp } from '@/engine/fleets/types';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { useFitSkills, useFleetCatalog, type FitSkillInput } from '../fleetFits';
import { CanFlyMark, MissingSkillsMark } from '../FitMarks';
import { useFitLocation } from '../useFitLocation';
import { ShipName } from './parts';

const SEARCH_FROM_FITS = 8;

function ViewFitLink({ eft }: { eft: string }) {
  const { t } = useTranslation();
  const location = useFitLocation(eft);
  return location ? (
    <Link to={location} className={buttonClassName({ size: 'sm' })}>
      {t('fleets.op.ships.viewFit')}
    </Link>
  ) : null;
}

export function DoctrineShips({
  op,
  shipName,
}: {
  op: FleetOp;
  shipName: (typeId: number) => string;
}) {
  const { t } = useTranslation();
  const characterId = useActiveCharacter((s) => s.activeCharacterId);
  const [query, setQuery] = useState('');
  const catalog = useFleetCatalog();
  const inputs = useMemo<FitSkillInput[]>(
    () =>
      op.fits.flatMap((fit) => {
        const fitting = catalog?.fromEft(fit.eft);
        return fitting ? [{ id: fit.id, fitting }] : [];
      }),
    [catalog, op.fits]
  );
  const skills = useFitSkills(characterId, inputs);
  const needle = query.trim().toLowerCase();
  const searchable = op.fits.length > SEARCH_FROM_FITS;
  const shown = op.fits.filter(
    (fit) =>
      !searchable ||
      `${shipName(fit.shipTypeId)} ${fit.name} ${t(`fleets.op.role.${fit.role}`)}`
        .toLowerCase()
        .includes(needle)
  );

  return (
    <Panel title={t('fleets.op.ships.title')} padded={false}>
      {searchable && (
        <div className="px-3 py-2">
          <SearchInput
            aria-label={t('fleets.op.ships.search')}
            placeholder={t('fleets.op.ships.search')}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
      )}
      <ul className="divide-y divide-line">
        {shown.map((fit) => {
          const missing = skills?.get(fit.id);
          return (
            <li key={fit.id} className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm">
              <span className="min-w-0 flex-1">
                <ShipName typeId={fit.shipTypeId} name={shipName(fit.shipTypeId)} eft={fit.eft} />
                <span className="block text-xs text-text-dim">
                  {fit.name} · {t(`fleets.op.role.${fit.role}`)}
                  {fit.wanted !== null &&
                    ` · ${t('fleets.op.ships.wanted', { count: fit.wanted })}`}
                </span>
              </span>
              {missing &&
                (missing.length === 0 ? (
                  <CanFlyMark />
                ) : (
                  <MissingSkillsMark characterId={characterId} skills={missing} />
                ))}
              <ViewFitLink eft={fit.eft} />
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
