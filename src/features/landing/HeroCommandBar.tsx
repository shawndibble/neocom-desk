import { useState, type ComponentType } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { focusRingInsetClassName, rowInteractiveClassName } from '@/components/ui/controlStyles';
import {
  Combat,
  ICON_SIZE,
  ImportClipboard,
  Industry,
  Market,
  Orders,
  Route,
  type IconProps,
} from '@/components/ui/icons';
import { InlineCommandSearch } from '@/features/commandPalette/InlineCommandSearch';
import { cx } from '@/lib/cx';
import { isApplePlatform, pasteDisplayKey } from '@/lib/shortcuts';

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

const ROW_CLASS = cx(
  'flex items-center gap-3 px-4 py-2.5 text-left',
  rowInteractiveClassName,
  focusRingInsetClassName
);

export function HeroCommandBar({ className }: { className?: string }) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const searching = query.trim() !== '';

  return (
    <div
      className={cx(
        'overflow-hidden rounded-xs border border-accent bg-panel text-left shadow-[0_0_40px_-12px_var(--color-accent)] has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-accent',
        className
      )}
    >
      <div className="border-b border-line p-1">
        <InlineCommandSearch
          query={query}
          onQueryChange={setQuery}
          placeholder={t('login.hero.search')}
          captureShortcut
          bare
          showShortcutHint
        />
      </div>
      {!searching && (
        <>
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
            <ImportClipboard
              size={ICON_SIZE.sm}
              aria-hidden="true"
              className="shrink-0 text-accent"
            />
            <span className="touch:hidden">
              {t('login.hero.pasteHint', { key: pasteDisplayKey(APPLE) })}
            </span>
            <span className="hidden touch:inline">{t('login.hero.pasteHintTouch')}</span>
          </p>
        </>
      )}
    </div>
  );
}
