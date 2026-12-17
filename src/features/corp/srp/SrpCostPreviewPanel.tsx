import { useCallback, useMemo, useState } from 'react';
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
import { previewSrpCost } from '@/engine/srpCostPreview';
import { formatIskCompact } from '@/lib/isk';
import { loadCostPreviewLosses } from './srpCostPreviewLoad';

type Window = '30' | '90';

interface Props {
  settings: Pick<SrpSettings, 'corporationId' | 'killmailPct' | 'appraisalPct' | 'hullRules'>;
  fits: readonly DoctrineFit[];
}

export function SrpCostPreviewPanel({ settings, fits }: Props) {
  const { t } = useTranslation();
  const [days, setDays] = useState<Window>('30');
  const { corporationId, killmailPct, appraisalPct, hullRules } = settings;
  const loader = useCallback(
    () => loadCostPreviewLosses(corporationId, Number(days)),
    [corporationId, days]
  );
  const load = useKeyedLoad(`${corporationId}:${days}`, loader);
  const data = load.data;
  const preview = useMemo(
    () =>
      data === undefined
        ? null
        : previewSrpCost(data.losses, {
            settings: { killmailPct, appraisalPct, hullRules },
            doctrineHullIds: new Set(fits.map((f) => f.snapshot.hullTypeId)),
            windowDays: Number(days),
          }),
    [data, killmailPct, appraisalPct, hullRules, fits, days]
  );

  let body;
  if (load.status === 'failed') {
    body = <LoadFailedState title={t('srp.settings.costPreview.failed')} onRetry={load.retry} />;
  } else if (load.status !== 'ready' || preview === null || data === undefined) {
    body = <Spinner label={t('srp.settings.costPreview.loading')} />;
  } else if (preview.lossCount === 0) {
    body = <EmptyState title={t('srp.settings.costPreview.empty')} />;
  } else {
    const { partial } = data;
    const showPerMonth = days === '90';
    const saving =
      preview.everyShip === null
        ? 0
        : preview.perMonth(preview.everyShip.isk - preview.current.isk);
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
                {t('srp.settings.costPreview.total', { days })}
              </th>
              {showPerMonth && (
                <th className="whitespace-nowrap py-1 pr-3 text-right font-medium">
                  {t('srp.settings.costPreview.perMonth')}
                </th>
              )}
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
                  {cost === null ? '—' : <IskAmount value={cost.isk} />}
                </td>
                {showPerMonth && (
                  <td className="py-2 pr-3 text-right tabular-nums">
                    {cost === null ? '—' : <IskAmount value={preview.perMonth(cost.isk)} />}
                  </td>
                )}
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
        {saving > 0 && (
          <SettingsHint>
            {t('srp.settings.costPreview.saving', { isk: formatIskCompact(saving) })}
          </SettingsHint>
        )}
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
