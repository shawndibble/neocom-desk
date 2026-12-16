import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EveSsoButton } from '@/components/ui';
import { beginEveLogin } from './loginFlow';

export function VisitorSignIn() {
  const { t } = useTranslation();
  const [pending, setPending] = useState(false);
  return (
    <EveSsoButton
      size="small"
      pending={pending}
      label={t('login.button')}
      onClick={() => {
        setPending(true);
        void beginEveLogin().catch(() => setPending(false));
      }}
    />
  );
}
