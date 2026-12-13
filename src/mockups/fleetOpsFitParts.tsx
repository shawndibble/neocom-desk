import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  buttonClassName,
  Checkbox,
  Field,
  Fields,
  IconButton,
  NativeSelect,
  plainTextActionClassName,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Radio,
  SegmentedControl,
  StandingIcon,
  TextArea,
} from '@/components/ui';
import { tappableRowClassName } from '@/components/ui/controlStyles';
import * as Icon from '@/components/ui/icons';
import { Pill } from '@/components/ui/Pill';
import { Well } from '@/components/ui/Well';
import { cx } from '@/lib/cx';
import {
  DOCTRINE_FITS,
  STANDINGS,
  type DoctrineMatch,
  type MockDoctrineFit,
  type SkillResult,
} from './fleetOpsFixtures';
import { NewComponent } from './NewComponent';
import { ShipName } from './fleetOpsSharedParts';

const MATCH = {
  full: { label: 'Full doctrine', icon: Icon.Succeeded, className: 'text-success' },
  partial: { label: 'Partial doctrine', icon: Icon.Warn, className: 'text-warning' },
  none: { label: 'Not doctrine', icon: Icon.Blocked, className: 'text-text-dim' },
} as const;

export function DoctrineMark({ match, ship }: { match: DoctrineMatch; ship: string }) {
  const { label, icon: Glyph, className } = MATCH[match.state];
  return (
    <Popover>
      <PopoverTrigger asChild>
        <IconButton
          size="sm"
          variant="plain"
          label={`${ship}: ${label}`}
          icon={<Glyph className={className} />}
        />
      </PopoverTrigger>
      <PopoverContent
        collisionPadding={8}
        aria-label={`${ship}: ${label}`}
        className="w-72 max-w-[calc(100vw-1rem)] space-y-2 p-3 text-sm"
      >
        <p className="font-semibold">{label}</p>
        {match.state === 'full' && <p className="text-text-dim">Every module and rig matches.</p>}
        {match.state === 'none' && (
          <p className="text-text-dim">This op has no doctrine fit for this hull.</p>
        )}
        {match.state === 'partial' && (
          <dl className="space-y-1">
            {match.missing.map((line) => (
              <div key={line} className="flex justify-between gap-2">
                <dt className="text-warning">Missing</dt>
                <dd className="text-right">{line}</dd>
              </div>
            ))}
            {match.extra.map((line) => (
              <div key={line} className="flex justify-between gap-2">
                <dt className="text-text-dim">Extra</dt>
                <dd className="text-right">{line}</dd>
              </div>
            ))}
          </dl>
        )}
      </PopoverContent>
    </Popover>
  );
}

export function SkillCheck({ result }: { result: SkillResult }) {
  if (result.state === 'ok') return <Pill tone="success">Can fly it</Pill>;
  if (result.state === 'not-shared') return <Pill>Skills not shared</Pill>;
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
      <Popover>
        <PopoverTrigger asChild>
          <button type="button" className={plainTextActionClassName('py-1 text-xs text-warning')}>
            {result.skills.length === 1
              ? '1 skill missing'
              : `${result.skills.length} skills missing`}
          </button>
        </PopoverTrigger>
        <PopoverContent
          collisionPadding={8}
          aria-label="Missing skills"
          className="w-64 p-3 text-sm"
        >
          <ul className="space-y-1">
            {result.skills.map((skill) => (
              <li key={skill}>{skill}</li>
            ))}
          </ul>
        </PopoverContent>
      </Popover>
      {result.canFly.length > 0 && (
        <span className="text-xs text-text-dim">Can fly: {result.canFly.join(', ')}</span>
      )}
    </span>
  );
}

export function PilotStanding({ name }: { name: string }) {
  const standing = STANDINGS[name];
  if (!standing) return null;
  return <StandingIcon value={standing.value} label={`${standing.from} ${standing.value}`} />;
}

export function FitDetail({ fit }: { fit: MockDoctrineFit }) {
  return (
    <div className="space-y-2 text-xs">
      <ul className="space-y-0.5 text-text-dim">
        {fit.modules.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      {fit.missingSkills.length > 0 && (
        <p className="text-warning">You are missing: {fit.missingSkills.join(', ')}</p>
      )}
      <Link to="/fittings" className={buttonClassName({ size: 'sm' })}>
        Open in Fittings
      </Link>
    </div>
  );
}

export function FlyPill({ fit }: { fit: MockDoctrineFit }) {
  return fit.missingSkills.length === 0 ? (
    <Pill tone="success">Can fly</Pill>
  ) : (
    <Pill tone="warning">
      {fit.missingSkills.length === 1
        ? '1 skill short'
        : `${fit.missingSkills.length} skills short`}
    </Pill>
  );
}

export type FitSource = 'doctrine' | 'saved' | 'paste';

const PASTED_FIT = `[Ferox, Home defence]
Magnetic Field Stabilizer II
Magnetic Field Stabilizer II
Large Shield Extender II
250mm Railgun II`;

export function FitPicker({ initialSource = 'doctrine' }: { initialSource?: FitSource }) {
  const [source, setSource] = useState<FitSource>(initialSource);
  const [picked, setPicked] = useState('basilisk');
  return (
    <NewComponent name="FitPicker">
      <div className="space-y-3">
        <fieldset>
          <legend className="mb-1 text-xs text-text-dim">The ship you will bring</legend>
          <SegmentedControl
            label="The ship you will bring"
            value={source}
            onChange={setSource}
            options={[
              { value: 'doctrine', label: 'Doctrine fit' },
              { value: 'saved', label: 'My fittings' },
              { value: 'paste', label: 'Paste' },
            ]}
          />
        </fieldset>
        {source === 'doctrine' && (
          <ul className="divide-y divide-line rounded-xs border border-line">
            {DOCTRINE_FITS.map((fit) => (
              <li key={fit.id} className="space-y-2 px-3 py-2">
                <label className={cx('flex items-center gap-2 text-sm', tappableRowClassName)}>
                  <Radio
                    name="doctrine-fit"
                    checked={picked === fit.id}
                    onChange={() => setPicked(fit.id)}
                  />
                  <span className="min-w-0 flex-1">
                    <ShipName typeId={fit.typeId} name={fit.hull} />
                    <span className="block text-xs text-text-dim">
                      {fit.name} · {fit.role}
                    </span>
                  </span>
                  <FlyPill fit={fit} />
                </label>
                {picked === fit.id && <FitDetail fit={fit} />}
              </li>
            ))}
          </ul>
        )}
        {source === 'saved' && (
          <Fields variant="stacked">
            <Field label="Fitting" htmlFor="fit-saved">
              <NativeSelect id="fit-saved" defaultValue="ferox">
                <option value="ferox">Ferox: Home defence</option>
                <option value="basi">Basilisk: Logi</option>
              </NativeSelect>
            </Field>
          </Fields>
        )}
        {source === 'paste' && (
          <Fields variant="stacked">
            <Field
              label="Fit text"
              htmlFor="fit-paste"
              note="Copy it from the in-game fitting window."
            >
              <TextArea id="fit-paste" rows={6} mono defaultValue={PASTED_FIT} />
            </Field>
          </Fields>
        )}
        {source !== 'doctrine' && (
          <p className="flex flex-wrap items-center gap-2 text-sm">
            <ShipName typeId={16227} name="Ferox" />
            <DoctrineMark ship="Ferox" match={{ state: 'full' }} />
            <Pill tone="success">Can fly it</Pill>
          </p>
        )}
        <Well size="lg">
          <label className={cx('flex items-start gap-2 text-sm', tappableRowClassName)}>
            <Checkbox defaultChecked />
            <span>
              Share my skill check with the FC
              <span className="block text-xs text-text-dim">
                Whether you can fly it, what is missing, and which doctrine ships you can fly.
              </span>
            </span>
          </label>
        </Well>
      </div>
    </NewComponent>
  );
}
