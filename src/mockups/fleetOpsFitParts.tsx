import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Button,
  buttonClassName,
  Checkbox,
  Field,
  Fields,
  IconButton,
  plainTextActionClassName,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Radio,
  SearchSelect,
  SegmentedControl,
  StandingIcon,
  TextArea,
} from '@/components/ui';
import { tappableRowClassName } from '@/components/ui/controlStyles';
import * as Icon from '@/components/ui/icons';
import { Pill } from '@/components/ui/Pill';
import { Well } from '@/components/ui/Well';
import { cx } from '@/lib/cx';
import { useIsPhone } from '@/lib/useIsPhone';
import {
  DOCTRINE_FITS,
  STANDINGS,
  type DoctrineMatch,
  type MockDoctrineFit,
  type SkillResult,
} from './fleetOpsFixtures';
import { NewComponent } from './NewComponent';
import { useFitSearch } from './fleetFitSearch';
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

function MissingSkills({
  skills,
  canFly = [],
  short,
}: {
  skills: readonly string[];
  canFly?: readonly string[];
  short: boolean;
}) {
  const phone = useIsPhone();
  const noun = skills.length === 1 ? 'skill' : 'skills';
  const label = `${skills.length} ${noun} ${short ? 'short' : 'missing'}`;
  return (
    <Popover>
      <PopoverTrigger asChild>
        {phone ? (
          <IconButton
            size="sm"
            variant="plain"
            label={label}
            icon={<Icon.Skills className="text-warning" />}
          />
        ) : (
          <button type="button" className={plainTextActionClassName('py-1 text-xs text-warning')}>
            {label}
          </button>
        )}
      </PopoverTrigger>
      <PopoverContent
        collisionPadding={8}
        aria-label="Missing skills"
        className="w-64 max-w-[calc(100vw-1rem)] space-y-2 p-3 text-sm"
      >
        <p className="font-semibold">Skills to train</p>
        <ul className="space-y-1">
          {skills.map((skill) => (
            <li key={skill}>{skill}</li>
          ))}
        </ul>
        {canFly.length > 0 && (
          <p className="text-xs text-text-dim">Can fly now: {canFly.join(', ')}</p>
        )}
        <Button size="sm">Add to skill plan</Button>
      </PopoverContent>
    </Popover>
  );
}

function CanFlyMark({ label }: { label: string }) {
  const phone = useIsPhone();
  if (!phone) return <Pill tone="success">{label}</Pill>;
  return (
    <IconButton
      size="sm"
      variant="plain"
      label="Can fly"
      tooltip="Can fly"
      openOnTap
      icon={<Icon.Ships className="text-success" />}
    />
  );
}

export function SkillCheck({ result }: { result: SkillResult }) {
  const phone = useIsPhone();
  if (result.state === 'ok') return <CanFlyMark label="Can fly it" />;
  if (result.state === 'not-shared')
    return phone ? (
      <IconButton
        size="sm"
        variant="plain"
        label="Skills not shared"
        tooltip="Skills not shared"
        openOnTap
        icon={<Icon.Skills className="text-text-dim" />}
      />
    ) : (
      <Pill>Skills not shared</Pill>
    );
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
      <MissingSkills skills={result.skills} canFly={result.canFly} short={false} />
      {!phone && result.canFly.length > 0 && (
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
      <div className="flex flex-wrap gap-2">
        <Link to="/fittings" className={buttonClassName({ size: 'sm' })}>
          Open in Fittings
        </Link>
        {fit.missingSkills.length > 0 && <Button size="sm">Add to skill plan</Button>}
      </div>
    </div>
  );
}

export function FlyPill({ fit }: { fit: MockDoctrineFit }) {
  return fit.missingSkills.length === 0 ? (
    <CanFlyMark label="Can fly" />
  ) : (
    <MissingSkills skills={fit.missingSkills} short />
  );
}

export type FitSource = 'doctrine' | 'saved' | 'paste';

const PASTED_FIT = `[Ferox, Home defence]
Magnetic Field Stabilizer II
Magnetic Field Stabilizer II
Large Shield Extender II
250mm Railgun II`;

const SAVED_FITTINGS = [
  'Ferox: Home defence',
  'Basilisk: Logi',
  'Drake: Ratting',
  'Vexor: Exploration',
  'Retriever: Belt mining',
  'Sabre: Bubbles',
  'Claymore: Shield boosts',
  'Heron: Probing',
  'Orca: Fleet support',
  'Vagabond: Roam',
].map((name, index) => ({ id: `saved-${index}`, name }));

export function FitPicker({
  initialSource = 'doctrine',
  fits = DOCTRINE_FITS,
}: {
  initialSource?: FitSource;
  fits?: readonly MockDoctrineFit[];
}) {
  const { shown, search } = useFitSearch(fits);
  const [source, setSource] = useState<FitSource>(initialSource);
  const [picked, setPicked] = useState('basilisk');
  const [saved, setSaved] = useState<string | null>('saved-0');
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
          <div className="space-y-2">
            {search}
            <ul className="max-h-96 divide-y divide-line overflow-y-auto rounded-xs border border-line">
              {shown.map((fit) => (
                <li key={fit.id} className="space-y-2 px-3 py-2">
                  <div className="flex items-center gap-2 text-sm">
                    <label
                      className={cx('flex min-w-0 flex-1 items-center gap-2', tappableRowClassName)}
                    >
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
                    </label>
                    <FlyPill fit={fit} />
                  </div>
                  {picked === fit.id && <FitDetail fit={fit} />}
                </li>
              ))}
            </ul>
          </div>
        )}
        {source === 'saved' && (
          <Fields variant="stacked">
            <Field label="Fitting">
              <SearchSelect
                aria-label="Fitting"
                searchPlaceholder="Search your fittings"
                noResultsLabel="No fitting matches"
                options={SAVED_FITTINGS}
                value={saved}
                onChange={setSaved}
              />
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
                Whether you can fly it (skills and implants), what is missing, and which doctrine
                ships you can fly.
              </span>
            </span>
          </label>
        </Well>
      </div>
    </NewComponent>
  );
}
