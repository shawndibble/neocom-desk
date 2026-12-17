import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  EmptyState,
  IskAmount,
  LoadFailedState,
  Panel,
  SegmentedControl,
  Spinner,
} from '@/components/ui';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { SettingsHint } from '@/features/settings/settingsFields';
import type { DoctrineFit, SrpSettings } from '../srpTypes';
import { loadCostPreview } from './srpCostPreviewLoad';

type Window = '30' | '90';

interface Props {
  settings: SrpSettings;
  fits: readonly DoctrineFit[];
}

export function SrpCostPreviewPanel({ settings, fits }: Props) {
  const { t } = useTranslation();
  const [days, setDays] = useState<Window>('30');
  const hullKey = [...new Set(fits.map((f) => f.snapshot.hullTypeId))].join(',');
  const { corporationId, killmailPct, appraisalPct, hullRules, updatedAt } = settings;
  const loader = useCallback(
    () =>
      loadCostPreview(
        corporationId,
        Number(days),
        { killmailPct, appraisalPct, hullRules },
        new Set(hullKey === '' ? [] : hullKey.split(',').map(Number))
      ),
    [corporationId, days, killmailPct, appraisalPct, hullRules, hullKey]
  );
  const load = useKeyedLoad(`${corporationId}:${days}:${hullKey}:${updatedAt}`, loader);

  let body;
  if (load.status === 'failed') {
    body = <LoadFailedState title={t('srp.settings.costPreview.failed')} onRetry={load.retry} />;
  } else if (load.status !== 'ready') {
    body = <Spinner label={t('srp.settings.costPreview.loading')} />;
  } else if (load.data.preview.lossCount === 0) {
    body = <EmptyState title={t('srp.settings.costPreview.empty')} />;
  } else {
    const { preview, partial } = load.data;
    const rows = [
      { key: 'current', cost: preview.current },
      { key: 'everyShip', cost: preview.everyShip },
      { key: 'doctrineOnly', cost: preview.doctrineOnly },
    ] as const;
    body = (
      <div className="grid gap-3">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-text-dim">
              <th className="py-1 pr-3 font-medium">{t('srp.settings.costPreview.scenario')}</th>
              <th className="whitespace-nowrap py-1 pr-3 text-right font-medium">
                {t('srp.settings.costPreview.perMonth')}
              </th>
              <th className="whitespace-nowrap py-1 text-right font-medium">
                {t('srp.settings.costPreview.covered')}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ key, cost }) => (
              <tr key={key} className="border-t border-line">
                <th scope="row" className="py-2 pr-3 text-left font-normal">
                  {t(`srp.settings.costPreview.${key}`)}
                </th>
                <td className="py-2 pr-3 text-right tabular-nums">
                  {cost === null ? '—' : <IskAmount value={preview.perMonth(cost.isk)} />}
                </td>
                <td className="py-2 text-right tabular-nums">
                  {cost === null
                    ? '—'
                    : t('srp.settings.costPreview.ofTotal', {
                        covered: cost.covered,
                        total: preview.lossCount,
                      })}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {preview.current.officer > 0 && (
          <SettingsHint>
            {t('srp.settings.costPreview.officerNote', { count: preview.current.officer })}
          </SettingsHint>
        )}
        {preview.everyShip === null && (
          <SettingsHint>{t('srp.settings.costPreview.noKillmailPct')}</SettingsHint>
        )}
        {partial && <SettingsHint>{t('srp.settings.costPreview.partial')}</SettingsHint>}
      </div>
    );
  }

  return (
    <Panel title={t('srp.settings.costPreview.title')}>
      <div className="grid gap-3">
        <SettingsHint>{t('srp.settings.costPreview.hint')}</SettingsHint>
        <SegmentedControl
          label={t('srp.settings.costPreview.windowLabel')}
          value={days}
          onChange={setDays}
          options={[
            { value: '30', label: t('srp.settings.costPreview.d30') },
            { value: '90', label: t('srp.settings.costPreview.d90') },
          ]}
        />
        {body}
        <SettingsHint>{t('srp.settings.costPreview.fleetNote')}</SettingsHint>
      </div>
    </Panel>
  );
}
