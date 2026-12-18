import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ErrorBoundary } from '@/app/ErrorBoundary';
import { guarded } from '@/app/routeChunks';
import { SearchInput } from '@/components/ui';
import { cx } from '@/lib/cx';
import {
  commandPaletteDisplayKey,
  isApplePlatform,
  isCommandPaletteShortcut,
} from '@/lib/shortcuts';

const APPLE = isApplePlatform();

const loadPalette = () => guarded(() => import('./CommandPalette'));
const PaletteBody = lazy(() =>
  loadPalette().then((module) => ({ default: module.CommandPaletteBody }))
);

interface InlineCommandSearchProps {
  name: string;
  placeholder: string;
  onSearchingChange?: (searching: boolean) => void;
  captureShortcut?: boolean;
  bare?: boolean;
  showShortcutHint?: boolean;
  className?: string;
}

function StaticSearch({
  name,
  value,
  placeholder,
  onType,
  onActivate,
  bare,
  restoreFocus,
}: {
  name: string;
  value: string;
  placeholder: string;
  onType: (value: string) => void;
  onActivate: () => void;
  bare: boolean;
  restoreFocus: boolean;
}) {
  const { t } = useTranslation();
  const take = useCallback(
    (input: HTMLInputElement | null) => {
      if (!input || !restoreFocus) return;
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
    },
    [restoreFocus]
  );
  return (
    <SearchInput
      ref={take}
      data-inline-search={name}
      value={value}
      onChange={(event) => onType(event.target.value)}
      onFocus={onActivate}
      inputClassName={
        bare ? 'border-transparent! bg-transparent! focus-visible:outline-none!' : undefined
      }
      placeholder={placeholder}
      aria-label={t('commandPalette.inputLabel')}
      autoComplete="off"
      spellCheck={false}
    />
  );
}

export function InlineCommandSearch({
  name,
  placeholder,
  onSearchingChange,
  captureShortcut = false,
  bare = false,
  showShortcutHint = false,
  className,
}: InlineCommandSearchProps) {
  const [active, setActive] = useState(false);
  const [typed, setTyped] = useState('');
  const [round, setRound] = useState(0);

  function change(value: string) {
    setTyped(value);
    onSearchingChange?.(value.trim() !== '');
  }

  useEffect(() => {
    if (typeof requestIdleCallback !== 'function') return;
    const handle = requestIdleCallback(() => void loadPalette().catch(() => {}));
    return () => cancelIdleCallback(handle);
  }, []);

  useEffect(() => {
    if (!captureShortcut) return;
    function onKeyDown(event: KeyboardEvent) {
      if (!isCommandPaletteShortcut(event, APPLE)) return;
      if (document.querySelector('dialog[open]')) return;
      event.preventDefault();
      setActive(true);
      [...document.querySelectorAll<HTMLElement>(`[data-inline-search="${name}"]`)]
        .find((input) => input.closest('[inert]') === null)
        ?.focus();
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [captureShortcut, name]);

  function type(value: string) {
    change(value);
    setActive(true);
  }

  const staticSearch = (restoreFocus: boolean) => (
    <StaticSearch
      name={name}
      value={typed}
      placeholder={placeholder}
      onType={type}
      onActivate={() => setActive(true)}
      bare={bare}
      restoreFocus={restoreFocus}
    />
  );

  return (
    <div className={cx('group/search relative', className)}>
      {active ? (
        <ErrorBoundary fallback={staticSearch(false)}>
          <Suspense fallback={staticSearch(true)}>
            <PaletteBody
              key={round}
              inline
              searchName={name}
              placeholder={placeholder}
              bare={bare}
              initialQuery={typed}
              onQueryChange={change}
              onClose={() => {
                change('');
                setRound((current) => current + 1);
              }}
            />
          </Suspense>
        </ErrorBoundary>
      ) : (
        staticSearch(false)
      )}
      {showShortcutHint && (
        <kbd
          aria-hidden
          className="pointer-events-none absolute top-[1.125rem] right-3 -translate-y-1/2 rounded-xs border border-line px-1.5 py-0.5 font-mono text-xs text-text-dim group-focus-within/search:hidden group-has-[input:not(:placeholder-shown)]/search:hidden touch:hidden"
        >
          {commandPaletteDisplayKey(APPLE)}
        </kbd>
      )}
    </div>
  );
}
