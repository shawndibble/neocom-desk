import {
  figureOpenerClassName,
  popoverValueClassName,
  touchCheckboxLabelClassName,
} from '@/components/ui/controlStyles';
import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import { plainTextActionClassName } from '@/components/ui/plainTextActionClassName';
import { Pill } from '@/components/ui/Pill';
import { BuildStrategySelect } from '@/features/industry/autoBuildShared';
import { SkillGateMarker } from '@/features/industry/SkillGateMarker';
import { TraceBadge } from '@/features/industry/TraceBadge';
import { AddPreviewReadout } from '@/features/fittings/AddPreviewReadout';
import { NeedsLoginAction } from '@/features/character/NeedsLoginAction';
import { TourVideoLink } from '@/features/landing/TourVideo';
import { VideoGroupList } from '@/features/videos/VideoGroupList';
import { helpVideoGroups } from '@/features/videos/helpVideoFeed';
import { TOUR_VIDEOS } from '@/features/videos/videoCatalog';
import { useNeedsLogin } from '@/stores/authFailure';
import { useState, type ReactNode } from 'react';
import { Chart } from '@/features/overview/widgets/charts/Chart';
import { useTranslation } from 'react-i18next';
import {
  Button,
  Caret,
  DataTable,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  IconButton,
  InfoTooltip,
  Tooltip,
  NeedsConnection,
  IskAmount,
  MenuItem,
  Modal,
  Panel,
  Popover,
  PopoverContent,
  PopoverTrigger,
  RowActionsMenu,
  RowCaret,
  SegmentedControl,
  Checkbox,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  TabPanel,
  Tabs,
  textActionClassName,
  useOpenAfterMenu,
  useTabsId,
} from '@/components/ui';
import { ExternalLink, ExternalMark } from '@/components/ui/ExternalLink';
import { HintText } from '@/components/ui/HintText';
import { PermissionCellMark } from '@/components/ui/PermissionCellMark';
import {
  activeOptionClassName,
  controlHeightClassName,
  focusRingClassName,
  focusRingInsetClassName,
  inlineLinkClassName,
  interactiveClassName,
  rowInteractiveClassName,
  toggleChipStateClassName,
} from '@/components/ui/controlStyles';
import * as Icon from '@/components/ui/icons';
import { CharacterLink, SkillLink, SystemLink } from '@/features/entities';
import { MyOrderMark } from '@/features/market/marketOrderCells';
import { HubMenu } from '@/features/market/HubMenu';
import { cx } from '@/lib/cx';
import { OfflineStrip } from '@/app/OfflineBanner';
import { MissingGrantBadge } from '@/features/notifications/ScheduledPushBadge';
import { LockDividerLine } from '@/features/miningTax/ledger/LockDividerLine';
import { ChannelOffTip } from '@/features/notifications/ChannelOffTip';
import { COUNT_ANCHORS } from '@/engine/starMap/countScale';
import { DANGER_COLOR, MAP_BG } from '@/features/travel/starMap/canvasKit';
import { HOLE_COLOR, ROUTE_COLOR } from '@/features/travel/starMap/overlays/routeDrawing';

const SAMPLE_ROWS = [
  { id: 1, name: 'Rifter' },
  { id: 2, name: 'Slasher' },
  { id: 3, name: 'Merlin' },
];

function Cue({ rule, note, children }: { rule: string; note?: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5 rounded-xs border border-line bg-panel p-3">
      <p className={eyebrowClassName}>{rule}</p>
      <div className="flex flex-wrap items-center gap-3 text-sm">{children}</div>
      {note && <p className="text-xs text-text-dim">{note}</p>}
    </div>
  );
}

function NeedsLoginSample() {
  useState(() => useNeedsLogin.setState({ value: [SAMPLE_CHARACTER_ID], hydrated: true }));
  return <NeedsLoginAction characterId={SAMPLE_CHARACTER_ID} name="Ada Vance" />;
}

const SAMPLE_CHARACTER_ID = 1;

function TabCountSample({ k }: { k: (key: string) => string }) {
  const tabsId = useTabsId();
  const [tab, setTab] = useState('content');
  return (
    <div className="w-full">
      <Tabs
        tabsId={tabsId}
        tabs={[
          { id: 'content', label: k('samples.tabContent') },
          { id: 'members', label: k('samples.tabMembers'), count: 12 },
        ]}
        value={tab}
        onChange={setTab}
        label={k('samples.tabsLabel')}
      />
      <TabPanel tabsId={tabsId} tabId={tab} className="sr-only">
        {tab === 'members' ? k('samples.tabMembers') : k('samples.tabContent')}
      </TabPanel>
    </div>
  );
}

function MenuOpensDialogSample({ k }: { k: (key: string) => string }) {
  const [open, setOpen] = useState(false);
  const afterMenu = useOpenAfterMenu();
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <IconButton
            icon={<Icon.More size={Icon.ICON_SIZE.sm} />}
            label={k('samples.menuDialogTrigger')}
          />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" onCloseAutoFocus={afterMenu.onCloseAutoFocus}>
          <DropdownMenuItem onSelect={() => afterMenu.run(() => setOpen(true))}>
            {k('samples.menuDialogItem')}
          </DropdownMenuItem>
          <DropdownMenuItem>{k('samples.menuItemDuplicate')}</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Modal open={open} onClose={() => setOpen(false)} title={k('samples.menuDialogTitle')}>
        <p className="text-sm">{k('samples.menuDialogBody')}</p>
      </Modal>
    </>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="space-y-2">
      <h3 className="text-xs font-semibold text-text">{title}</h3>
      <div className="grid gap-2 md:grid-cols-2">{children}</div>
    </div>
  );
}

function MapSample({ label, children }: { label: string; children: ReactNode }) {
  return (
    <svg
      role="img"
      aria-label={label}
      width={176}
      height={64}
      viewBox="0 0 176 64"
      className="rounded-xs text-text-dim"
      fontFamily="Inter, system-ui, sans-serif"
      fontSize={11}
    >
      <rect width={176} height={64} fill={MAP_BG} />
      {children}
    </svg>
  );
}

function MapDot({
  x,
  y,
  name,
  dim = false,
}: {
  x: number;
  y: number;
  name?: string;
  dim?: boolean;
}) {
  return (
    <g opacity={dim ? 0.45 : 1}>
      <circle cx={x} cy={y} r={3} fill="currentColor" />
      {name && (
        <text x={x + 8} y={y + 4} fill="currentColor">
          {name}
        </text>
      )}
    </g>
  );
}

function StarMapCues({ k }: { k: (key: string) => string }) {
  const { t } = useTranslation();
  return (
    <Group title={k('groups.starMap')}>
      <Cue rule={k('rules.starMapAvoided')}>
        <MapSample label={k('rules.starMapAvoided')}>
          <MapDot x={40} y={32} name={k('samples.starMapSystem')} />
          <g stroke={DANGER_COLOR} strokeWidth={2} fill="none">
            <circle cx={40} cy={32} r={7} />
            <line x1={35} y1={37} x2={45} y2={27} />
          </g>
        </MapSample>
      </Cue>
      <Cue rule={k('rules.starMapHoleExit')}>
        <MapSample label={k('rules.starMapHoleExit')}>
          <circle
            cx={30}
            cy={32}
            r={8}
            stroke={HOLE_COLOR}
            strokeWidth={2}
            strokeDasharray="3 3"
            fill="none"
          />
          <MapDot x={30} y={32} />
          <text x={42} y={36} fill="currentColor">
            {k('samples.starMapHoleExit')}
          </text>
        </MapSample>
      </Cue>
      <Cue rule={k('rules.starMapAnsiblex')}>
        <MapSample label={k('rules.starMapAnsiblex')}>
          <line x1={24} y1={20} x2={88} y2={20} stroke="currentColor" opacity={0.6} />
          <line
            x1={24}
            y1={44}
            x2={152}
            y2={44}
            stroke={ROUTE_COLOR}
            strokeWidth={1.5}
            strokeDasharray="5 4"
          />
          <MapDot x={24} y={20} />
          <MapDot x={88} y={20} />
          <MapDot x={24} y={44} />
          <MapDot x={152} y={44} />
        </MapSample>
      </Cue>
      <Cue rule={k('rules.starMapGateKills')}>
        <MapSample label={k('rules.starMapGateKills')}>
          <MapDot x={40} y={36} name={k('samples.starMapSystem')} />
          <path
            d="M49 20 L56 32 L42 32 Z"
            fill={COUNT_ANCHORS.yellow}
            stroke={MAP_BG}
            strokeWidth={2}
          />
          <text x={49} y={31} textAnchor="middle" fontSize={9} fontWeight="bold" fill={MAP_BG}>
            !
          </text>
        </MapSample>
      </Cue>
      <Cue rule={k('rules.starMapZoomStack')}>
        <div className="flex flex-col gap-1 rounded-xs border border-line bg-panel/90 p-1">
          <IconButton size="md" icon={<Icon.ZoomIn />} label={t('travel.starMap.zoomIn')} />
          <IconButton size="md" icon={<Icon.ZoomOut />} label={t('travel.starMap.zoomOut')} />
          <Tooltip content={t('travel.starMap.fitHint')}>
            <Button size="sm">{t('travel.starMap.fit')}</Button>
          </Tooltip>
        </div>
      </Cue>
      <Cue rule={k('rules.starMapSelection')}>
        <MapSample label={k('rules.starMapSelection')}>
          <g stroke="currentColor">
            <line x1={150} y1={12} x2={160} y2={52} opacity={0.25} />
            <g strokeWidth={2.5} className="text-text">
              <line x1={40} y1={32} x2={100} y2={14} />
              <line x1={40} y1={32} x2={100} y2={50} />
            </g>
          </g>
          <MapDot x={150} y={12} dim />
          <MapDot x={160} y={52} dim />
          <g className="text-text">
            <circle cx={40} cy={32} r={11} stroke="currentColor" strokeWidth={2} fill="none" />
            <MapDot x={40} y={32} />
            <MapDot x={100} y={14} name={k('samples.starMapNeighbour')} />
            <MapDot x={100} y={50} name={k('samples.starMapSystem')} />
          </g>
        </MapSample>
      </Cue>
      <Cue rule={k('rules.starMapClick')}>
        <MapSample label={k('rules.starMapClick')}>
          <g className="text-text">
            <circle cx={40} cy={32} r={11} stroke="currentColor" strokeWidth={2} fill="none" />
            <MapDot x={40} y={32} name={k('samples.starMapSystem')} />
          </g>
        </MapSample>
      </Cue>
      <Cue rule={k('rules.starMapFollow')}>
        <div className="space-y-1">
          <div className="rounded-xs border border-line bg-panel/90 px-2.5 py-1.5 text-sm text-text">
            <p className="font-medium">
              {t('travel.starMap.follow.following', { name: k('samples.character') })}
            </p>
            <p>{t('travel.starMap.follow.progress', { stop: 1, stops: 2, count: 7 })}</p>
          </div>
          <MapSample label={k('rules.starMapFollow')}>
            <circle cx={40} cy={32} r={14} stroke={ROUTE_COLOR} strokeWidth={2} fill="none" />
            <MapDot x={40} y={32} name={k('samples.starMapSystem')} />
          </MapSample>
        </div>
      </Cue>
    </Group>
  );
}

export function InteractionGrammar() {
  const { t } = useTranslation();
  const k = (key: string) => t(`interactionGrammar.${key}`);
  const [expanded, setExpanded] = useState(false);
  const [traced, setTraced] = useState(false);
  const [selected, setSelected] = useState<number | null>(2);
  const [fly, setFly] = useState('all');
  const [grouping, setGrouping] = useState('kills');

  return (
    <div className="space-y-6">
      <p className="text-sm text-text-dim">{k('intro')}</p>

      <Group title={k('groups.links')}>
        <Cue rule={k('rules.accentText')}>
          <CharacterLink id={90_000_001}>{k('samples.character')}</CharacterLink>
          <SkillLink typeId={3300}>{k('samples.skill')}</SkillLink>
          <SystemLink systemId={30_000_142}>Jita</SystemLink>
        </Cue>
        <Cue rule={k('rules.inlineLink')}>
          <span>
            {k('samples.sentenceBefore')}{' '}
            <a href="#" className={inlineLinkClassName}>
              {k('samples.inlineLink')}
            </a>{' '}
            {k('samples.sentenceAfter')}
          </span>
        </Cue>
        <Cue rule={k('rules.textAction')} note={k('notes.textAction')}>
          <button type="button" className={textActionClassName()}>
            {k('samples.textAction')}
          </button>
        </Cue>
        <Cue rule={k('rules.balanceFigure')} note={k('notes.balanceFigure')}>
          <span className="flex items-center gap-2">
            <span className="font-semibold">{k('samples.payeeName')}</span>
            <button type="button" className={plainTextActionClassName('shrink-0')}>
              <span className="font-semibold text-isk-neg tabular-nums">2,000,000 ISK</span>
            </button>
          </span>
        </Cue>
        <Cue rule={k('rules.externalLink')}>
          <ExternalLink href="https://zkillboard.com">zKillboard</ExternalLink>
          <ExternalLink href="https://evewho.com" variant="quiet">
            EveWho
          </ExternalLink>
          <Button>
            {k('samples.addToCalendar')}
            <ExternalMark />
          </Button>
        </Cue>
        <Cue rule={k('rules.mediaDialog')}>
          <TourVideoLink video="industry" />
        </Cue>
        <Cue rule={k('rules.videoList')}>
          <VideoGroupList
            groups={helpVideoGroups(null, t)}
            selected={TOUR_VIDEOS.pi.youtubeId}
            onSelect={() => undefined}
          />
        </Cue>
        <Cue rule={k('rules.pageVideo')}>
          <IconButton
            variant="plain"
            size="sm"
            icon={<Icon.PlayVideo size={Icon.ICON_SIZE.sm} aria-hidden="true" />}
            label={k('rules.pageVideo')}
          />
        </Cue>
      </Group>

      <Group title={k('groups.explain')}>
        <Cue rule={k('rules.hintText')}>
          <HintText content={k('samples.hintContent')}>{k('samples.hintText')}</HintText>
        </Cue>
        <Cue rule={k('rules.communityMark')}>
          <Tooltip content={k('samples.communityMarkContent')}>
            <span tabIndex={0} className="text-text-dim">
              <Icon.NavCommunities aria-label={k('samples.communityMark')} role="img" />
            </span>
          </Tooltip>
        </Cue>
        <Cue rule={k('rules.missingGrantMark')}>
          <MissingGrantBadge labelKey="settings.notifications.missingGrantBadge.base" />
        </Cue>
        <Cue rule={k('rules.permissionCellMark')}>
          <span className="inline-flex items-center gap-1 text-text">
            {k('samples.permissionCellMarkFigure')}
            <PermissionCellMark
              status="missing"
              character="Kestrel Vane"
              permissions={[k('samples.permissionCellMarkPermission')]}
              why={k('samples.permissionCellMarkWhy')}
              onGrant={() => {}}
              onDismiss={() => {}}
              settingsLink={
                <span className="text-accent">{k('samples.permissionCellMarkLink')}</span>
              }
            />
          </span>
        </Cue>
        <Cue rule={k('rules.needsLogin')}>
          <NeedsLoginSample />
        </Cue>
        <Cue rule={k('rules.channelOff')}>
          <ChannelOffTip reason="deviceToggleOff">
            <label className={touchCheckboxLabelClassName}>
              <Checkbox
                checked
                disabled
                onChange={() => {}}
                aria-label={k('samples.channelOffLabel')}
              />
            </label>
          </ChannelOffTip>
        </Cue>
        <Cue rule={k('rules.absenceNote')}>
          <button
            type="button"
            className={`flex w-64 items-center gap-1.5 py-1 text-left text-xs text-text-dim hover:text-accent ${interactiveClassName} ${focusRingInsetClassName}`}
          >
            <span className="truncate">Gold Magnate</span>{' '}
            <span className="ml-auto min-w-16 shrink-[100] truncate pl-2 pr-2 text-[0.6875rem] text-text-dim">
              {t('market.noOrdersInRegion', { regionName: 'The Forge' })}
            </span>
          </button>
        </Cue>
        <Cue rule={k('rules.figureHistory')}>
          <button
            type="button"
            className={`inline-flex items-center gap-1 rounded-xs ${focusRingClassName}`}
          >
            {k('samples.figureHistory')}
            <Icon.Market aria-hidden className="size-3 text-text-dim" />
          </button>
        </Cue>
        <Cue rule={k('rules.figureBreakdown')}>
          <button type="button" className={figureOpenerClassName}>
            {k('samples.figureBreakdown')}
          </button>
        </Cue>
        <Cue rule={k('rules.hubMenu')}>
          <span className="text-[0.6875rem] text-text-dim">
            <span className={eyebrowClassName}>{k('samples.hubMenuTitle')}</span>
            {' · '}
            <HubMenu
              area="contracts"
              triggerClassName={popoverValueClassName}
              triggerLabel={k('samples.hubMenu')}
            >
              {k('samples.hubMenu')}
            </HubMenu>
          </span>
        </Cue>
        <Cue rule={k('rules.infoTooltip')}>
          <span>{k('samples.term')}</span>
          <InfoTooltip label={k('samples.infoLabel')} content={k('samples.infoContent')} />
        </Cue>
        <Cue rule={k('rules.chartPoint')}>
          <div className="w-48">
            <Chart
              size="S"
              model={{
                kind: 'bars',
                values: [120, -40, 200],
                gains: true,
                max: '',
                summary: '',
                tips: [
                  {
                    title: k('samples.chartPrev'),
                    rows: [{ label: k('samples.chartNet'), value: '+120M', tone: 'good' }],
                  },
                  {
                    title: k('samples.chartPrev'),
                    rows: [{ label: k('samples.chartNet'), value: '-40M', tone: 'bad' }],
                  },
                  {
                    title: k('samples.chartLast'),
                    rows: [{ label: k('samples.chartNet'), value: '+200M', tone: 'good' }],
                  },
                ],
              }}
            />
          </div>
        </Cue>
        <Cue rule={k('rules.addPreview')}>
          <AddPreviewReadout
            name={k('samples.addPreviewName')}
            preview={{
              typeId: 0,
              delta: { count: 1, changes: [{ key: 'ehp', before: 20000, after: 24000 }] },
              fits: true,
              overage: null,
              canFly: true,
            }}
          />
        </Cue>
        <Cue rule={k('rules.infoButton')}>
          <IconButton icon={<Icon.Info />} label={k('samples.showInfo')} />
        </Cue>
        <Cue rule={k('rules.pencil')}>
          <span className="inline-flex items-center gap-1">
            {k('samples.editableValue')}
            <Icon.Rename size={Icon.ICON_SIZE.sm} className="text-text-faint" aria-hidden="true" />
          </span>
        </Cue>
        <Cue rule={k('rules.editGenerated')}>
          <span className="flex flex-wrap items-center gap-2">
            <Pill tone="accent">{k('samples.edited')}</Pill>
            <Button size="sm">{k('samples.editMail')}</Button>
            <Button size="sm">{k('samples.standardMail')}</Button>
          </span>
        </Cue>
        <Cue rule={k('rules.assumed')}>
          <span className="flex items-center gap-1 text-xs text-warning">
            <Icon.Warn aria-hidden="true" size={Icon.ICON_SIZE.sm} />
            {k('samples.assumedFee')}
          </span>
          <button type="button" className={textActionClassName()}>
            {t('market.structureFee.setFee')}
          </button>
        </Cue>
        <Cue rule={k('rules.myOrder')}>
          <span className="tabular-nums">
            <MyOrderMark t={t} />
            {k('samples.myOrder')}
          </span>
        </Cue>
        <Cue rule={k('rules.iskAmount')} note={k('notes.iskAmount')}>
          <IskAmount value={1_342_500_000} />
          <IskAmount value={48_250} />
        </Cue>
      </Group>

      <Group title={k('groups.ringShip')}>
        <Cue rule={k('rules.ringShipWarp')}>
          <div className="flex gap-1">
            <IconButton
              size="sm"
              icon={<Icon.Warp />}
              label={t('fittings.ring.warpShip')}
              pressed
            />
            <IconButton
              size="sm"
              icon={<Icon.Fullscreen />}
              label={t('fittings.ring.expandShip')}
            />
          </div>
        </Cue>
      </Group>
      <Group title={k('groups.carets')}>
        <Cue rule={k('rules.rowCaret')}>
          <a
            href="#"
            className={cx(
              'group flex w-full items-center justify-between rounded-xs px-2 py-2 ',
              focusRingInsetClassName,
              rowInteractiveClassName
            )}
          >
            <span>{k('samples.rowLink')}</span>
            <RowCaret />
          </a>
        </Cue>
        <Cue rule={k('rules.disclosureCaret')}>
          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded((v) => !v)}
            className={cx(
              'flex items-center gap-1.5 rounded-xs text-xs font-semibold text-text-dim uppercase',
              focusRingClassName
            )}
          >
            <Caret expanded={expanded} />
            {k('samples.disclosure')}
          </button>
        </Cue>
        <Cue rule={k('rules.traceBadge')}>
          <span>{k('samples.disclosure')}</span>
          <TraceBadge
            pressed={traced}
            label={k('samples.traceLabel')}
            onClick={() => setTraced((v) => !v)}
          >
            {t('industry.layout.usedIn', { count: 3 })}
          </TraceBadge>
        </Cue>
        <Cue rule={k('rules.skillLock')}>
          <span>{k('samples.disclosure')}</span>
          <SkillGateMarker
            lockOnly
            verdict={{
              gated: true,
              shortfall: [{ typeID: 3380, haveLevel: 2, needLevel: 5 }],
              bestCharacterId: 1,
            }}
            nameForSkill={() => k('samples.skillName')}
            nameForCharacter={() => k('samples.pilotName')}
          />
        </Cue>
        <Cue rule={k('rules.cardChevron')} note={k('notes.cardChevron')}>
          <div className="w-72 max-w-full">
            <DataTable
              label={k('samples.cardTableLabel')}
              stacked
              columns={[
                {
                  id: 'name',
                  header: k('samples.nameHeader'),
                  primary: true,
                  render: (row: (typeof SAMPLE_ROWS)[number]) => row.name,
                },
              ]}
              rows={SAMPLE_ROWS.slice(0, 2)}
              rowKey={(row) => row.id}
              expandableRow={{
                leadingIcon: true,
                renderDetail: () => k('samples.cardDetail'),
              }}
            />
          </div>
        </Cue>
        <Cue rule={k('rules.fieldCaret')} note={k('notes.fieldCaret')}>
          <Select defaultValue="forge">
            <SelectTrigger aria-label={k('samples.region')} className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="forge">The Forge</SelectItem>
              <SelectItem value="domain">Domain</SelectItem>
            </SelectContent>
          </Select>
        </Cue>
        <Cue rule={k('rules.pending')}>
          <span className="inline-flex items-center gap-1.5">
            <Icon.Pending size={Icon.ICON_SIZE.sm} aria-hidden="true" />
            {k('samples.pending')}
          </span>
        </Cue>
        <Cue rule={k('rules.markedLine')}>
          <ul className="w-72 max-w-full text-xs">
            <li className="rounded-xs bg-success/10 px-1 py-0.5">
              {k('samples.markedLine')}
              <span className="text-success"> · {k('samples.markedOutcome')}</span>
            </li>
            <li className="px-1 py-0.5">{k('samples.plainLine')}</li>
          </ul>
        </Cue>
        <Cue rule={k('rules.pagerCarets')}>
          <IconButton icon={<Icon.Back />} label={k('samples.previous')} />
          <IconButton icon={<Icon.Descend />} label={k('samples.next')} />
        </Cue>
        <Cue rule={k('rules.dialogBack')}>
          <span className={cx(eyebrowClassName, 'inline-flex items-center gap-1')}>
            <IconButton variant="plain" icon={<Icon.Back />} label={k('samples.back')} />
            {k('samples.dialogTitle')}
          </span>
        </Cue>
        <Cue rule={k('rules.legendPopover')}>
          <Popover>
            <PopoverTrigger asChild>
              <Button>
                {k('samples.legend')}
                <Icon.Expanded />
              </Button>
            </PopoverTrigger>
            <PopoverContent aria-label={k('samples.legend')} className="p-3 text-xs text-text-dim">
              {k('rules.legendPopover')}
            </PopoverContent>
          </Popover>
        </Cue>
        <Cue rule={k('rules.countedSegments')}>
          <SegmentedControl
            label={k('rules.countedSegments')}
            options={[
              { value: 'all', label: k('samples.flyAll') },
              { value: 'canFly', label: k('samples.flyCanFly') },
              { value: 'cantFly', label: k('samples.flyCantFly') },
            ]}
            value={fly}
            onChange={setFly}
          />
        </Cue>
        <Cue rule={k('rules.groupBySegments')}>
          <span className="flex items-center gap-2">
            <span aria-hidden className="text-xs text-text-dim">
              {k('samples.groupByLabel')}
            </span>
            <SegmentedControl
              label={k('samples.groupByLabel')}
              size="sm"
              options={[
                { value: 'kills', label: k('samples.groupByKills') },
                { value: 'organization', label: k('samples.groupByOrganization') },
              ]}
              value={grouping}
              onChange={setGrouping}
            />
          </span>
        </Cue>
        <Cue rule={k('rules.dimmedZeroChip')}>
          {[
            { name: k('samples.factionAmarr'), count: 3 },
            { name: k('samples.factionGallente'), count: 0 },
          ].map((f) => (
            <button
              key={f.name}
              type="button"
              aria-pressed={false}
              className={cx(
                controlHeightClassName.md,
                focusRingClassName,
                'flex items-center rounded-xs border px-2 text-xs',
                toggleChipStateClassName(false),
                f.count === 0 && 'opacity-50'
              )}
            >
              <span className="font-semibold">{f.name}</span>
              <span className="ml-1.5 tabular-nums opacity-80">{f.count}</span>
            </button>
          ))}
        </Cue>
      </Group>

      <Group title={k('groups.menusRows')}>
        <Cue rule={k('rules.planIt')} note={k('notes.planIt')}>
          <div className="flex min-h-9 w-80 items-center gap-2 rounded-xs bg-panel-2 px-2 py-1.5 text-sm text-text">
            <span className="min-w-0 flex-1 truncate">{k('samples.planItRow')}</span>
            <Button size="sm" variant="ghost">
              {t('industry.inventionLinks.planIt')}
            </Button>
            <Button size="sm" variant="ghost">
              {t('industry.bpAcqUse')}
            </Button>
          </div>
        </Cue>
        <Cue rule={k('rules.altAction')} note={k('notes.altAction')}>
          <div className="flex min-h-9 w-72 items-center gap-2 rounded-xs bg-panel-2 px-2 py-1.5 text-sm text-text">
            <span className="min-w-0 flex-1 truncate">{k('samples.altActionRow')}</span>
            <Button size="sm">
              {k('samples.altActionButton')}
              <kbd className="ml-1.5 hidden text-text-dim md:inline">⇧↵</kbd>
            </Button>
          </div>
        </Cue>
        <Cue rule={k('rules.rowMenu')} note={k('notes.rowMenu')}>
          <div className="w-full">
            <DataTable
              label={k('samples.tableLabel')}
              columns={[
                {
                  id: 'name',
                  header: k('samples.nameHeader'),
                  primary: true,
                  render: (row: (typeof SAMPLE_ROWS)[number]) => row.name,
                },
              ]}
              rows={SAMPLE_ROWS}
              rowKey={(row) => row.id}
              rowMoreActions
              rowContextMenu={(row, tr) => (
                <RowActionsMenu
                  name={row.name}
                  items={
                    <>
                      <MenuItem>{k('samples.menuItem')}</MenuItem>
                      <MenuItem>{k('samples.menuItemDuplicate')}</MenuItem>
                    </>
                  }
                >
                  {tr}
                </RowActionsMenu>
              )}
            />
          </div>
        </Cue>
        <Cue rule={k('rules.menuOpensDialog')} note={k('notes.menuOpensDialog')}>
          <MenuOpensDialogSample k={k} />
        </Cue>
        <Cue rule={k('rules.tabCount')} note={k('notes.tabCount')}>
          <TabCountSample k={k} />
        </Cue>
        <Cue rule={k('rules.selectedRow')} note={k('notes.selectedRow')}>
          <div className="w-full">
            <DataTable
              label={k('samples.selectableLabel')}
              columns={[
                {
                  id: 'name',
                  header: k('samples.nameHeader'),
                  primary: true,
                  render: (row: (typeof SAMPLE_ROWS)[number]) => row.name,
                },
              ]}
              rows={SAMPLE_ROWS}
              rowKey={(row) => row.id}
              selectedRowKey={selected}
              onRowClick={(row) => setSelected(row.id)}
            />
          </div>
        </Cue>
      </Group>

      <StarMapCues k={k} />

      <Panel>
        <div className="space-y-3">
          <h3 className="text-xs font-semibold text-text">{k('groups.states')}</h3>
          <p className="text-xs text-text-dim">{k('notes.states')}</p>
          <div className="grid gap-2 md:grid-cols-2">
            <Cue rule={k('rules.stateRest')}>
              <Button>{k('samples.ghost')}</Button>
              <Button variant="primary">{k('samples.primary')}</Button>
              <Button variant="danger">{k('samples.danger')}</Button>
            </Cue>
            <Cue rule={k('rules.stateHoverPressed')} note={k('notes.hoverPressed')}>
              <Button>{k('samples.ghost')}</Button>
              <IconButton icon={<Icon.Info />} label={k('samples.showInfo')} />
            </Cue>
            <Cue rule={k('rules.stateFocus')} note={k('notes.focus')}>
              <Button>{k('samples.boxed')}</Button>
              <a href="#" className={inlineLinkClassName}>
                {k('samples.inlineLink')}
              </a>
            </Cue>
            <Cue rule={k('rules.stateHighlighted')} note={k('notes.highlighted')}>
              <span
                className={cx(
                  'rounded-xs bg-panel-2 px-2 py-1.5 text-sm text-text',
                  activeOptionClassName
                )}
              >
                {k('samples.option')}
              </span>
            </Cue>
            <Cue rule={k('rules.stateDisabled')} note={k('notes.disabled')}>
              <Button disabled>{k('samples.disabled')}</Button>
              <Button aria-disabled="true">{k('samples.ariaDisabled')}</Button>
            </Cue>
            <Cue rule={k('rules.offlineStrip')} note={k('notes.offlineStrip')}>
              <OfflineStrip>{t('offline.banner')}</OfflineStrip>
            </Cue>
            <Cue rule={k('rules.needsConnection')} note={k('notes.needsConnection')}>
              <NeedsConnection>
                <Button>{k('samples.signIn')}</Button>
              </NeedsConnection>
              <Tooltip content={t('common.needsConnection')}>
                <Button aria-disabled="true">{k('samples.signInOffline')}</Button>
              </Tooltip>
            </Cue>
            <Cue rule={k('rules.customPlaceholder')}>
              <BuildStrategySelect strategy="custom" onChange={() => undefined} size="sm" />
            </Cue>
            <Cue rule={k('rules.stateLoading')}>
              <Button loading>{k('samples.saving')}</Button>
              <Button variant="primary" loading>
                {k('samples.saving')}
              </Button>
            </Cue>
            <Cue rule={k('rules.stateSelected')} note={k('notes.selectedToggle')}>
              <IconButton icon={<Icon.Info />} label={k('samples.toggleOn')} pressed />
              <IconButton icon={<Icon.Info />} label={k('samples.toggleOff')} pressed={false} />
            </Cue>
            <Cue rule={k('rules.lockBoundary')} note={k('notes.lockBoundary')}>
              <span className="w-full rounded-xs bg-panel-2 px-2 py-1">
                <LockDividerLine date="1 Oct" />
              </span>
            </Cue>
            <Cue rule={k('rules.stateSelectedSegment')} note={k('notes.selectedSegment')}>
              <SegmentedControl
                label={k('rules.stateSelectedSegment')}
                options={[
                  { value: 'a', label: k('samples.segmentOn') },
                  { value: 'b', label: k('samples.segmentOff') },
                ]}
                value="a"
                onChange={() => undefined}
              />
            </Cue>
          </div>
        </div>
      </Panel>
    </div>
  );
}
