import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import { cx } from '@/lib/cx';
import { memo, useId, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Trans, useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import {
  Button,
  Caret,
  InfoTooltip,
  MenuGroup,
  MenuItem,
  RowActionsMenu,
  RowMoreActions,
  Toast,
  Tooltip,
  TypeIcon,
} from '@/components/ui';
import { IskAmount } from '@/components/ui';
import { rowInteractiveClassName } from '@/components/ui/controlStyles';
import { RowTappableContext } from '@/components/ui/tooltipHold';
import { useLiftAfterHoldGuard } from '@/components/ui/liftAfterHold';
import { HintText } from '@/components/ui/HintText';
import { SystemLink } from '@/features/entities';
import { PiProductLink } from '../PiProductLink';
import { OpenInEveItemMenuItems, ShowInfoMenuItem } from '@/features/market/ItemContextMenu';
import { ViewInMarketMenuItem } from '@/features/market/ViewInMarketMenuItem';
import type { CharacterPlanet, CharacterPlanetDetail } from '@/esi/endpoints';
import type { PiData } from '@/sde/types';
import { colonyTemplate } from '@/engine/pi/colonyTemplate';
import { writeToClipboard } from '@/lib/clipboard';
import { slugifyForFilename } from '@/lib/csv';
import { downloadTextFile } from '@/lib/download';
import { PLANET_TYPE_ICON_ID } from '../planetTypeIcons';
import { formatIsk, formatIskCompact } from '@/lib/isk';
import { groupFactoryPins } from '@/engine/pi/colonyPins';
import {
  HOUR_MS,
  faultTagKey,
  type CheckStatus,
  type ColonyCheckRow,
  type FaultTag,
  type PrimaryAction,
} from './coloniesModel';
import { eveClock, hoursLabel, schematicOutputTypeId } from './coloniesFormat';
import { ColonyExpanded } from './ColonyExpanded';
import { planColonyHref } from './coloniesText';
import { formatAge } from '@/lib/age';
import { PlanetImage } from '../PlanetImage';
import { StatusWord } from './TodayPanel';

const MICRO = eyebrowClassName;

function Meter({
  fraction,
  tone,
  rest,
}: {
  fraction: number | null;
  tone: 'success' | 'warning' | 'danger' | 'accent';
  rest?: 'stall';
}) {
  const fill = {
    success: 'bg-success',
    warning: 'bg-warning',
    danger: 'bg-danger',
    accent: 'bg-accent',
  }[tone];
  return (
    <span aria-hidden="true" className="flex h-1.5 w-full overflow-hidden rounded-full bg-panel-2">
      {fraction !== null && (
        <span
          className={`block h-full ${fill}`}
          style={{ width: `${Math.round(Math.min(1, Math.max(0, fraction)) * 100)}%` }}
        />
      )}
      {rest === 'stall' && fraction !== null && fraction < 1 && (
        <span className="block h-full flex-1 bg-danger/30" />
      )}
    </span>
  );
}

function iskTrans(
  t: TFunction,
  i18nKey: string,
  values: Record<string, unknown>,
  value: number
): ReactNode {
  return (
    <Trans
      t={t}
      i18nKey={i18nKey}
      values={values}
      components={{ isk: <IskAmount value={value} decimals={0} /> }}
    />
  );
}

function actionText(
  action: PrimaryAction,
  t: TFunction
): { label: string; labelGain: number | null; note: ReactNode } {
  const gain = (value: number | null) => (value === null ? null : formatIskCompact(value));
  const perDay = t('piColonies.perDay');
  switch (action.kind) {
    case 'restart': {
      const g = gain(action.gainPerDay);
      return {
        labelGain: action.gainPerDay,
        label:
          g === null
            ? t('piColonies.action.restart')
            : t('piColonies.action.restartGain', { gain: g, perDay }),
        note: action.stopped
          ? t('piColonies.action.restartStoppedNote')
          : action.minutes !== null
            ? t('piColonies.action.inGame', { minutes: action.minutes })
            : t('piColonies.action.restartNote'),
      };
    }
    case 'restart-by': {
      return {
        label: t('piColonies.action.restartBy', { clock: eveClock(action.byMs) }),
        labelGain: null,
        note:
          action.keepsPerDay === null
            ? t('piColonies.action.restartByNote')
            : iskTrans(t, 'piColonies.action.keeps', { perDay }, action.keepsPerDay),
      };
    }
    case 'haul': {
      const g = gain(action.savesPerDay);
      return {
        labelGain: action.savesPerDay,
        label:
          g === null
            ? t('piColonies.action.haul')
            : t('piColonies.action.haulSaves', { gain: g, perDay }),
        note: t('piColonies.action.haulNote', { minutes: action.minutes }),
      };
    }
    case 'fix-factories': {
      const g = gain(action.gainPerDay);
      return {
        labelGain: action.gainPerDay,
        label:
          g === null
            ? t('piColonies.action.fixFactories', { count: action.count })
            : t('piColonies.action.fixFactoriesGain', { count: action.count, gain: g, perDay }),
        note: t('piColonies.action.smallFix', { minutes: action.minutes }),
      };
    }
    case 'add-extractors': {
      const g = gain(action.gainPerDay);
      return {
        labelGain: action.gainPerDay,
        label:
          g === null
            ? t('piColonies.action.addExtractors', { count: action.count })
            : t('piColonies.action.addExtractorsGain', { count: action.count, gain: g, perDay }),
        note: t('piColonies.action.smallFix', { minutes: action.minutes }),
      };
    }
    case 'add-factories': {
      const g = gain(action.gainPerDay);
      return {
        labelGain: action.gainPerDay,
        label:
          g === null
            ? t('piColonies.action.addFactories', { count: action.count })
            : t('piColonies.action.addFactoriesGain', { count: action.count, gain: g, perDay }),
        note: t('piColonies.action.smallFix', { minutes: action.minutes }),
      };
    }
    case 'details': {
      return {
        label: t('piColonies.action.details'),
        labelGain: null,
        note:
          action.perDay === null
            ? t('piColonies.action.detailsNote')
            : iskTrans(t, 'piColonies.action.allGood', { perDay }, action.perDay),
      };
    }
  }
}

function tagText(tag: FaultTag, t: TFunction): { text: ReactNode; tone: string; hint?: string } {
  switch (tag.kind) {
    case 'idle-factories':
      if (tag.expected) {
        return {
          text: t('piColonies.tag.idleExpected', { count: tag.count }),
          tone: 'text-text-dim',
          hint: t('piColonies.help.idleExpectedTag'),
        };
      }
      return {
        text: t('piColonies.tag.idle', { count: tag.count }),
        tone: 'text-danger',
        hint: t('piColonies.help.idleTag'),
      };
    case 'room-extractors':
      return {
        text:
          tag.gainPerDay === null
            ? t('piColonies.tag.roomExtractors', { count: tag.count })
            : iskTrans(
                t,
                'piColonies.tag.roomExtractorsGain',
                { count: tag.count, perDay: t('piColonies.perDay') },
                tag.gainPerDay
              ),
        tone: 'text-accent',
      };
    case 'room-factories':
      return {
        text: t('piColonies.tag.roomFactories', { count: tag.count }),
        tone: 'text-accent',
      };
    case 'stale':
      return {
        text: t('piColonies.tag.stale', { age: formatAge(tag.hours * HOUR_MS, t) }),
        tone: 'text-warning',
        hint: t('piColonies.help.staleTag'),
      };
  }
}

function FaultTags({ tags }: { tags: readonly FaultTag[] }) {
  const { t } = useTranslation();
  if (tags.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1">
      {tags.map((tag) => {
        const { text, tone, hint } = tagText(tag, t);
        return (
          <li key={faultTagKey(tag)} className={`text-[0.6875rem] ${tone}`}>
            {hint ? <HintText content={hint}>{text}</HintText> : text}
          </li>
        );
      })}
    </ul>
  );
}

const ROW_GRID =
  'lg:grid-cols-[minmax(0,16rem)_minmax(0,1fr)_minmax(0,1fr)_9rem_2.25rem] min-[82rem]:grid-cols-[minmax(0,17rem)_minmax(0,1fr)_minmax(0,1fr)_13rem_2.25rem]';

function ColumnLabel({
  label,
  help,
  inRow = false,
}: {
  label: string;
  help: string;
  inRow?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <span className={`flex items-center gap-1 whitespace-nowrap ${MICRO}`}>
      <span className={inRow ? 'lg:sr-only' : undefined}>{label}</span>
      <span className={inRow ? 'lg:hidden' : undefined}>
        <InfoTooltip label={t('common.aboutLabel', { label })} content={help} />
      </span>
    </span>
  );
}

export function ColonyListHeader({ haulHours }: { haulHours: number }) {
  const { t } = useTranslation();
  return (
    <div
      className={`grid gap-x-4 border-b border-line px-3 py-1.5 max-lg:hidden ${ROW_GRID} ${MICRO}`}
    >
      <span className="pl-24">{t('piColonies.colonyColumn')}</span>
      <ColumnLabel label={t('piColonies.extractors')} help={t('piColonies.help.extractors')} />
      <ColumnLabel
        label={t('piColonies.storageFull')}
        help={t('piColonies.help.storage', { hours: Math.round(haulHours) })}
      />
      <span className="text-center">{t('piColonies.actionColumn')}</span>
      <span />
    </div>
  );
}

export interface ColonyRowViewProps {
  row: ColonyCheckRow;
  planet: CharacterPlanet;
  detail: CharacterPlanetDetail | null;
  pi: PiData | null;
  nowMs: number;
  planetName: string;
  pinTypeNames: ReadonlyMap<number, string>;
  productNames: ReadonlyMap<number, string>;
  schematicNames: ReadonlyMap<number, string>;
  expanded: boolean;
  onToggle: (key: string) => void;
  onExpand: (key: string) => void;
  primary: boolean;
  own: boolean;
  switchTo?: { name: string; characterId: number };
  onSwitch?: (characterId: number) => void;
  haulLabel: string;
  prices: Readonly<Record<number, number>> | null;
  highlighted?: boolean;
}

const BUTTON_VARIANT: Record<CheckStatus, 'danger' | 'accent' | 'ghost'> = {
  stopped: 'danger',
  expiring: 'accent',
  'needs-look': 'accent',
  unknown: 'ghost',
  healthy: 'accent',
};

export const ColonyRowView = memo(function ColonyRowView(props: ColonyRowViewProps) {
  const { row, planet, detail, pi, nowMs, planetName, expanded } = props;
  const { t } = useTranslation();
  const navigate = useNavigate();

  const rowId = `pi-colony-${row.characterId}-${row.planetId}`;
  const buttonId = `${rowId}-trigger`;
  const regionId = `${rowId}-region`;

  const pins = detail?.pins ?? [];
  const factoryGroups = groupFactoryPins(pins);
  const extractorProductId =
    pins.find((pin) => pin.extractor_details?.product_type_id !== undefined)?.extractor_details
      ?.product_type_id ?? null;
  const firstSchematic = factoryGroups[0]?.schematicId;
  const outputId =
    firstSchematic !== undefined && pi ? schematicOutputTypeId(firstSchematic, pi) : null;
  const shownProductId = outputId ?? extractorProductId;
  const productName =
    shownProductId === null
      ? null
      : (props.productNames.get(shownProductId) ??
        (firstSchematic !== undefined ? props.schematicNames.get(firstSchematic) : undefined) ??
        t('pi.unknownProduct'));

  const { extractor, storage, action } = row;
  const stopped = row.status === 'stopped';
  const extractorRight = (() => {
    if (extractor.expiryMs === null) return t('piColonies.noExtractors');
    if (stopped)
      return t('piColonies.stoppedAgo', {
        ago: hoursLabel((nowMs - extractor.expiryMs) / HOUR_MS),
      });
    return t('piColonies.timeLeft', { left: hoursLabel((extractor.expiryMs - nowMs) / HOUR_MS) });
  })();
  const extractorNote = (() => {
    if (extractor.expiryMs === null) return null;
    if (stopped) return null;
    if (row.slowedToFraction !== null) {
      return {
        text: t('piColonies.slowedTo', { percent: Math.round(row.slowedToFraction * 100) }),
        hint: t('piColonies.help.slowed'),
      };
    }
    return { text: t('piColonies.stopsAt', { clock: eveClock(extractor.expiryMs) }), hint: null };
  })();
  const extractorTone = stopped ? 'danger' : row.status === 'expiring' ? 'warning' : 'success';

  const storageRight = storage.extractionStopped
    ? t('piColonies.notFilling')
    : storage.hoursToFull === null
      ? t('piColonies.unknown')
      : storage.hoursToFull >= 336
        ? t('piColonies.overTwoWeeks')
        : hoursLabel(storage.hoursToFull);
  const storageNote = storage.extractionStopped
    ? t('piColonies.storageStopped')
    : storage.hoursToFull === null
      ? t('piColonies.storageUnknown')
      : storage.fillsBeforeHaul
        ? t('piColonies.stalls', { span: hoursLabel(storage.stallHours) })
        : t('piColonies.afterHaul', { haul: props.haulLabel });
  const storageFraction =
    storage.fillsBeforeHaul && storage.hoursToFull !== null
      ? Math.max(0, storage.hoursToFull) / storage.haulHours
      : null;

  const { label, labelGain, note } = actionText(action, t);
  const variant =
    action.kind === 'details'
      ? 'ghost'
      : props.primary && row.status !== 'stopped'
        ? 'primary'
        : BUTTON_VARIANT[row.status];

  const exactGain =
    labelGain === null ? null : t('common.iskExact', { amount: formatIsk(labelGain, 0) });
  const actionButton = (
    <Button
      size="md"
      variant={variant}
      className="lg:w-full max-lg:self-start"
      onClick={() => props.onExpand(row.key)}
    >
      {label}
      {exactGain && <span className="sr-only"> {exactGain}</span>}
    </Button>
  );
  const actionWithExact = exactGain ? (
    <Tooltip content={exactGain}>{actionButton}</Tooltip>
  ) : (
    actionButton
  );

  const toggleLabel = t('piColonies.toggleColony', { name: planetName });
  const holdGuard = useLiftAfterHoldGuard();

  const templateName = t('piColonies.template.name', {
    product: productName ?? t(`pi.planetType.${row.planetType}`),
    level: planet.upgrade_level,
  });
  const template =
    detail && pi
      ? colonyTemplate(detail, pi, {
          comment: templateName,
          commandCenterLevel: planet.upgrade_level,
          radiusKm: row.radiusKm,
          planetTypeId: PLANET_TYPE_ICON_ID[row.planetType],
        })
      : null;
  const templateHintId = useId();
  const [copy, setCopy] = useState<{ failed: boolean; count: number } | null>(null);
  const copyTemplate = () => {
    const done = (failed: boolean) =>
      setCopy((prev) => ({ failed, count: (prev?.count ?? 0) + 1 }));
    writeToClipboard(JSON.stringify(template)).then(
      () => done(false),
      () => done(true)
    );
  };

  const menu = (
    <>
      <MenuGroup id="primary">
        <MenuItem onSelect={() => props.onToggle(row.key)}>
          {expanded ? t('piColonies.menu.hide') : t('piColonies.menu.show')}
        </MenuItem>
        {props.own && (
          <MenuItem onSelect={() => navigate(planColonyHref(planetName, row.planetId))}>
            {t('piColonies.menu.plan')}
          </MenuItem>
        )}
        {props.switchTo && (
          <MenuItem onSelect={() => props.onSwitch?.(props.switchTo!.characterId)}>
            {t('pi.altColonies.switchTo', { name: props.switchTo.name })}
          </MenuItem>
        )}
        {shownProductId !== null && productName !== null && (
          <>
            <ViewInMarketMenuItem typeId={shownProductId} />
            <ShowInfoMenuItem typeId={shownProductId} itemName={productName} />
          </>
        )}
      </MenuGroup>
      {template && (
        <MenuGroup id="copy">
          <MenuItem aria-describedby={templateHintId} onSelect={copyTemplate}>
            {t('piColonies.template.copy')}
          </MenuItem>
          <MenuItem
            aria-describedby={templateHintId}
            onSelect={() =>
              downloadTextFile(
                `${slugifyForFilename(templateName)}.json`,
                JSON.stringify(template),
                'application/json'
              )
            }
          >
            {t('piColonies.template.download')}
          </MenuItem>
          <p
            id={templateHintId}
            className="max-w-64 px-2 pt-1 pb-1.5 text-xs break-words text-text-dim"
          >
            {t('piColonies.template.hint')}
          </p>
        </MenuGroup>
      )}
      {shownProductId !== null && productName !== null && (
        <MenuGroup id="game">
          <OpenInEveItemMenuItems typeId={shownProductId} />
        </MenuGroup>
      )}
    </>
  );

  return (
    <div
      className={cx('border-b border-line last:border-b-0', props.highlighted && 'row-pulse')}
      data-colony-status={row.status}
      data-row-key={props.own ? String(row.planetId) : undefined}
    >
      <RowActionsMenu name={planetName} items={menu} linksKeepBrowserMenu>
        <div
          {...holdGuard.handlers}
          onClick={(event) => {
            if (holdGuard.swallowClick(event)) return;
            const target = event.target as HTMLElement;
            if (target.closest('a, button:not([data-row-toggle]), input, [role="menu"]')) return;
            props.onToggle(row.key);
          }}
          className={`relative grid cursor-pointer gap-x-4 gap-y-2 px-3 py-2 ${rowInteractiveClassName} lg:py-3 lg:items-start ${ROW_GRID}`}
        >
          <RowTappableContext.Provider value>
            <div className="flex min-w-0 items-start gap-2.5 max-lg:pr-11">
              <button
                type="button"
                id={buttonId}
                data-row-toggle
                aria-expanded={expanded}
                aria-controls={regionId}
                aria-label={toggleLabel}
                className="-m-1 inline-flex min-h-9 min-w-9 shrink-0 items-start justify-center rounded-xs p-1 pt-3 hover:bg-panel focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent md:min-h-0 md:pt-2.5"
              >
                <Caret expanded={expanded} />
              </button>
              <PlanetImage type={row.planetType} size={40} />
              <div className="min-w-0 space-y-1">
                <h3 className="flex flex-wrap items-baseline gap-x-2 text-sm leading-tight font-semibold">
                  <SystemLink systemId={row.systemId}>{planetName}</SystemLink>
                  <span className={stopped ? 'sr-only' : 'text-xs font-normal'}>
                    <span className="sr-only">{t('piColonies.statusLabel')} </span>
                    <StatusWord status={row.status} />
                  </span>
                </h3>
                <p className="min-w-0 text-xs text-text-dim">
                  {(extractorProductId !== null || outputId !== null) && (
                    <span className="mr-1.5 inline-flex items-center gap-x-1.5 align-middle">
                      {extractorProductId !== null && (
                        <TypeIcon typeId={extractorProductId} size={32} width={16} height={16} />
                      )}
                      {outputId !== null && (
                        <>
                          <span aria-hidden="true">→</span>
                          <TypeIcon typeId={outputId} size={32} width={16} height={16} />
                        </>
                      )}
                    </span>
                  )}
                  {shownProductId !== null && productName !== null ? (
                    <PiProductLink typeId={shownProductId}>{productName}</PiProductLink>
                  ) : (
                    t('piColonies.nothingMade')
                  )}
                  <span className="whitespace-nowrap">
                    {'\u00a0· '}
                    {t(`pi.planetType.${row.planetType}`)}
                  </span>
                </p>
              </div>
            </div>

            <div className="min-w-0 space-y-1">
              <div className="flex items-center justify-between gap-2 lg:justify-start lg:gap-0">
                <ColumnLabel
                  inRow
                  label={t('piColonies.extractors')}
                  help={t('piColonies.help.extractors')}
                />
                <span
                  className={`text-xs font-semibold tabular-nums ${stopped ? 'text-danger' : row.status === 'expiring' ? 'text-warning' : 'text-text'}`}
                >
                  {extractorRight}
                </span>
              </div>
              {extractor.expiryMs !== null && (
                <Meter fraction={stopped ? 1 : extractor.remainingFraction} tone={extractorTone} />
              )}
              {extractorNote && (
                <p
                  className={`text-[0.6875rem] ${extractorNote.hint ? 'text-warning' : 'text-text-dim max-lg:sr-only'}`}
                >
                  {extractorNote.hint ? (
                    <HintText content={extractorNote.hint}>{extractorNote.text}</HintText>
                  ) : (
                    extractorNote.text
                  )}
                </p>
              )}
            </div>

            <div className="min-w-0 space-y-1">
              <div className="flex items-center justify-between gap-2 lg:justify-start lg:gap-0">
                <ColumnLabel
                  inRow
                  label={t('piColonies.storageFull')}
                  help={t('piColonies.help.storage', { hours: Math.round(storage.haulHours) })}
                />
                <span
                  className={`text-xs font-semibold tabular-nums ${storage.fillsBeforeHaul ? (storage.hoursToFull !== null && storage.hoursToFull < 24 ? 'text-danger' : 'text-warning') : 'text-text'}`}
                >
                  {storageRight}
                </span>
              </div>
              {storageFraction !== null && (
                <Meter
                  fraction={storageFraction}
                  tone={
                    storage.hoursToFull !== null && storage.hoursToFull < 24 ? 'danger' : 'warning'
                  }
                  rest="stall"
                />
              )}
              <p
                className={`text-[0.6875rem] ${storage.fillsBeforeHaul ? 'text-warning' : 'text-text-dim max-lg:sr-only'}`}
              >
                {storageNote}
              </p>
            </div>

            <div className="flex min-w-0 flex-col gap-1 lg:items-stretch">
              {action.kind !== 'details' && actionWithExact}
              <p className="text-[0.6875rem] text-text-dim max-lg:text-left lg:text-center">
                {note}
              </p>
            </div>

            <div className="flex justify-end max-lg:absolute max-lg:top-1 max-lg:right-1 lg:items-start">
              <RowMoreActions />
            </div>

            {row.tags.length > 0 && (
              <div className="lg:col-span-full lg:pl-24">
                <FaultTags tags={row.tags} />
              </div>
            )}
          </RowTappableContext.Provider>
        </div>
      </RowActionsMenu>

      {copy && (
        <Toast
          message={t(copy.failed ? 'piColonies.template.copyFailed' : 'piColonies.template.copied')}
          instance={copy.count}
          tone={copy.failed ? 'danger' : undefined}
          onClose={() => setCopy(null)}
        />
      )}

      {expanded && (
        <div id={regionId} role="region" aria-labelledby={buttonId}>
          <ColonyExpanded
            row={row}
            planet={planet}
            detail={detail}
            pi={pi}
            nowMs={nowMs}
            pinTypeNames={props.pinTypeNames}
            productNames={props.productNames}
            schematicNames={props.schematicNames}
            planHref={props.own ? planColonyHref(planetName, row.planetId) : null}
            haulLabel={props.haulLabel}
            prices={props.prices}
          />
        </div>
      )}
    </div>
  );
});
