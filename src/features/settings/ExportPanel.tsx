import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Field, Fields, Panel, TextInput } from '@/components/ui';
import { exportBackupToFile } from '@/backup/io';
import { captureEvent, logEvent } from '@/posthog';
import { ActionResult, SettingsHint } from '@/features/settings/settingsFields';

export function ExportPanel() {
  const { t } = useTranslation();
  const [password, setPassword] = useState('');
  const [status, setStatus] = useState<'idle' | 'exporting' | 'done' | 'error'>('idle');

  const canExport = password.length > 0;

  async function handleExport() {
    setStatus('exporting');
    try {
      await exportBackupToFile(password);
      captureEvent('backup_exported');
      logEvent('info', 'backup export completed');
      setPassword('');
      setStatus('done');
      setTimeout(() => setStatus('idle'), 2000);
    } catch {
      logEvent('error', 'backup export failed');
      setStatus('error');
    }
  }

  return (
    <Panel title={t('settings.backup.exportTitle')}>
      <div className="space-y-2">
        <SettingsHint>{t('settings.backup.exportHint')}</SettingsHint>
        <p className="max-w-2xl text-xs text-warning">{t('settings.backup.passwordWarning')}</p>
        <Fields variant="form">
          <Field
            label={t('settings.backup.passwordLabel')}
            htmlFor="settings-backup-export-password"
          >
            <TextInput
              id="settings-backup-export-password"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="max-w-xs min-w-0 flex-1 basis-48"
            />
            <Button
              size="md"
              aria-disabled={!canExport || status === 'exporting'}
              onClick={() => void handleExport()}
            >
              {t('settings.backup.exportButton')}
            </Button>
          </Field>
        </Fields>
        {status === 'done' && (
          <ActionResult kind="success">{t('settings.backup.exportDone')}</ActionResult>
        )}
        {status === 'error' && (
          <ActionResult kind="error">{t('settings.backup.exportError')}</ActionResult>
        )}
      </div>
    </Panel>
  );
}
