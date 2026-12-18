import type { ComponentType, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { focusRingClassName, interactiveClassName } from '@/components/ui/controlStyles';
import {
  Combat,
  ICON_SIZE,
  ImportClipboard,
  type IconProps,
  Industry,
  Market,
  Orders,
  Route,
  Search,
} from '@/components/ui/icons';
import { useCommandPalette } from '@/features/commandPalette/store';
import { cx } from '@/lib/cx';
import { commandPaletteDisplayKey, isApplePlatform, pasteDisplayKey } from '@/lib/shortcuts';

const APPLE = isApplePlatform();

interface QuickLink {
  key: 'market' | 'appraisal' | 'plans' | 'route' | 'pilot';
  to: string;
  Glyph: ComponentType<IconProps>;
}

const QUICK_LINKS: readonly QuickLink[] = [
  { key: 'market', to: '/market/browser', Glyph: Market },
  { key: 'appraisal', to: '/market/appraisal', Glyph: Orders },
  { key: 'plans', to: '/industry/plans', Glyph: Industry },
  { key: 'route', to: '/travel/route', Glyph: Route },
  { key: 'pilot', to: '/travel/pilot', Glyph: Combat },
];

function KeyCap({ children }: { children: ReactNode }) {
  return (
    <kbd className="rounded-xs border border-line px-1.5 py-0.5 font-mono text-xs text-text-dim">
      {children}
    </kbd>
  );
}

const ROW_CLASS = cx(
  'flex items-center gap-3 px-4 py-2.5 text-left hover:bg-panel-2',
  interactiveClassName,
  focusRingClassName
);

export function HeroCommandBar({ className }: { className?: string }) {
  const { t } = useTranslation();
  const show = useCommandPalette((state) => state.show);
  return (
    <div
      className={cx(
        'overflow-hidden rounded-xs border border-accent bg-panel text-left shadow-[0_0_40px_-12px_var(--color-accent)]',
        className
      )}
    >
      <button
        type="button"
        onClick={show}
        aria-haspopup="dialog"
        className={cx(
          'flex w-full items-center gap-3 border-b border-line px-4 py-3.5 text-left',
          interactiveClassName,
          focusRingClassName
        )}
      >
        <Search size={ICON_SIZE.md} aria-hidden="true" className="shrink-0 text-accent" />
        <span className="min-w-0 flex-1 truncate text-text-dim">{t('login.hero.search')}</span>
        <span className="touch:hidden">
          <KeyCap>{commandPaletteDisplayKey(APPLE)}</KeyCap>
        </span>
      </button>
      <ul>
        {QUICK_LINKS.map(({ key, to, Glyph }) => (
          <li key={key}>
            <Link to={to} className={ROW_CLASS}>
              <span className="shrink-0 text-accent">
                <Glyph size={ICON_SIZE.lg} aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{t(`login.hero.links.${key}.name`)}</span>
                <span className="block text-sm text-text-dim">
                  {t(`login.hero.links.${key}.hint`)}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="flex items-center gap-2 border-t border-dashed border-line bg-bg/40 px-4 py-2.5 text-sm text-text-dim">
        <ImportClipboard size={ICON_SIZE.sm} aria-hidden="true" className="shrink-0 text-accent" />
        <span className="touch:hidden">
          {t('login.hero.pasteHint', { key: pasteDisplayKey(APPLE) })}
        </span>
        <span className="hidden touch:inline">{t('login.hero.pasteHintTouch')}</span>
      </p>
    </div>
  );
}
