import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import {
  buttonClassName,
  Field,
  Fields,
  Radio,
  SearchInput,
  SearchSelect,
  SegmentedControl,
  TextArea,
} from '@/components/ui';
import { tappableRowClassName } from '@/components/ui/controlStyles';
import { FieldError } from '@/components/ui/FieldError';
import { Pill } from '@/components/ui/Pill';
import type { Fitting } from '@/engine/fittings/types';
import { FLEET_OP_LIMITS, type FleetOp, type FleetSkillReport } from '@/engine/fleets/types';
import { useTypeNames } from '@/features/character/useTypeNames';
import { fittingShareCode } from '@/features/fittings/fittingExportText';
import { FITTINGS_PATH } from '@/features/fittings/fittingRoutes';
import type { useSavedFittings } from '@/features/fittings/useLibraryFittings';
import { cx } from '@/lib/cx';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { SEARCH_FROM_FITS } from './fitSearch';
import type { ChosenFit, FitChoice } from './useChosenFit';
import { AddSkills, CanFlyMark, DoctrineMark, MissingSkillsMark } from './FitMarks';
import { useFitSkills, type FleetCatalog, type FitSkillInput } from './fleetFits';
import { ShipName } from './op/parts';

function FitDetail({
  fitting,
  missing,
  characterId,
  catalog,
}: {
  fitting: Fitting;
  missing: FleetSkillReport['missing'] | undefined;
  characterId: number | null;
  catalog: FleetCatalog;
}) {
  const { t } = useTranslation();
  const names = useTypeNames(missing?.map((s) => s.skillTypeId) ?? []);
  const load = useCallback(() => fittingShareCode(fitting), [fitting]);
  const code = useKeyedLoad(catalog.toEft(fitting), load).data;
  const counts = new Map<number, number>();
  for (const module of fitting.modules) {
    counts.set(module.typeId, (counts.get(module.typeId) ?? 0) + 1);
  }
  return (
    <div className="space-y-2 text-xs">
      <ul className="space-y-0.5 text-text-dim">
        {[...counts].map(([typeId, count]) => (
          <li key={typeId}>
            {count > 1
              ? t('fleets.fit.counted', { name: catalog.typeName(typeId), number: count })
              : catalog.typeName(typeId)}
          </li>
        ))}
      </ul>
      {missing !== undefined && missing.length > 0 && (
        <p className="text-warning">
          {t('fleets.fit.youAreMissing', {
            skills: missing
              .map((s) =>
                t('fleets.fit.skillLevel', {
                  name: names.get(s.skillTypeId) ?? `#${s.skillTypeId}`,
                  level: s.level,
                })
              )
              .join(', '),
          })}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {code && (
          <Link
            to={`${FITTINGS_PATH}?${new URLSearchParams({ f: code }).toString()}`}
            className={buttonClassName({ size: 'sm' })}
          >
            {t('fleets.fit.openInFittings')}
          </Link>
        )}
        {characterId !== null && missing !== undefined && missing.length > 0 && (
          <AddSkills characterId={characterId} skills={missing} />
        )}
      </div>
    </div>
  );
}

export function FitPicker({
  op,
  catalog,
  characterId,
  choice,
  onChange,
  chosen,
  saved,
}: {
  op: FleetOp;
  catalog: FleetCatalog;
  characterId: number | null;
  choice: FitChoice;
  onChange: (next: FitChoice) => void;
  chosen: ChosenFit | null;
  saved: ReturnType<typeof useSavedFittings>;
}) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const doctrine = op.fits.flatMap((fit) => {
    const fitting = catalog.fromEft(fit.eft);
    return fitting ? [{ fit, fitting }] : [];
  });
  const inputs: FitSkillInput[] = doctrine.map(({ fit, fitting }) => ({ id: fit.id, fitting }));
  if (chosen && choice.source !== 'doctrine') {
    inputs.push({ id: `${choice.source}:${chosen.eft}`, fitting: chosen.fitting });
  }
  const skills = useFitSkills(characterId, inputs);
  const needle = query.trim().toLowerCase();
  const shown = doctrine.filter(({ fit }) =>
    `${catalog.typeName(fit.shipTypeId)} ${fit.name} ${t(`fleets.op.role.${fit.role}`)}`
      .toLowerCase()
      .includes(needle)
  );
  const flyMark = (missing: FleetSkillReport['missing'] | undefined) =>
    missing === undefined ? null : missing.length === 0 ? (
      <CanFlyMark />
    ) : (
      <MissingSkillsMark characterId={characterId} skills={missing} />
    );
  const hull = chosen ? catalog.typeName(chosen.fitting.shipTypeId) : '';
  const unreadable = choice.source === 'paste' && choice.paste.trim() !== '' && !chosen;
  return (
    <div className="space-y-3">
      <fieldset>
        <legend className="mb-1 text-xs text-text-dim">{t('fleets.fit.shipYouBring')}</legend>
        <SegmentedControl
          label={t('fleets.fit.shipYouBring')}
          value={choice.source}
          onChange={(source) => onChange({ ...choice, source })}
          options={[
            ...(doctrine.length > 0
              ? [{ value: 'doctrine' as const, label: t('fleets.fit.sourceDoctrine') }]
              : []),
            { value: 'saved' as const, label: t('fleets.fit.sourceSaved') },
            { value: 'paste' as const, label: t('fleets.fit.sourcePaste') },
          ]}
        />
      </fieldset>
      {choice.source === 'doctrine' && (
        <div className="space-y-2">
          {doctrine.length > SEARCH_FROM_FITS && (
            <SearchInput
              aria-label={t('fleets.fit.search')}
              placeholder={t('fleets.fit.searchPlaceholder')}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          )}
          <ul className="max-h-96 divide-y divide-line overflow-y-auto rounded-xs border border-line">
            {shown.map(({ fit, fitting }) => (
              <li key={fit.id} className="space-y-2 px-3 py-2">
                <div className="flex items-center gap-2 text-sm">
                  <label
                    className={cx('flex min-w-0 flex-1 items-center gap-2', tappableRowClassName)}
                  >
                    <Radio
                      name="doctrine-fit"
                      checked={choice.fitId === fit.id}
                      onChange={() => onChange({ ...choice, fitId: fit.id })}
                    />
                    <span className="min-w-0 flex-1">
                      <ShipName typeId={fit.shipTypeId} name={catalog.typeName(fit.shipTypeId)} />
                      <span className="block text-xs text-text-dim">
                        {fit.name} · {t(`fleets.op.role.${fit.role}`)}
                      </span>
                    </span>
                  </label>
                  {flyMark(skills?.get(fit.id))}
                </div>
                {choice.fitId === fit.id && (
                  <FitDetail
                    fitting={fitting}
                    missing={skills?.get(fit.id)}
                    characterId={characterId}
                    catalog={catalog}
                  />
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      {choice.source === 'saved' && (
        <Fields variant="stacked">
          <Field label={t('fleets.fit.fitting')}>
            {saved.records !== undefined && saved.records.length === 0 ? (
              <p className="text-sm text-text-dim">{t('fleets.fit.noSaved')}</p>
            ) : (
              <SearchSelect<string>
                aria-label={t('fleets.fit.fitting')}
                placeholder={t('fleets.fit.pickFitting')}
                searchPlaceholder={t('fleets.fit.searchSaved')}
                noResultsLabel={t('fleets.fit.noMatch')}
                options={(saved.records ?? []).map((record) => ({
                  id: record.id,
                  name: record.name,
                }))}
                value={choice.savedId}
                onChange={(savedId) => onChange({ ...choice, savedId })}
              />
            )}
          </Field>
        </Fields>
      )}
      {choice.source === 'paste' && (
        <Fields variant="stacked">
          <Field
            label={t('fleets.fit.fitText')}
            htmlFor="fit-paste"
            note={t('fleets.fit.fitTextNote')}
          >
            <TextArea
              id="fit-paste"
              rows={6}
              mono
              maxLength={FLEET_OP_LIMITS.eft}
              value={choice.paste}
              aria-invalid={unreadable || undefined}
              aria-describedby={unreadable ? 'fit-paste-error' : undefined}
              onChange={(event) => onChange({ ...choice, paste: event.target.value })}
            />
          </Field>
        </Fields>
      )}
      {unreadable && (
        <FieldError id="fit-paste-error" className="block text-xs">
          {t('fleets.fit.unreadable')}
        </FieldError>
      )}
      {choice.source !== 'doctrine' && chosen && (
        <p className="flex flex-wrap items-center gap-2 text-sm">
          <ShipName typeId={chosen.fitting.shipTypeId} name={hull} />
          {op.fits.length > 0 && (
            <DoctrineMark
              ship={hull}
              match={catalog.match(chosen.fitting, op.fits)}
              typeName={catalog.typeName}
            />
          )}
          {flyMark(skills?.get(`${choice.source}:${chosen.eft}`)) ?? (
            <Pill>{t('fleets.fit.skillsUnknown')}</Pill>
          )}
        </p>
      )}
    </div>
  );
}
