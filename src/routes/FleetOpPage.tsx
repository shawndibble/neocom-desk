import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import {
  EmptyState,
  entityLinkClassName,
  Spinner,
  TabPanel,
  Tabs,
  useTabsId,
  type TabItem,
} from '@/components/ui';
import { opRoster } from '@/engine/fleets/opView';
import { opState, signUpQueue, viewerOf } from '@/engine/fleets/ops';
import type { FleetOp } from '@/engine/fleets/types';
import { useCharactersOrLoading } from '@/features/character/useCharacters';
import { useFleetOp } from '@/features/fleets/fleetStore';
import { AttendanceTab } from '@/features/fleets/op/AttendanceTab';
import { OpHeader } from '@/features/fleets/op/OpHeader';
import { OverviewTab } from '@/features/fleets/op/OverviewTab';
import { RosterTab } from '@/features/fleets/op/RosterTab';
import { SignUpsTab } from '@/features/fleets/op/SignUpsTab';
import { SummaryTab } from '@/features/fleets/op/SummaryTab';
import { SyncRefusalNote } from '@/features/fleets/op/SyncRefusalNote';
import { TrackingStatus } from '@/features/fleets/op/TrackingStatus';
import { enumParam } from '@/lib/urlState';
import { useIsPhone } from '@/lib/useIsPhone';
import { useUrlParam } from '@/lib/useUrlState';

type OpTab = 'overview' | 'signups' | 'attendance' | 'roster' | 'summary';

const TAB_PARAM = enumParam<OpTab>(
  ['overview', 'signups', 'attendance', 'roster', 'summary'],
  'overview'
);

function OpView({ op, mine }: { op: FleetOp; mine: ReadonlySet<number> }) {
  const { t } = useTranslation();
  const tabsId = useTabsId();
  const phone = useIsPhone();
  const [chosen, setTab] = useUrlParam('tab', TAB_PARAM);
  const state = opState(op);
  const viewer = viewerOf(op, mine);
  const done = state === 'done';
  const queue = signUpQueue(op);
  const waiting = state === 'planned' || state === 'live' ? queue.waiting : 0;
  const signUps = !done && (op.takesSignUps || op.signUps.length > 0 || op.hasWaitlist);
  const count = waiting > 0 ? queue.signedUp : op.signUps.length;
  const tabs: TabItem[] = [
    { id: 'overview', label: t('fleets.op.tabs.overview') },
    ...(signUps
      ? [
          {
            id: 'signups' as const,
            ...(phone
              ? {
                  label: t('fleets.op.tabs.signUpsShort'),
                  count: waiting > 0 ? waiting : count,
                  countTone: waiting > 0 ? ('warning' as const) : undefined,
                }
              : {
                  label:
                    waiting > 0
                      ? t('fleets.op.tabs.signUpsWaiting', { count, waiting })
                      : t('fleets.op.tabs.signUps', { count }),
                }),
          },
        ]
      : []),
    ...(state === 'live'
      ? [{ id: 'attendance' as const, label: t('fleets.op.tabs.attendance') }]
      : []),
    ...(done
      ? [
          {
            id: 'roster' as const,
            label: t('fleets.op.tabs.roster', { count: opRoster(op).length }),
          },
          { id: 'summary' as const, label: t('fleets.op.tabs.summary') },
        ]
      : []),
  ];
  const wanted = done && (chosen === 'signups' || chosen === 'attendance') ? 'roster' : chosen;
  const tab = tabs.some((entry) => entry.id === wanted) ? wanted : 'overview';

  return (
    <div className="mx-auto max-w-page space-y-4 px-4 pt-4 pb-8">
      <OpHeader op={op} mine={mine} viewer={viewer} />
      <SyncRefusalNote op={op} />
      <TrackingStatus op={op} viewer={viewer} />
      <Tabs
        tabsId={tabsId}
        label={t('fleets.op.tabs.label')}
        value={tab}
        onChange={(id) => setTab(id as OpTab)}
        tabs={tabs}
        className="max-md:[&_[role=tab]]:px-2"
      />
      <TabPanel tabsId={tabsId} tabId={tab}>
        {tab === 'overview' && (
          <OverviewTab
            op={op}
            mine={mine}
            viewer={viewer}
            onOpenSummary={() => setTab('summary')}
          />
        )}
        {tab === 'signups' && <SignUpsTab op={op} mine={mine} viewer={viewer} />}
        {tab === 'attendance' && <AttendanceTab op={op} viewer={viewer} />}
        {tab === 'roster' && <RosterTab op={op} mine={mine} viewer={viewer} />}
        {tab === 'summary' && <SummaryTab op={op} viewer={viewer} />}
      </TabPanel>
    </div>
  );
}

export function FleetOpPage() {
  const { t } = useTranslation();
  const { opId } = useParams();
  const op = useFleetOp(opId);
  const characters = useCharactersOrLoading();
  const mine = useMemo(() => new Set(characters?.map((c) => c.characterId)), [characters]);
  if (op === undefined || characters === undefined || (op && op.id !== opId)) {
    return <Spinner block="page" label={t('common.loading')} />;
  }
  if (op === null) {
    return (
      <EmptyState
        title={t('fleets.op.missing')}
        hint={t('fleets.op.missingHint')}
        action={
          <Link to="/fleets" className={entityLinkClassName('text-sm')}>
            {t('fleets.op.back')}
          </Link>
        }
      />
    );
  }
  return <OpView key={op.id} op={op} mine={mine} />;
}
