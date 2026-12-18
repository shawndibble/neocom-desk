import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { beginAddCharacterLogin } from '@/app/loginFlow';
import { EveSsoButton } from '@/components/ui';
import { InlineError } from '@/components/ui/InlineError';

export function PaletteLoginPrompt() {
  const { t } = useTranslation();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  function onLogin() {
    setPending(true);
    setFailed(false);
    void beginAddCharacterLogin().catch(() => {
      setPending(false);
      setFailed(true);
    });
  }

  return (
    <div className="flex flex-col items-start gap-2 px-2 py-1.5">
      <p className="text-sm text-text-dim">{t('commandPalette.noResultsLoggedOut')}</p>
      <EveSsoButton size="small" pending={pending} onClick={onLogin} label={t('login.button')} />
      {failed && <InlineError>{t('login.failed')}</InlineError>}
    </div>
  );
}
