import { useState } from 'react';
import {
  Button,
  Checkbox,
  Field,
  Fields,
  Modal,
  NativeSelect,
  Radio,
  SegmentedControl,
  TextArea,
  TextInput,
} from '@/components/ui';
import { tappableRowClassName } from '@/components/ui/controlStyles';
import { cx } from '@/lib/cx';
import { formatTimestamp } from '@/lib/timestamp';
import { DialogFooter } from '@/components/ui/DialogFooter';
import { Well } from '@/components/ui/Well';
import { NewComponent } from './NewComponent';
import { OPS, type OpAudience } from './fleetOpsFixtures';
import { ShipName } from './fleetOpsSharedParts';

const AUDIENCE_CHOICES: readonly { id: OpAudience; label: string; hint: string }[] = [
  { id: 'me', label: 'Just me', hint: 'A private log of your own fleet.' },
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

export function OpDialog({ edit = false }: { edit?: boolean }) {
  const op = edit ? OPS[0]! : null;
  const [start, setStart] = useState('2026-12-13T19:00');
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
          <Field
            label="Starts (EVE time)"
            htmlFor="op-start"
            note={start ? `Your time: ${formatTimestamp(new Date(`${start}Z`))}` : undefined}
          >
            <TextInput
              id="op-start"
              type="datetime-local"
              value={start}
              onChange={(event) => setStart(event.target.value)}
            />
          </Field>
          <Field
            label="In-game calendar event"
            htmlFor="op-event"
            note="Time and title follow the event."
          >
            <NativeSelect id="op-event" defaultValue={edit ? 'cta' : 'none'}>
              <option value="none">Not linked</option>
              <option value="cta">Home defence CTA, 13 Dec 19:00</option>
            </NativeSelect>
          </Field>
          <Field label="Form up" htmlFor="op-formup">
            <TextInput id="op-formup" defaultValue={op?.formUp ?? ''} placeholder="System" />
          </Field>
          <Field label="Doctrine" htmlFor="op-doctrine">
            <NativeSelect id="op-doctrine" defaultValue={edit ? 'ferox' : 'none'}>
              <option value="none">Any ship</option>
              <option value="ferox">Ferox Railguns</option>
              <option value="muninn">Muninn Fleet</option>
            </NativeSelect>
          </Field>
          <Field label="Briefing" htmlFor="op-brief">
            <TextArea id="op-brief" rows={3} defaultValue={op?.description ?? ''} />
          </Field>
        </Fields>
        <div className="space-y-4">
          <AudiencePicker initial={op?.audience ?? 'corp'} />
          <label className={cx('flex items-start gap-2 text-sm', tappableRowClassName)}>
            <Checkbox defaultChecked />
            <span>
              Take sign-ups
              <span className="block text-xs text-text-dim">Open until the op starts.</span>
            </span>
          </label>
          <label className={cx('flex items-start gap-2 text-sm', tappableRowClassName)}>
            <Checkbox defaultChecked={edit} />
            <span>
              Open a waitlist
              <span className="block text-xs text-text-dim">
                Pilots x-up with a fit while the op is live.
              </span>
            </span>
          </label>
        </div>
      </div>
    </Modal>
  );
}

export function SignUpDialog() {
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
      <div className="p-4">
        <Fields variant="stacked">
          <Field label="Pilot" htmlFor="su-pilot">
            <NativeSelect id="su-pilot" defaultValue="aria">
              <option value="aria">Aria Voss</option>
              <option value="kade">Kade Orrin</option>
            </NativeSelect>
          </Field>
          <fieldset className="col-span-full">
            <legend className="mb-1 text-text-dim">Are you coming?</legend>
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
          <Field label="Role" htmlFor="su-role">
            <NativeSelect id="su-role" defaultValue="DPS">
              <option>DPS</option>
              <option>Logistics</option>
              <option>Boosts</option>
              <option>Tackle</option>
              <option>Scout</option>
            </NativeSelect>
          </Field>
          <Field label="Ship" htmlFor="su-ship">
            <NativeSelect id="su-ship" defaultValue="Muninn">
              <option>Muninn</option>
              <option>Scimitar</option>
              <option>Claymore</option>
            </NativeSelect>
          </Field>
        </Fields>
      </div>
    </Modal>
  );
}

const PASTED_FIT = `[Ferox, Home defence]
Magnetic Field Stabilizer II
Magnetic Field Stabilizer II
Large Shield Extender II
250mm Railgun II`;

export function XUpDialog({ initialSource = 'saved' }: { initialSource?: 'saved' | 'paste' }) {
  const [source, setSource] = useState<'saved' | 'paste'>(initialSource);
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
      <div className="space-y-4 p-4">
        <fieldset>
          <legend className="mb-1 text-xs text-text-dim">Where the fit comes from</legend>
          <SegmentedControl
            label="Where the fit comes from"
            value={source}
            onChange={setSource}
            options={[
              { value: 'saved', label: 'Saved fitting' },
              { value: 'paste', label: 'Paste a fit' },
            ]}
          />
        </fieldset>
        <Fields variant="stacked">
          {source === 'saved' ? (
            <Field label="Fitting" htmlFor="xu-fit">
              <NativeSelect id="xu-fit" defaultValue="ferox">
                <option value="ferox">Ferox: Home defence</option>
                <option value="basi">Basilisk: Logi</option>
              </NativeSelect>
            </Field>
          ) : (
            <Field
              label="Fit text"
              htmlFor="xu-paste"
              note="Copy it from the in-game fitting window."
            >
              <TextArea id="xu-paste" rows={6} mono defaultValue={PASTED_FIT} />
            </Field>
          )}
        </Fields>
        <p className="text-sm">
          Hull: <ShipName typeId={16227} name="Ferox" />, matches the Ferox Railguns doctrine.
        </p>
        <Well size="lg">
          <label className={cx('flex items-start gap-2 text-sm', tappableRowClassName)}>
            <Checkbox />
            <span>
              Let the FC see if I can fly this fit
              <span className="block text-xs text-text-dim">
                We read your skills and implants once, when you join. No sign-in is stored.
              </span>
            </span>
          </label>
        </Well>
      </div>
    </Modal>
  );
}

export function TrackDialog({ initialWhere = 'tab' }: { initialWhere?: 'tab' | 'server' }) {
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
