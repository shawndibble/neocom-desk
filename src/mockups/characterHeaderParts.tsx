import { useState, type ReactNode } from 'react';
import {
  AlertsBell,
  CharacterAvatar,
  DataAgeBadge,
  DropdownMenuItem,
  HeaderMoreMenu,
  IconButton,
  SeverityIcon,
} from '@/components/ui';
import { focusRingClassName, interactiveClassName } from '@/components/ui/controlStyles';
import * as Icon from '@/components/ui/icons';
import {
  tabItemActiveClassName,
  tabItemClassName,
  tabItemIdleClassName,
  tabListClassName,
  tabScrollerClassName,
} from '@/components/ui/tabStyles';
import { CharacterFilterControl } from '@/features/character/CharacterFilterControl';
import { MINUTE_MS } from '@/lib/age';
import { cx } from '@/lib/cx';
import { SAMPLE_ACTIVE_CHARACTER } from '@/storybook/sampleData';

export type Tab = 'Overview' | 'Clones' | 'Employment History' | 'SRP';

const TABS: readonly Tab[] = ['Overview', 'Clones', 'Employment History', 'SRP'];

export function ProposedIdentity({ cluster }: { cluster: ReactNode }) {
  return (
    <header className="flex items-start gap-3">
      <button
        type="button"
        aria-label={`Show info: ${SAMPLE_ACTIVE_CHARACTER.name}`}
        className={cx(
          'flex min-w-0 flex-1 items-start gap-3 rounded-xs text-left',
          interactiveClassName,
          focusRingClassName,
          'group'
        )}
      >
        <CharacterAvatar characterId={SAMPLE_ACTIVE_CHARACTER.characterId} size="lg" priority />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-lg leading-7 font-semibold tracking-wider uppercase group-hover:underline md:text-xl md:tracking-widest">
            {SAMPLE_ACTIVE_CHARACTER.name}
          </span>
          <span className="block truncate text-xs leading-[18px] text-text-dim">
            {SAMPLE_ACTIVE_CHARACTER.corporationName}
          </span>
          <span className="block truncate text-xs leading-[18px] text-text-dim">
            Brass Meridian Alliance
          </span>
        </span>
      </button>
      <div className="flex shrink-0 items-center gap-1">{cluster}</div>
    </header>
  );
}

export function MoreMenu({ items }: { items: readonly string[] }) {
  return (
    <HeaderMoreMenu>
      {items.map((item) => (
        <DropdownMenuItem key={item}>{item}</DropdownMenuItem>
      ))}
    </HeaderMoreMenu>
  );
}

export function TabRow({
  active,
  trailing,
  scope,
}: {
  active: Tab;
  trailing?: ReactNode;
  scope?: ReactNode;
}) {
  return (
    <div className="flex items-stretch">
      <div className={cx(tabScrollerClassName, 'min-w-0 flex-1')}>
        <nav aria-label="Character" className={tabListClassName}>
          {TABS.map((tab) => (
            <a
              key={tab}
              href="#"
              aria-current={tab === active ? 'page' : undefined}
              className={cx(
                tabItemClassName,
                tab === active ? tabItemActiveClassName : tabItemIdleClassName
              )}
            >
              {tab === 'Employment History' ? (
                <>
                  <span className="md:hidden">Employment</span>
                  <span className="max-md:hidden">Employment History</span>
                </>
              ) : (
                tab
              )}
            </a>
          ))}
        </nav>
      </div>
      {(trailing || scope) && (
        <div className="flex shrink-0 items-center gap-1 border-b border-line pr-1 pl-2">
          {scope}
          {trailing}
        </div>
      )}
    </div>
  );
}

export function NextBar() {
  return (
    <span className="flex min-w-0 items-center gap-2 text-sm whitespace-nowrap">
      <SeverityIcon severity="warning" />
      <b className="font-semibold text-warning tabular-nums">1h 42m</b>
      <span className="min-w-0 truncate text-text-dim">Skill queue ends</span>
    </span>
  );
}

export function ScopeControl() {
  return (
    <CharacterFilterControl
      activeCharacterId={SAMPLE_ACTIVE_CHARACTER.characterId}
      value="current"
      onChange={() => {}}
      characterCount={4}
      variant="icon"
      size="sm"
    />
  );
}

export function DataAge() {
  const [fetched] = useState(() => new Date(Date.now() - 4 * MINUTE_MS));
  return (
    <span className="flex items-center gap-1 text-[0.6875rem] text-text-dim">
      <DataAgeBadge date={fetched} alwaysVisible />
    </span>
  );
}

export function RefreshButton() {
  return <IconButton icon={<Icon.Refresh />} label="Refresh" />;
}

export function Lines({ rows }: { rows: number }) {
  return (
    <div className="space-y-2 pt-2">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="h-10 rounded-xs border border-line bg-panel" />
      ))}
    </div>
  );
}

export function Frame({ children, note }: { children: ReactNode; note: string }) {
  return (
    <div className="mx-auto max-w-page space-y-4 p-4">
      <p className="text-xs text-text-dim">{note}</p>
      {children}
    </div>
  );
}

export { AlertsBell };
