import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Button, Spinner, TextArea } from '@/components/ui';
import { InlineError } from '@/components/ui/InlineError';
import type { MarketAppraiseState } from '@/lib/shortcuts';
import type { PublicPaste } from './routePublicPaste';

const MAX_PASTE_CHARS = 20_000;

type Outcome = 'idle' | 'working' | 'login' | 'unreadable';

export function PublicPasteBox() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [text, setText] = useState('');
  const [outcome, setOutcome] = useState<Outcome>('idle');

  async function submit() {
    if (text.trim() === '' || outcome === 'working') return;
    setOutcome('working');
    const { routePublicPaste } = await import('./routePublicPaste');
    const result: PublicPaste = await routePublicPaste(text);
    if (result.kind === 'fitting') {
      void navigate(`/share/fitting?${new URLSearchParams({ f: result.code }).toString()}`);
    } else if (result.kind === 'appraisal') {
      void navigate('/share/appraisal', {
        state: { appraiseText: result.text } satisfies MarketAppraiseState,
      });
    } else {
      setOutcome(result.kind);
    }
  }

  return (
    <form
      className="flex w-full max-w-xl flex-col gap-2 text-left"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <label htmlFor="public-paste" className="text-sm font-medium">
        {t('publicPaste.label')}
      </label>
      <TextArea
        id="public-paste"
        rows={4}
        mono
        maxLength={MAX_PASTE_CHARS}
        value={text}
        placeholder={t('publicPaste.placeholder')}
        onChange={(event) => {
          setText(event.target.value);
          setOutcome('idle');
        }}
        onSubmitChord={() => void submit()}
      />
      <div className="flex items-center gap-3">
        <Button type="submit" size="sm" disabled={text.trim() === '' || outcome === 'working'}>
          {t('publicPaste.submit')}
        </Button>
        {outcome === 'working' && <Spinner label={t('common.loading')} />}
      </div>
      {outcome === 'login' && <InlineError>{t('publicPaste.needsLogin')}</InlineError>}
      {outcome === 'unreadable' && <InlineError>{t('publicPaste.unreadable')}</InlineError>}
    </form>
  );
}
