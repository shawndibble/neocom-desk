import { useState } from 'react';
import {
  Button,
  Checkbox,
  Field,
  Fields,
  Modal,
  NativeSelect,
  plainTextActionClassName,
  Radio,
  SegmentedControl,
  TextArea,
  TextInput,
} from '@/components/ui';
import { tappableRowClassName } from '@/components/ui/controlStyles';
import { cx } from '@/lib/cx';
import { useTimeFormat, type TimeFormat } from '@/lib/timeFormat';
import { MINUTE_MS } from '@/lib/age';
import { DialogFooter } from '@/components/ui/DialogFooter';
import { NewComponent } from './NewComponent';
import {
  DOCTRINE_FITS,
  type MockDoctrineFit,
  FLEET_CAP,
  OP_TYPES,
  OPS,
  type OpAudience,
  type OpType,
} from './fleetOpsFixtures';
import { FitPicker, type FitSource } from './fleetOpsFitParts';
import { useFitSearch } from './fleetFitSearch';
import { ShipName } from './fleetOpsSharedParts';

const AUDIENCE_CHOICES: readonly { id: OpAudience; label: string; hint: string }[] = [
  { id: 'me', label: 'Private', hint: 'Only you can see this op.' },
  { id: 'community', label: 'A Community', hint: 'Members of the Community you pick.' },
  { id: 'corp', label: 'My corp', hint: 'Anyone in Brave Mining Co.' },
  { id: 'alliance', label: 'My alliance', hint: 'Anyone in Northern Accord.' },
  { id: 'link', label: 'Anyone with the link', hint: 'No sign-in needed to read it.' },
];

function AudiencePicker({ initial }: { initial: OpAudience }) {
  const [value, setValue] = useState<OpAudience>(initial);
  return (
    <NewComponent name="AudiencePicker">
      <fieldset className="space-y-2">
        <legend className="mb-1 text-xs text-text-dim">Who can see it</legend>
        {AUDIENCE_CHOICES.map((choice) => (
          <label
            key={choice.id}
            className={cx('flex items-start gap-2 text-sm', tappableRowClassName)}
          >
            <Radio
              name="audience"
              checked={value === choice.id}
              onChange={() => setValue(choice.id)}
            />
            <span>
              {choice.label}
              <span className="block text-xs text-text-dim">{choice.hint}</span>
            </span>
          </label>
        ))}
        {value === 'community' && (
          <NativeSelect aria-label="Community" defaultValue="night">
            <option value="night">Night Shift Miners</option>
            <option value="incursion">Incursion Friends</option>
          </NativeSelect>
        )}
      </fieldset>
    </NewComponent>
  );
}

const asEve = (ms: number) => new Date(ms).toISOString().slice(0, 16);
const asLocal = (ms: number) => asEve(ms - new Date(ms).getTimezoneOffset() * MINUTE_MS);
const fromEve = (value: string) => Date.parse(`${value}Z`);
const fromLocal = (value: string) => Date.parse(value);

const ZONE: Record<TimeFormat, { label: string; show: (ms: number) => string }> = {
  local: { label: 'your time', show: asLocal },
  eve: { label: 'EVE time', show: asEve },
};

function StartTimeField() {
  const preferred = useTimeFormat((state) => state.value);
  const [zone, setZone] = useState<TimeFormat>(preferred);
  const [ms, setMs] = useState(() => Date.parse('2026-12-13T19:00Z'));
  const other: TimeFormat = zone === 'eve' ? 'local' : 'eve';
  return (
    <NewComponent name="DualZoneTimeField">
      <div className="space-y-1">
        <div className="flex flex-wrap items-baseline gap-x-2 text-xs text-text-dim">
          <label htmlFor="op-start">Starts ({ZONE[zone].label})</label>
          <button
            type="button"
            className={plainTextActionClassName('py-1')}
            onClick={() => setZone(other)}
          >
            Use {ZONE[other].label}
          </button>
        </div>
        <TextInput
          id="op-start"
          type="datetime-local"
          className="w-full"
          value={ZONE[zone].show(ms)}
          onChange={(event) => {
            const next = (zone === 'eve' ? fromEve : fromLocal)(event.target.value);
            if (!Number.isNaN(next)) setMs(next);
          }}
        />
        <p className="text-xs text-text-dim">
          {ZONE[other].show(ms).replace('T', ' ')} {ZONE[other].label}
        </p>
      </div>
    </NewComponent>
  );
}

function CalendarEventLink({ initial }: { initial: boolean }) {
  const [shown, setShown] = useState(initial);
  if (!shown)
    return (
      <button
        type="button"
        className={plainTextActionClassName('py-1 text-xs')}
        onClick={() => setShown(true)}
      >
        Link an in-game calendar event
      </button>
    );
  return (
    <Field
      label="In-game calendar event"
      htmlFor="op-event"
      note="The game does not let apps create events. Make it in EVE, then pick it here."
    >
      <NativeSelect id="op-event" defaultValue="cta">
        <option value="none">Not linked</option>
        <option value="cta">Home defence CTA, 13 Dec 19:00</option>
      </NativeSelect>
    </Field>
  );
}

function DoctrinePicker({ fits }: { fits: readonly MockDoctrineFit[] }) {
  const { shown, search } = useFitSearch(fits);
  const [chosen, setChosen] = useState<ReadonlySet<string>>(
    new Set(['ferox', 'basilisk', 'claymore', 'sabre'])
  );
  return (
    <NewComponent name="DoctrineFitPicker">
      <fieldset className="space-y-2">
        <legend className="mb-1 text-xs text-text-dim">
          Ships allowed, {chosen.size} ticked (none means any ship)
        </legend>
        {search}
        <ul className="max-h-96 divide-y divide-line overflow-y-auto rounded-xs border border-line">
          {shown.map((fit) => (
            <li key={fit.id} className="flex items-center gap-2 px-3 py-1.5 text-sm">
              <label className={cx('flex min-w-0 flex-1 items-center gap-2', tappableRowClassName)}>
                <Checkbox
                  checked={chosen.has(fit.id)}
                  onChange={() =>
                    setChosen((current) => {
                      const next = new Set(current);
                      if (!next.delete(fit.id)) next.add(fit.id);
                      return next;
                    })
                  }
                />
                <span className="min-w-0">
                  <ShipName typeId={fit.typeId} name={fit.hull} />
                  <span className="block text-xs text-text-dim">
                    {fit.name} · {fit.role}
                  </span>
                </span>
              </label>
              <TextInput
                size="sm"
                inputMode="numeric"
                aria-label={`${fit.hull} wanted`}
                defaultValue={String(fit.want)}
                className="w-14 text-right"
              />
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-2">
          <Button size="sm">Add from corp doctrine</Button>
          <Button size="sm">Add my fitting</Button>
          <Button size="sm">Paste a fit</Button>
        </div>
      </fieldset>
    </NewComponent>
  );
}

export function OpDialog({
  edit = false,
  type: initialType = 'combat',
  fits = DOCTRINE_FITS,
}: {
  edit?: boolean;
  type?: OpType;
  fits?: readonly MockDoctrineFit[];
}) {
  const op = edit ? OPS[0]! : null;
  const [type, setType] = useState<OpType>(initialType);
  const roles = OP_TYPES.find((entry) => entry.id === type)!.roles;
  return (
    <Modal
      open
      onClose={() => {}}
      title={edit ? 'Edit fleet op' : 'New fleet op'}
      placement="medium"
      footer={
        <DialogFooter>
          <Button>Cancel</Button>
          <Button variant="primary">{edit ? 'Save' : 'Create op'}</Button>
        </DialogFooter>
      }
    >
      <div className="grid gap-4 p-4 md:grid-cols-2">
        <Fields variant="stacked">
          <Field label="Name" htmlFor="op-name">
            <TextInput id="op-name" defaultValue={op?.title ?? ''} placeholder="Saturday roam" />
          </Field>
          <Field label="Type" htmlFor="op-type" note={`Roles: ${roles.join(', ')}`}>
            <NativeSelect
              id="op-type"
              value={type}
              onChange={(event) => setType(event.target.value as OpType)}
            >
              {OP_TYPES.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.label}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <StartTimeField />
          <CalendarEventLink initial={edit} />
          <Field label="Form up" htmlFor="op-formup">
            <TextInput id="op-formup" defaultValue={op?.formUp ?? ''} placeholder="System" />
          </Field>
          <Field label="Briefing" htmlFor="op-brief">
            <TextArea id="op-brief" rows={3} defaultValue={op?.description ?? ''} />
          </Field>
          <DoctrinePicker fits={fits} />
        </Fields>
        <div className="space-y-4">
          <AudiencePicker initial={op?.audience ?? 'corp'} />
          <label className={cx('flex items-start gap-2 text-sm', tappableRowClassName)}>
            <Checkbox defaultChecked />
            <span>
              Take sign-ups
              <span className="block text-xs text-text-dim">Before the op: who plans to come.</span>
            </span>
          </label>
          <label className={cx('flex items-start gap-2 text-sm', tappableRowClassName)}>
            <Checkbox defaultChecked />
            <span>
              Open a waitlist
              <span className="block text-xs text-text-dim">
                While the op is live: pilots x-up for an invite.
              </span>
            </span>
          </label>
          <Fields variant="stacked">
            <Field
              label="Pilot limit"
              htmlFor="op-limit"
              note="Sign-ups past this join the waitlist."
            >
              <TextInput
                id="op-limit"
                inputMode="numeric"
                defaultValue={String(FLEET_CAP)}
                className="w-24"
              />
            </Field>
          </Fields>
        </div>
      </div>
    </Modal>
  );
}

export function SignUpDialog({
  initialSource = 'doctrine',
  fits,
}: {
  initialSource?: FitSource;
  fits?: readonly MockDoctrineFit[];
}) {
  const [answer, setAnswer] = useState<'coming' | 'maybe'>('coming');
  return (
    <Modal
      open
      onClose={() => {}}
      title="Sign up: Alliance stratop"
      footer={
        <DialogFooter>
          <Button>Cancel</Button>
          <Button variant="primary">Sign up</Button>
        </DialogFooter>
      }
    >
      <div className="space-y-4 p-4">
        <Fields variant="stacked">
          <Field label="Pilot" htmlFor="su-pilot">
            <NativeSelect id="su-pilot" defaultValue="aria">
              <option value="aria">Aria Voss</option>
              <option value="kade">Kade Orrin</option>
            </NativeSelect>
          </Field>
        </Fields>
        <fieldset>
          <legend className="mb-1 text-xs text-text-dim">Are you coming?</legend>
          <SegmentedControl
            label="Are you coming?"
            value={answer}
            onChange={setAnswer}
            options={[
              { value: 'coming', label: 'Coming' },
              { value: 'maybe', label: 'Maybe' },
            ]}
          />
        </fieldset>
        <FitPicker initialSource={initialSource} fits={fits} />
      </div>
    </Modal>
  );
}

export function XUpDialog({
  initialSource = 'doctrine',
  fits,
}: {
  initialSource?: FitSource;
  fits?: readonly MockDoctrineFit[];
}) {
  return (
    <Modal
      open
      onClose={() => {}}
      title="x-up: Home defence"
      footer={
        <DialogFooter>
          <Button>Cancel</Button>
          <Button variant="primary">Join waitlist</Button>
        </DialogFooter>
      }
    >
      <div className="p-4">
        <FitPicker initialSource={initialSource} fits={fits} />
      </div>
    </Modal>
  );
}

export function TrackDialog({
  initialWhere = 'tab',
  unplanned = false,
}: {
  initialWhere?: 'tab' | 'server';
  unplanned?: boolean;
}) {
  const [where, setWhere] = useState<'tab' | 'server'>(initialWhere);
  const option = (value: 'tab' | 'server', label: string, hint: string) => (
    <label className={cx('flex items-start gap-2 text-sm', tappableRowClassName)}>
      <Radio
        name="track-where"
        checked={where === value}
        onChange={() => setWhere(value)}
        className="mt-0.5"
      />
      <span>
        {label}
        <span className="block text-xs text-text-dim">{hint}</span>
      </span>
    </label>
  );
  return (
    <Modal
      open
      onClose={() => {}}
      title="Start tracking"
      footer={
        <DialogFooter>
          <Button>Cancel</Button>
          <Button variant="primary">
            {where === 'tab' ? 'Start tracking' : 'Grant in EVE and start'}
          </Button>
        </DialogFooter>
      }
    >
      <NewComponent name="TrackingWhereChoice">
        <fieldset className="space-y-3 p-4">
          <legend className="sr-only">Where tracking runs</legend>
          {unplanned && (
            <p className="text-sm">
              No op is planned, so this starts a Private one. Only you can see it.
            </p>
          )}
          {option(
            'tab',
            'In this tab',
            'Keep the app open. Attendance can have gaps while the window is hidden or the computer sleeps.'
          )}
          {option(
            'server',
            'On our server',
            'Covers the whole op, even with the app closed. Our server holds your fleet-read sign-in until the op ends.'
          )}
        </fieldset>
      </NewComponent>
    </Modal>
  );
}
