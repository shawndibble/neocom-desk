import { useCallback, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Panel } from '@/components/ui';
import { DividedList } from '@/components/ui/DividedList';
import { InlineError } from '@/components/ui/InlineError';
import { VETTING_WATCHLIST_MAX, type VettingSettings } from '@/engine/vetting';
import { useActiveCorporationId } from '@/features/corp/owner';
import { useCorpAccess } from '@/features/corp/useCorpAccess';
import type { VettingSettingsPatch } from '@/features/corp/vetting/vettingBackend';
import { vettingBackend } from '@/features/corp/vetting/vettingClient';
import { vettingErrorKey } from '@/features/corp/vetting/vettingView';
import { PayeeNameField } from '@/features/miningTax/PayeeNameField';
import { callableErrorReason } from '@/lib/callableError';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { useActiveCharacter } from '@/stores/activeCharacter';

export function CorpWatchlistPanel() {
  const characterId = useActiveCharacter((state) => state.activeCharacterId);
  const corporationId = useActiveCorporationId();
  const access = useCorpAccess();
  if (characterId === null || corporationId === null) return null;
  if (access.state !== 'ready' || !access.capabilities.canVet) return null;
  return <Watchlist characterId={characterId} corporationId={corporationId} />;
}

function Watchlist({ characterId, corporationId }: { characterId: number; corporationId: number }) {
  const { t } = useTranslation();
  const inputId = useId();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<{ corporationId: number; settings: VettingSettings } | null>(
    null
  );
  const loader = useCallback(
    () => vettingBackend().overview(characterId, corporationId),
    [characterId, corporationId]
  );
  const load = useKeyedLoad(`${characterId}:${corporationId}`, loader);
  if (load.status !== 'ready' || !load.data.canConfigure) return null;
  const settings = saved?.corporationId === corporationId ? saved.settings : load.data.settings;
  const full = settings.watchlist.length >= VETTING_WATCHLIST_MAX;

  const save = async (change: VettingSettingsPatch) => {
    setBusy(true);
    setError(null);
    try {
      const next = await vettingBackend().saveSettings(characterId, corporationId, change);
      setSaved({ corporationId, settings: next.settings });
      return true;
    } catch (failure) {
      setError(t(vettingErrorKey(callableErrorReason(failure))));
      return false;
    } finally {
      setBusy(false);
    }
  };
  const add = async () => {
    const wanted = name.trim();
    if (wanted === '' || full || busy) return;
    if (await save({ addWatchNames: [wanted] })) setName('');
  };

  return (
    <Panel title={t('fleets.integrations.watchlist.title')}>
      <div className="space-y-3 text-sm">
        <p className="text-text-dim">{t('fleets.integrations.watchlist.hint')}</p>
        {settings.watchlist.length > 0 && (
          <DividedList as="ul">
            {settings.watchlist.map((entry) => (
              <li key={entry.id} className="flex items-center justify-between gap-3 px-3 py-1.5">
                <span className="min-w-0 truncate">{entry.name}</span>
                <Button
                  size="sm"
                  disabled={busy}
                  aria-label={t('vetting.settings.watchlist.removeNamed', { name: entry.name })}
                  onClick={() => void save({ removeWatch: [entry.id] })}
                >
                  {t('vetting.settings.watchlist.remove')}
                </Button>
              </li>
            ))}
          </DividedList>
        )}
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void add();
          }}
        >
          <div className="min-w-0 max-w-sm flex-1">
            <PayeeNameField
              id={inputId}
              characterId={characterId}
              value={name}
              onChange={setName}
              onPick={(match) => setName(match.name)}
              ariaLabel={t('vetting.settings.watchlist.addLabel')}
              placeholder={t('fleets.integrations.watchlist.placeholder')}
            />
          </div>
          <Button
            type="submit"
            loading={busy}
            aria-disabled={name.trim() === '' || full || undefined}
          >
            {t('vetting.settings.watchlist.add')}
          </Button>
        </form>
        {full && (
          <p className="text-xs text-text-dim">
            {t('vetting.settings.watchlist.full', { count: VETTING_WATCHLIST_MAX })}
          </p>
        )}
        {error && <InlineError>{error}</InlineError>}
      </div>
    </Panel>
  );
}
