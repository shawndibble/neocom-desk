import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { IconButton, Panel, ValueList, ValueRow } from '@/components/ui';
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
    <Panel
      title={t('industry.groupSetup')}
      actions={
        <IconButton
          size="sm"
          icon={<Icon.RetargetGroup />}
          label={t('industry.retargetGroupAction')}
          onClick={onRetarget}
        />
      }
    >
      <div className="space-y-2">
        <ValueList variant="plain" className="text-xs">
          <ValueRow
            label={t('industry.groupBuyAt')}
            value={oneOf(plans.map((p) => hubLabel(p.hubId)))}
          />
          <ValueRow
            label={t('industry.groupBuildAt')}
            value={oneOf(
              plans.map((p) =>
                [FACILITY_PRESETS[p.facility].name, p.buildSystemName].filter(Boolean).join(' · ')
              )
            )}
          />
        </ValueList>
        {children}
      </div>
    </Panel>
  );
}
