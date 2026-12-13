import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Modal, Panel, TextInput } from '@/components/ui';
import { DialogFooter } from '@/components/ui/DialogFooter';
import { PERMISSIONS, WRITE_GROUPS } from '@/esi/registry';
import { NewComponent } from './NewComponent';

function PermissionRow({
  label,
  caption,
  status = 'Not granted',
}: {
  label: string;
  caption: string;
  status?: string;
}) {
  return (
    <li className="flex items-center justify-between gap-4 border-t border-line py-2">
      <div className="min-w-0 flex-1">
        <div className="text-text">{label}</div>
        <div className="text-text-dim">{caption}</div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <span className="text-text-dim">{status}</span>
        {status === 'Not granted' && <Button size="sm">Grant</Button>}
      </div>
    </li>
  );
}

export function FleetPermissionRows() {
  const { t } = useTranslation();
  return (
    <div className="mx-auto max-w-page p-4">
      <Panel>
        <div className="space-y-3 text-xs">
          <NewComponent name="FleetReadPermissionRow">
            <ul className="pt-4 sm:pt-0">
              <PermissionRow
                label="Fleet"
                status="On by default"
                caption="Who is in your fleet, their ships and systems. Only works while you are fleet boss."
              />
              <PermissionRow
                label="Server fleet tracking"
                caption="Optional. Our server reads your fleet until the op ends, so you can close the app."
              />
            </ul>
          </NewComponent>
          <section className="space-y-1">
            <h3 className="text-sm font-semibold text-text">{t('permissions.writeSection')}</h3>
            <p className="text-text-dim">{t('permissions.writeSectionHint')}</p>
            <ul>
              {WRITE_GROUPS.map((group) => (
                <PermissionRow
                  key={group}
                  label={t(PERMISSIONS[group].labelKey)}
                  caption={t(PERMISSIONS[group].captionKey)}
                />
              ))}
            </ul>
            <NewComponent name="FleetInvitePermissionRow">
              <ul className="pt-4 sm:pt-0">
                <PermissionRow
                  label="Fleet invites"
                  caption="Send fleet invites to pilots when you press Invite."
                />
                <PermissionRow
                  label="Contact standings"
                  caption="Set a pilot's standing from Neocom Desk. It changes your in-game contacts."
                />
              </ul>
            </NewComponent>
          </section>
        </div>
      </Panel>
    </div>
  );
}

function StoreList({ children }: { children: ReactNode }) {
  return <ul className="list-disc space-y-1 pl-5 marker:text-text-faint">{children}</ul>;
}

export function FleetFaqEntry() {
  return (
    <div className="mx-auto max-w-2xl p-4">
      <Panel title="What we store">
        <NewComponent name="FleetOpStoreGroup">
          <div className="space-y-2 text-xs">
            <h3 className="text-sm font-semibold text-text">Fleet ops</h3>
            <p className="text-text-dim">Seen by the audience the creator picked.</p>
            <StoreList>
              <li>Ops you create: title, time, form-up, doctrine and who can see them.</li>
              <li>Your sign-ups: role and ship.</li>
              <li>If you choose server tracking: your fleet-read sign-in, until the op ends.</li>
              <li>Waitlist entries, with the fit you chose to share. Removed when the op ends.</li>
              <li>
                Attendance: when you were in a tracked fleet, your ship and system.{' '}
                <span className="text-text-dim">
                  This includes pilots who never signed in to Neocom Desk.
                </span>
              </li>
              <li>
                Delete all data removes the ops you ran for yourself, your alliance or a public
                link. Corp and Community ops stay with the corp or Community, and your time in
                fleets other pilots recorded stays in their records.
              </li>
              <li>Copies someone already downloaded stay on their device.</li>
            </StoreList>
            <h3 className="font-semibold text-text">How long</h3>
            <StoreList>
              <li>
                Attendance{' '}
                <span className="text-text-dim">
                  up to 30 days on our server, 1 year on a device that downloaded it
                </span>
              </li>
              <li>
                Corp and Community ops{' '}
                <span className="text-text-dim">
                  until the corp or Community deletes them. Officers and admins see all of them.
                </span>
              </li>
              <li>
                Waitlist fits <span className="text-text-dim">until the op ends</span>
              </li>
            </StoreList>
          </div>
        </NewComponent>
      </Panel>
    </div>
  );
}

export function DeleteDataWithAttendance() {
  return (
    <Modal
      open
      onClose={() => undefined}
      title="Delete all data"
      footer={
        <DialogFooter>
          <Button variant="ghost">Cancel</Button>
          <Button variant="danger">Delete all data</Button>
        </DialogFooter>
      }
    >
      <div className="space-y-3 text-sm">
        <p>
          This permanently deletes your characters&apos; synced data from the sync server and erases
          all app data from this device. The page then reloads.
        </p>
        <NewComponent name="FleetOpDeleteNote">
          <div className="space-y-2">
            <h3 className="font-semibold text-text">Your fleet ops</h3>
            <p>Deletes the ops you ran for yourself, your alliance or a public link.</p>
          </div>
        </NewComponent>
      </div>
    </Modal>
  );
}

export function WatchlistSettings() {
  return (
    <div className="mx-auto max-w-2xl p-4">
      <NewComponent name="WatchlistSettingsPanel">
        <Panel title="Watchlist" meta="Brave Mining Co">
          <div className="space-y-3 text-sm">
            <p className="text-text-dim">
              One list for your corp. Vetting and fleet public checks both read it.
            </p>
            <ul className="divide-y divide-line">
              {['Unknown Holdings', 'Red Tide Syndicate'].map((name) => (
                <li key={name} className="flex items-center justify-between gap-2 py-2">
                  <span>{name}</span>
                  <Button size="sm">Remove</Button>
                </li>
              ))}
            </ul>
            <TextInput aria-label="Add to watchlist" placeholder="Pilot, corp or alliance" />
          </div>
        </Panel>
      </NewComponent>
    </div>
  );
}
