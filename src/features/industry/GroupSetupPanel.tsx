import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Panel, ValueList, ValueRow } from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import type { BuildPlanRecord } from '@/db';
import { FACILITY_PRESETS } from '@/engine/industry/types';
import { hubLabel } from './groupHubLabel';

interface GroupSetupPanelProps {
  plans: readonly BuildPlanRecord[];
  onRetarget: () => void;
  children: ReactNode;
}

export function GroupSetupPanel({ plans, onRetarget, children }: GroupSetupPanelProps) {
  const { t } = useTranslation();
  const oneOf = (values: string[]) => {
    const unique = new Set(values);
    return unique.size === 1 ? values[0] : t('industry.groupMixed');
  };

  return (
    <Panel title={t('industry.groupSetup')}>
      <div className="space-y-3">
        <div className="space-y-2">
          <ValueList className="text-xs">
            <ValueRow
              label={<span className="text-text-dim">{t('industry.groupBuyAt')}</span>}
              value={oneOf(plans.map((p) => hubLabel(p.hubId)))}
            />
            <ValueRow
              label={<span className="text-text-dim">{t('industry.groupBuildAt')}</span>}
              value={oneOf(
                plans.map((p) =>
                  [FACILITY_PRESETS[p.facility].name, p.buildSystemName].filter(Boolean).join(' · ')
                )
              )}
            />
          </ValueList>
          <Button size="sm" className="w-full" onClick={onRetarget}>
            <Icon.RetargetGroup size={Icon.ICON_SIZE.sm} aria-hidden="true" />
            {t('industry.retargetGroupAction')}
          </Button>
        </div>
        <div className="border-t border-line pt-3">{children}</div>
      </div>
    </Panel>
  );
}
