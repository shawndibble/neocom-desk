import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  Checkbox,
  Field,
  Fields,
  NativeSelect,
  SearchInput,
  SearchSelect,
  TextArea,
  TextInput,
} from '@/components/ui';
import { tappableRowClassName } from '@/components/ui/controlStyles';
import { FieldError } from '@/components/ui/FieldError';
import type { Fitting } from '@/engine/fittings/types';
import { defaultRole } from '@/engine/fleets/fits';
import {
  FLEET_CAP,
  FLEET_OP_LIMITS,
  FLEET_ROLES,
  type FleetFit,
  type FleetOpType,
  type FleetRole,
} from '@/engine/fleets/types';
import { useCorpDoctrineFittings } from '@/features/fittings/corpDoctrineFittings';
import { useSavedFittings } from '@/features/fittings/useLibraryFittings';
import { cx } from '@/lib/cx';
import { toggleInSet } from '@/lib/sets';
import { fittingFromCode, type FleetCatalog } from './fleetFits';
import { SEARCH_FROM_FITS } from './fitSearch';
import { ShipName } from './op/parts';

type Adding = 'corp' | 'saved' | 'paste' | null;

export function DoctrineFitPicker({
  characterId,
  catalog,
  type,
  fits,
  chosen,
  onChange,
}: {
  characterId: number | null;
  catalog: FleetCatalog;
  type: FleetOpType;
  fits: readonly FleetFit[];
  chosen: ReadonlySet<string>;
  onChange: (fits: FleetFit[], chosen: ReadonlySet<string>) => void;
}) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState<Adding>(null);
  const [paste, setPaste] = useState('');
  const [failed, setFailed] = useState(false);
  const corp = useCorpDoctrineFittings(characterId);
  const saved = useSavedFittings(characterId);
  const roles: readonly FleetRole[] = FLEET_ROLES[type];
  const show = (next: Adding) => {
    setAdding(next);
    setFailed(false);
  };

  const add = (fitting: Fitting, eft = catalog.toEft(fitting)) => {
    const id = crypto.randomUUID();
    const fit: FleetFit = {
      id,
      name: fitting.name.slice(0, FLEET_OP_LIMITS.fitName),
      shipTypeId: fitting.shipTypeId,
      role: defaultRole(catalog.hullOf(fitting.shipTypeId), type),
      wanted: null,
      eft,
    };
    onChange([...fits, fit], new Set([...chosen, id]));
    show(null);
    setPaste('');
  };
  const addCode = async (code: string, name: string) => {
    const fitting = await fittingFromCode(code, name);
    if (fitting) add(fitting);
    else setFailed(true);
  };
  const patch = (id: string, change: Partial<FleetFit>) =>
    onChange(
      fits.map((fit) => (fit.id === id ? { ...fit, ...change } : fit)),
      chosen
    );
  const toggle = (id: string) => onChange([...fits], toggleInSet(chosen, id));

  const needle = query.trim().toLowerCase();
  const shown = fits.filter((fit) =>
    `${catalog.typeName(fit.shipTypeId)} ${fit.name} ${t(`fleets.op.role.${fit.role}`)}`
      .toLowerCase()
      .includes(needle)
  );
  const records = adding === 'corp' ? corp.rows : (saved.records ?? []);

  return (
    <fieldset className="space-y-2">
      <legend className="mb-1 text-xs text-text-dim">
        {t('fleets.dialog.shipsAllowed', { count: chosen.size })}
      </legend>
      {fits.length > SEARCH_FROM_FITS && (
        <SearchInput
          aria-label={t('fleets.fit.search')}
          placeholder={t('fleets.fit.searchPlaceholder')}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      )}
      {fits.length > 0 && (
        <ul className="max-h-96 divide-y divide-line overflow-y-auto rounded-xs border border-line">
          {shown.map((fit) => {
            const hull = catalog.typeName(fit.shipTypeId);
            const stale = !roles.includes(fit.role);
            const needsRole = stale && chosen.has(fit.id);
            return (
              <li key={fit.id} className="flex flex-wrap items-center gap-2 px-3 py-1.5 text-sm">
                <label
                  className={cx('flex min-w-0 flex-1 items-center gap-2', tappableRowClassName)}
                >
                  <Checkbox checked={chosen.has(fit.id)} onChange={() => toggle(fit.id)} />
                  <span className="min-w-0">
                    <ShipName typeId={fit.shipTypeId} name={hull} />
                    <span className="block text-xs text-text-dim">{fit.name}</span>
                  </span>
                </label>
                <NativeSelect
                  size="sm"
                  aria-label={t('fleets.dialog.roleOf', { ship: hull })}
                  value={stale ? '' : fit.role}
                  aria-invalid={needsRole || undefined}
                  aria-describedby={needsRole ? `op-role-${fit.id}` : undefined}
                  onChange={(event) => patch(fit.id, { role: event.target.value as FleetRole })}
                >
                  {stale && (
                    <option value="" disabled>
                      {t('fleets.dialog.pickRole')}
                    </option>
                  )}
                  {roles.map((role) => (
                    <option key={role} value={role}>
                      {t(`fleets.op.role.${role}`)}
                    </option>
                  ))}
                </NativeSelect>
                <label className="flex items-center gap-1.5 text-xs text-text-dim">
                  {t('fleets.dialog.wanted')}
                  <TextInput
                    size="sm"
                    inputMode="numeric"
                    aria-label={t('fleets.dialog.wantedOf', { ship: hull })}
                    value={fit.wanted ?? ''}
                    onChange={(event) => {
                      const digits = event.target.value.replace(/\D/g, '');
                      patch(fit.id, {
                        wanted: digits === '' ? null : Math.min(Number(digits), FLEET_CAP),
                      });
                    }}
                    className="w-14 text-right"
                  />
                </label>
                {needsRole && (
                  <FieldError id={`op-role-${fit.id}`} className="block w-full text-xs">
                    {t('fleets.dialog.roleGone', {
                      role: t(`fleets.op.role.${fit.role}`),
                      type: t(`fleets.op.type.${type}`),
                    })}
                  </FieldError>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        {corp.rows.length > 0 && (
          <Button size="sm" onClick={() => show('corp')}>
            {t('fleets.dialog.addCorpFit')}
          </Button>
        )}
        <Button size="sm" onClick={() => show('saved')}>
          {t('fleets.dialog.addSavedFit')}
        </Button>
        <Button size="sm" onClick={() => show('paste')}>
          {t('fleets.dialog.pasteFit')}
        </Button>
      </div>
      {(adding === 'corp' || adding === 'saved') &&
        (records.length === 0 ? (
          <p className="text-xs text-text-dim">{t('fleets.fit.noSaved')}</p>
        ) : (
          <SearchSelect<string>
            aria-label={t('fleets.fit.fitting')}
            placeholder={t('fleets.fit.pickFitting')}
            searchPlaceholder={t('fleets.fit.searchSaved')}
            noResultsLabel={t('fleets.fit.noMatch')}
            options={records.map((record) => ({ id: record.id, name: record.name }))}
            value={null}
            onChange={(id) => {
              if (adding === 'corp') {
                const row = corp.rows.find((r) => r.id === id);
                if (row) void addCode(row.code, row.name);
              } else {
                const record = saved.records?.find((r) => r.id === id);
                if (record) void addCode(record.code, record.name);
              }
            }}
          />
        ))}
      {adding === 'paste' && (
        <div className="space-y-2">
          <Fields variant="stacked">
            <Field
              label={t('fleets.fit.fitText')}
              htmlFor="op-fit-paste"
              note={t('fleets.fit.fitTextNote')}
            >
              <TextArea
                id="op-fit-paste"
                rows={6}
                mono
                maxLength={FLEET_OP_LIMITS.eft}
                value={paste}
                onChange={(event) => {
                  setPaste(event.target.value);
                  setFailed(false);
                }}
              />
            </Field>
          </Fields>
          <Button
            size="sm"
            onClick={() => {
              const fitting = catalog.fromEft(paste);
              if (fitting) add(fitting, paste);
              else setFailed(true);
            }}
          >
            {t('fleets.dialog.addPasted')}
          </Button>
        </div>
      )}
      {failed && (
        <FieldError id="op-fit-error" className="block text-xs">
          {t('fleets.fit.unreadable')}
        </FieldError>
      )}
    </fieldset>
  );
}
