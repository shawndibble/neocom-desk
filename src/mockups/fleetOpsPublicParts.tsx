import { Button, Field, Fields, NativeSelect, Panel, ValueList, ValueRow } from '@/components/ui';
import { ShareShell } from '@/features/share/ShareShell';
import { OPS } from './fleetOpsFixtures';
import { PilotName } from './fleetOpsSharedParts';

const OP = OPS[3]!;

export function FleetOpPublicPage({ signedIn }: { signedIn: boolean }) {
  return (
    <ShareShell title={OP.title} openInApp={{ path: `/fleets/${OP.id}` }}>
      <div className="space-y-1">
        <p className="text-xl font-semibold tracking-widest uppercase" aria-hidden="true">
          {OP.title}
        </p>
        <p className="text-sm text-text-dim">A fleet op run by {OP.creator}.</p>
      </div>
      <Panel title="Details">
        <ValueList>
          <ValueRow label="Starts" value={OP.startsAt} />
          <ValueRow label="Form up" value={OP.formUp} />
          <ValueRow label="Doctrine" value={OP.doctrine} />
        </ValueList>
        <p className="mt-3 text-sm">{OP.description}</p>
      </Panel>
      <Panel title="Sign up">
        {signedIn ? (
          <div className="space-y-3 text-sm">
            <p className="flex flex-wrap items-center gap-2">
              Signing up as <PilotName name="Aria Voss" portrait={false} />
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
            <Button variant="primary">Sign up</Button>
          </div>
        ) : (
          <p className="text-sm">Log in with EVE at the top to sign up or join the waitlist.</p>
        )}
        <p className="mt-3 text-xs text-text-dim">
          Signing up shares your character name, corp and the role and ship you pick.
        </p>
      </Panel>
    </ShareShell>
  );
}
