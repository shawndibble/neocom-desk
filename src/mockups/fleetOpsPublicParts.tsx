import {
  Button,
  EveSsoButton,
  Field,
  Fields,
  NativeSelect,
  Panel,
  ValueList,
  ValueRow,
} from '@/components/ui';
import { VettingPublicFrame } from '@/features/corp/vetting/VettingPublicFrame';
import { OPS } from './fleetOpsFixtures';
import { PilotName } from './fleetOpsSharedParts';

const OP = OPS[3]!;

export function FleetOpPublicPage({ signedIn }: { signedIn: boolean }) {
  return (
    <VettingPublicFrame>
      <div className="space-y-1">
        <h1 className="text-xl font-semibold tracking-widest uppercase">{OP.title}</h1>
        <p className="text-sm text-text-dim">A fleet op run by {OP.creator}.</p>
      </div>
      <Panel title="Details">
        <ValueList>
          <ValueRow label="Starts" value={OP.startsAt} />
          <ValueRow label="Form up" value={OP.formUp} />
          <ValueRow label="Doctrine" value={OP.doctrine} />
          <ValueRow label="Signed up" value={OP.signedUp} />
        </ValueList>
        <p className="mt-3 text-sm">{OP.description}</p>
      </Panel>
      <Panel title="Join">
        {signedIn ? (
          <div className="space-y-3 text-sm">
            <p className="flex flex-wrap items-center gap-2">
              Signed in as <PilotName name="Aria Voss" portrait={false} />
            </p>
            <Fields variant="stacked">
              <Field label="Role" htmlFor="public-role">
                <NativeSelect id="public-role" defaultValue="DPS">
                  <option>DPS</option>
                  <option>Logistics</option>
                  <option>Tackle</option>
                </NativeSelect>
              </Field>
            </Fields>
            <div className="flex flex-wrap gap-2">
              <Button variant="primary">Sign up</Button>
              <Button>Open in Neocom Desk</Button>
            </div>
          </div>
        ) : (
          <div className="space-y-3 text-sm">
            <p>Sign in with EVE to sign up or join the waitlist.</p>
            <EveSsoButton size="large" label="Log in with EVE" pending={false} onClick={() => {}} />
          </div>
        )}
        <p className="mt-3 text-xs text-text-dim">
          Signing up shares your character name, corp and the role and ship you pick. Attendance is
          tracked for every pilot in the fleet, signed up or not.
        </p>
      </Panel>
    </VettingPublicFrame>
  );
}
