import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Panel } from '@/components/ui';
import { PASTE_DETECTORS } from '@/engine/import/pasteDestination';
import { SEQUENCE_PREFIX } from '@/lib/shortcutSequence';
import { useSingleKeyShortcuts } from '@/lib/singleKeyShortcuts';
import { COARSE_POINTER_QUERY, useMediaQuery } from '@/lib/useMediaQuery';
import {
  SHORTCUTS,
  commandPaletteDisplayKey,
  isApplePlatform,
  altChordDisplayKey,
  modChordDisplayKey,
  pasteDisplayKey,
} from '@/lib/shortcuts';

const KBD =
  'rounded-xs border border-line bg-panel-2 px-1.5 py-0.5 font-mono text-[0.6875rem] text-text';

const LIST =
  'grid grid-cols-1 gap-x-8 text-sm md:grid-cols-2 [&>*:last-child]:border-b-0 md:[&>*:nth-last-child(2)]:border-b-0';

const SINGLE_LIST = 'text-sm [&>*:last-child]:border-b-0';

function Row({
  label,
  children,
  dimmed = false,
}: {
  label: string;
  children: ReactNode;
  dimmed?: boolean;
}) {
  return (
    <div
      className={`flex items-center justify-between gap-4 border-b border-line py-2${dimmed ? ' opacity-50' : ''}`}
    >
      <dt className="min-w-0 text-text-dim">{label}</dt>
      <dd className="shrink-0 text-right whitespace-nowrap">{children}</dd>
    </div>
  );
}

export function ShortcutsPanel() {
  const { t } = useTranslation();
  const apple = isApplePlatform();
  const singleKeys = useSingleKeyShortcuts((s) => s.value);
  const touch = useMediaQuery(COARSE_POINTER_QUERY);
  const pastePanel = (
    <Panel title={t('shortcuts.pasteTitle')}>
      <p className="mb-2 text-sm text-text-dim">{t('shortcuts.pasteHint')}</p>
      <dl className={SINGLE_LIST}>
        <Row label={t('shortcuts.paste')}>
          <kbd className={KBD}>{pasteDisplayKey(apple)}</kbd>
        </Row>
        {PASTE_DETECTORS.map(({ id }) => (
          <Row key={id} label={t(`shortcuts.pasteDestinations.${id}.label`)}>
            <span className="text-text">{t(`shortcuts.pasteDestinations.${id}.opens`)}</span>
          </Row>
        ))}
      </dl>
    </Panel>
  );

  return (
    <div className="space-y-4">
      {touch && pastePanel}
      <Panel title={t('shortcuts.title')}>
        {!singleKeys && <p className="mb-2 text-sm text-text-dim">{t('shortcuts.offNote')}</p>}
        <dl className={LIST}>
          <Row label={t('shortcuts.openCommandPalette')}>
            <kbd className={KBD}>{commandPaletteDisplayKey(apple)}</kbd>
          </Row>
          {SHORTCUTS.map((shortcut) => (
            <Row
              key={shortcut.id}
              label={t(shortcut.descriptionKey)}
              dimmed={!singleKeys && shortcut.run !== undefined}
            >
              {shortcut.sequence ? (
                <>
                  <kbd className={KBD}>{SEQUENCE_PREFIX.toUpperCase()}</kbd>{' '}
                  <span className="text-text-dim">{t('shortcuts.then')}</span>{' '}
                  <kbd className={KBD}>{shortcut.displayKey}</kbd>
                </>
              ) : (
                <kbd className={KBD}>{shortcut.displayKey}</kbd>
              )}
            </Row>
          ))}
        </dl>
      </Panel>
      {!touch && pastePanel}
      <Panel title={t('shortcuts.onPageTitle')}>
        <p className="mb-2 text-sm text-text-dim">{t('shortcuts.onPageHint')}</p>
        <dl className={LIST}>
          <Row label={t('shortcuts.saveFitting')}>
            <kbd className={KBD}>{modChordDisplayKey(apple, 'S')}</kbd>
          </Row>
          <Row label={t('shortcuts.saveFittingAsNew')}>
            <kbd className={KBD}>{modChordDisplayKey(apple, 'S', { shift: true })}</kbd>
          </Row>
          <Row label={t('shortcuts.undoFitEdit')}>
            <kbd className={KBD}>{modChordDisplayKey(apple, 'Z')}</kbd>
          </Row>
          <Row label={t('shortcuts.redoFitEdit')}>
            <kbd className={KBD}>{modChordDisplayKey(apple, 'Z', { shift: true })}</kbd>
            {!apple && (
              <>
                {' '}
                <kbd className={KBD}>{modChordDisplayKey(apple, 'Y')}</kbd>
              </>
            )}
          </Row>
          <Row label={t('shortcuts.cycleModuleState')}>
            <kbd className={KBD}>S</kbd>
          </Row>
          <Row label={t('shortcuts.openInJanice')}>
            <kbd className={KBD}>{altChordDisplayKey(apple, 'J')}</kbd>
          </Row>
          <Row label={t('shortcuts.submitPaste')}>
            <kbd className={KBD}>{modChordDisplayKey(apple, 'Enter')}</kbd>
          </Row>
        </dl>
      </Panel>
    </div>
  );
}
