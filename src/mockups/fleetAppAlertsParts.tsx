import { useState } from 'react';
import { Panel, TabPanel, Tabs, useTabsId } from '@/components/ui';
import type { NotificationFeedRecord } from '@/db';
import { AggregateRow } from '@/features/notifications/AggregateRow';
import type { AlertTypeGroup } from '@/features/notifications/alertGroups';
import { AlertGroupRow } from '@/features/notifications/AlertGroupRow';
import { NO_CHANNEL_OFF } from '@/features/notifications/channelOff';
import { ChannelColumnHeadings } from '@/features/notifications/ChannelColumns';
import type { NotificationChannel } from '@/features/notifications/eventSelection';
import { MINUTE_MS } from '@/lib/age';
import { useIsPhone } from '@/lib/useIsPhone';
import { SAMPLE_CHARACTERS } from '@/storybook/sampleData';
import { OPS } from './fleetOpsFixtures';
import { NewComponent } from './NewComponent';

const EVENTS = [
  { id: 'posted', label: 'Fleet op posted', note: 'An op you can join was posted.' },
  { id: 'starting', label: 'Fleet op starting', note: 'For ops you signed up to.' },
  { id: 'invite', label: 'Waitlist invite sent', note: 'Accept the invite in your game.' },
  { id: 'cancelled', label: 'Fleet op cancelled', note: 'For ops you signed up to.' },
] as const;

export function FleetAlertSettings() {
  const tabsId = useTabsId();
  const isPhone = useIsPhone();
  const [off, setOff] = useState<ReadonlySet<string>>(new Set(['posted:browser']));
  const characters = SAMPLE_CHARACTERS.map(({ characterId, name }) => ({ characterId, name }));
  const toggle = (key: string) =>
    setOff((current) => {
      const next = new Set(current);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  return (
    <div className="mx-auto max-w-page space-y-2 p-4">
      <Tabs
        tabsId={tabsId}
        label="Alert topics"
        value="fleet"
        onChange={() => undefined}
        tabs={[
          { id: 'skills', label: 'Skills' },
          { id: 'industry', label: 'Industry and PI' },
          { id: 'market', label: 'Market' },
          { id: 'mail', label: 'Mail and calendar' },
          { id: 'fleet', label: 'Fleet ops', count: EVENTS.length },
          { id: 'world', label: 'Other' },
        ]}
      />
      <TabPanel tabsId={tabsId} tabId="fleet">
        <NewComponent name="FleetOpAlertEvents">
          <div className="rounded-xs border border-line bg-panel/85">
            <ChannelColumnHeadings />
            <ul className="divide-y divide-line">
              {EVENTS.map((event) => (
                <AggregateRow
                  key={event.id}
                  label={event.label}
                  characters={characters}
                  availability={() => ({ enabled: true, reason: null })}
                  readValue={(_, channel: NotificationChannel) =>
                    !off.has(`${event.id}:${channel}`)
                  }
                  onToggleAll={(_, channel) => toggle(`${event.id}:${channel}`)}
                  onToggleOne={(_, channel) => toggle(`${event.id}:${channel}`)}
                  channelOff={NO_CHANNEL_OFF}
                  visibleCharacterIds={null}
                  forceExpanded={false}
                  isDesktop={!isPhone}
                  notes={<p className="text-[0.6875rem] text-text-dim">{event.note}</p>}
                  warnAhead={
                    event.id === 'starting'
                      ? {
                          label: 'Warn 30 minutes ahead',
                          body: <p className="text-xs text-text-dim">Minutes before the start.</p>,
                        }
                      : undefined
                  }
                />
              ))}
            </ul>
          </div>
        </NewComponent>
      </TabPanel>
    </div>
  );
}

const FEED = [
  {
    key: 'invite',
    label: 'Waitlist invite sent',
    body: `${OPS[0]!.boss} invited you to ${OPS[0]!.title}. Accept it in your game.`,
    minutesAgo: 1,
    severity: 'warning',
  },
  {
    key: 'starting',
    label: 'Fleet op starting',
    body: `${OPS[3]!.title} starts in 30 minutes. Form up in ${OPS[3]!.formUp}.`,
    minutesAgo: 12,
    severity: 'watch',
  },
  {
    key: 'cancelled',
    label: 'Fleet op cancelled',
    body: `${OPS[1]!.title} on ${OPS[1]!.startsAt} was cancelled by ${OPS[1]!.creator}.`,
    minutesAgo: 95,
    severity: 'warning',
  },
  {
    key: 'posted',
    label: 'Fleet op posted',
    body: `${OPS[2]!.title} · ${OPS[2]!.startsAt} · ${OPS[2]!.audienceName}`,
    minutesAgo: 240,
    severity: 'watch',
  },
] as const;

function feedGroup(item: (typeof FEED)[number], now: number): AlertTypeGroup {
  const firedAt = now - item.minutesAgo * MINUTE_MS;
  const entry: NotificationFeedRecord = {
    id: item.key,
    characterId: SAMPLE_CHARACTERS[0]!.characterId,
    eventId: 'calendarEventStarting',
    title: item.label,
    body: item.body,
    firedAt,
  };
  return {
    key: 'event:calendarEventStarting',
    target: { kind: 'event', eventId: 'calendarEventStarting' },
    severity: item.severity,
    count: 1,
    newestFiredAt: firedAt,
    entries: [entry],
    characterIds: [entry.characterId],
  };
}

export function FleetAlertFeed() {
  const [now] = useState(() => Date.now());
  const isPhone = useIsPhone();
  const noop = () => undefined;
  return (
    <div className="mx-auto max-w-2xl p-4">
      <NewComponent name="FleetOpAlertEntries">
        <Panel title="Alerts" padded={false}>
          <ul>
            {FEED.map((item) => (
              <AlertGroupRow
                key={item.key}
                group={feedGroup(item, now)}
                label={item.label}
                now={now}
                shown={undefined}
                leaving={false}
                buttonSize={isPhone ? 'md' : 'sm'}
                onOpen={noop}
                onToggle={noop}
                onDismiss={noop}
                onAcknowledge={noop}
                onSnooze={noop}
                onStop={noop}
                onSettings={noop}
              />
            ))}
          </ul>
        </Panel>
      </NewComponent>
    </div>
  );
}
