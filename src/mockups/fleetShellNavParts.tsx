import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Caret, IconButton, LogoMark, Modal, PageHeader, eyebrowClassName } from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { cx } from '@/lib/cx';
import { focusRingInsetClassName, interactiveClassName } from '@/components/ui/controlStyles';
import { railGroups, type NavPage } from '@/app/navDestinations';
import { FOOTER_PAGES } from '@/app/navRail';
import { NavItem } from '@/app/NavItem';
import { FleetGlyph } from './fleetOpsShell';
import { NewComponent } from './NewComponent';

const INSERT_AFTER = '/calendar';
const FLEET_VIEWS = ['Ops', 'Stats'];

const RAIL_LINK = cx(
  'flex min-h-11 min-w-0 items-center gap-2 rounded-xs border px-2 py-1.5 text-xs font-semibold tracking-widest uppercase md:min-h-0',
  interactiveClassName,
  focusRingInsetClassName
);

const TILE = cx(
  'relative flex min-h-16 min-w-0 flex-col items-center justify-center gap-1 rounded-xs border px-1 py-2 text-center text-[0.6875rem] font-semibold tracking-wide uppercase',
  interactiveClassName,
  focusRingInsetClassName
);

function withFleets(
  pages: readonly NavPage[],
  render: (page: NavPage) => ReactNode,
  fleets: ReactNode
): ReactNode[] {
  return pages.flatMap((page) =>
    page.path === INSERT_AFTER ? [render(page), fleets] : [render(page)]
  );
}

function FleetsRailEntry() {
  const [open, setOpen] = useState(true);
  return (
    <NewComponent name="FleetsNavEntry">
      <div className="flex items-center gap-0.5 pt-4">
        <a
          href="#fleets"
          aria-current="page"
          className={cx(RAIL_LINK, 'flex-1 border-line-bright bg-panel-2 text-accent')}
        >
          <FleetGlyph aria-hidden="true" className="shrink-0" size={Icon.ICON_SIZE.sm} />
          <span className="min-w-0 truncate">Fleets</span>
        </a>
        <IconButton
          variant="plain"
          size="sm"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          label="Fleets views"
          icon={<Caret expanded={open} />}
        />
      </div>
      {open && (
        <ul className="mt-0.5 mb-1 ml-4 border-l border-line">
          {FLEET_VIEWS.map((view, index) => (
            <li key={view}>
              <a
                href="#fleets"
                className={cx(
                  '-ml-px flex min-h-7 items-center border-l py-1 pr-1 pl-3 text-xs',
                  interactiveClassName,
                  focusRingInsetClassName,
                  index === 0
                    ? 'border-accent text-accent'
                    : 'border-transparent text-text-dim hover:text-text'
                )}
              >
                {view}
              </a>
            </li>
          ))}
        </ul>
      )}
    </NewComponent>
  );
}

export function RailWithFleets() {
  const { t } = useTranslation();
  return (
    <div className="flex min-h-screen bg-bg text-text">
      <aside className="flex w-52 shrink-0 flex-col border-r border-line bg-panel/85">
        <div className="flex items-center gap-2 border-b border-line px-3 py-3">
          <LogoMark className="size-7 shrink-0" />
          <span className="min-w-0 truncate text-xs font-semibold tracking-widest uppercase">
            {t('app.name')}
          </span>
        </div>
        <nav aria-label={t('nav.railLabel')} className="flex flex-1 flex-col gap-0.5 p-2">
          {railGroups().map((group) => (
            <div key={group.id} className="flex flex-col gap-0.5">
              {group.labelKey !== null && (
                <p className={cx(eyebrowClassName, 'mt-3 px-2')}>{t(group.labelKey)}</p>
              )}
              {withFleets(
                group.pages,
                (page) => (
                  <NavItem key={page.path} to={page.path} label={t(page.labelKey)} locked={false} />
                ),
                <FleetsRailEntry key="fleets" />
              )}
            </div>
          ))}
        </nav>
        <div className="flex flex-col gap-0.5 border-t border-line p-2">
          {FOOTER_PAGES.map((page) => (
            <NavItem key={page.path} to={page.path} label={t(page.labelKey)} locked={false} />
          ))}
        </div>
      </aside>
      <main className="min-w-0 flex-1 p-4">
        <PageHeader title="Fleets" />
      </main>
    </div>
  );
}

export function MoreSheetWithFleets() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(true);
  const fleetsTile = (
    <a key="fleets" href="#fleets" className={cx(TILE, 'border-accent-dim bg-panel-2 text-accent')}>
      <FleetGlyph aria-hidden="true" className="shrink-0" size={Icon.ICON_SIZE.lg} />
      <span className="min-w-0 truncate">Fleets</span>
    </a>
  );
  return (
    <Modal open={open} onClose={() => setOpen(false)} title={t('nav.more')} placement="sheet-full">
      <div className="flex min-h-full flex-col gap-3 pb-3">
        <div className="flex min-h-11 items-center gap-2 rounded-xs border border-line-bright bg-panel-2 px-3 text-sm text-text-dim">
          <Icon.Search aria-hidden="true" size={Icon.ICON_SIZE.md} />
          {t('nav.searchPlaceholder')}
        </div>
        {railGroups().map((group) => {
          const section = (
            <section key={group.id} className="space-y-1.5">
              {group.labelKey !== null && <h3 className={eyebrowClassName}>{t(group.labelKey)}</h3>}
              <div
                className={cx(
                  'grid gap-1.5',
                  group.labelKey === null ? group.pages.length > 1 && 'grid-cols-2' : 'grid-cols-4'
                )}
              >
                {withFleets(
                  group.pages,
                  (page) => (
                    <NavItem
                      key={page.path}
                      to={page.path}
                      label={t(page.labelKey)}
                      locked={false}
                      presentation={group.labelKey === null ? 'bar' : 'tile'}
                    />
                  ),
                  fleetsTile
                )}
              </div>
            </section>
          );
          return group.pages.some((page) => page.path === INSERT_AFTER) ? (
            <NewComponent key={group.id} name="FleetsNavEntry">
              {section}
            </NewComponent>
          ) : (
            section
          );
        })}
        <div className="mt-auto grid grid-cols-2 gap-1.5 border-t border-line pt-2">
          {FOOTER_PAGES.map((page) => (
            <NavItem key={page.path} to={page.path} label={t(page.labelKey)} locked={false} />
          ))}
        </div>
      </div>
    </Modal>
  );
}
