import { lazy, Suspense, useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { ErrorBoundary } from '@/app/ErrorBoundary';
import { SearchInput } from '@/components/ui';
import { cx } from '@/lib/cx';
import { scheduleIdle } from '@/lib/scheduleIdle';
import { commandPaletteDisplayKey, isApplePlatform } from '@/lib/shortcuts';
import { useChord } from '@/lib/useChord';
import { loadCommandPalette } from './paletteChunk';

const APPLE = isApplePlatform();
const PRELOAD_IDLE_MS = 2000;

const PaletteBody = lazy(() =>
  loadCommandPalette().then((module) => ({ default: module.CommandPaletteBody }))
);

interface InlineCommandSearchProps {
  query: string;
  onQueryChange: (query: string) => void;
  placeholder: string;
  captureShortcut?: boolean;
  bare?: boolean;
  showShortcutHint?: boolean;
  className?: string;
}

function StaticSearch({
  inputRef,
  value,
  placeholder,
  onType,
  onActivate,
  bare,
  restoreFocus,
}: {
  inputRef: RefObject<HTMLInputElement | null>;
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
      inputRef.current = input;
      if (!input || !restoreFocus) return;
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
    },
    [inputRef, restoreFocus]
  );
  return (
    <SearchInput
      ref={take}
      value={value}
      onChange={(event) => onType(event.target.value)}
      onFocus={onActivate}
      bare={bare}
      placeholder={placeholder}
      aria-label={t('commandPalette.inputLabel')}
      autoComplete="off"
      spellCheck={false}
    />
  );
}

function SearchUnavailable() {
  const { t } = useTranslation();
  return (
    <p role="alert" className="px-3 pb-2 text-xs text-text-dim">
      {t('commandPalette.unavailable')}
    </p>
  );
}

export function InlineCommandSearch({
  query,
  onQueryChange,
  placeholder,
  captureShortcut = false,
  bare = false,
  showShortcutHint = false,
  className,
}: InlineCommandSearchProps) {
  const [active, setActive] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(
    () => scheduleIdle(() => void loadCommandPalette().catch(() => {}), PRELOAD_IDLE_MS),
    []
  );

  useChord('k', () => inputRef.current?.focus(), { enabled: captureShortcut });

  const staticSearch = (restoreFocus: boolean) => (
    <StaticSearch
      inputRef={inputRef}
      value={query}
      placeholder={placeholder}
      onType={(value) => {
        onQueryChange(value);
        setActive(true);
      }}
      onActivate={() => setActive(true)}
      bare={bare}
      restoreFocus={restoreFocus}
    />
  );

  return (
    <div className={cx('group/search relative', className)}>
      {active ? (
        <ErrorBoundary
          fallback={
            <>
              {staticSearch(true)}
              <SearchUnavailable />
            </>
          }
        >
          <Suspense fallback={staticSearch(true)}>
            <PaletteBody
              inputRef={inputRef}
              inline={{ query, onQueryChange, placeholder, bare }}
              onClose={() => onQueryChange('')}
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
