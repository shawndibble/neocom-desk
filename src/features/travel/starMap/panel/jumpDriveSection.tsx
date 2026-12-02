import { useTranslation } from 'react-i18next';
import { Checkbox } from '@/components/ui';
import { interactiveClassName } from '@/components/ui/controlStyles';
import * as Icon from '@/components/ui/icons';
import { cx } from '@/lib/cx';
import { useJumpDriveRange } from '../jumpDrive/jumpDriveStore';
import type { PanelSectionProps } from './types';

export const order = 80;

export default function JumpDriveSection({ system }: PanelSectionProps) {
  const { t } = useTranslation();
  const on = useJumpDriveRange((s) => s.originId === system.id);
  const toggle = useJumpDriveRange((s) => s.toggle);
  return (
    <label
      className={cx(
        'flex min-h-11 w-full cursor-pointer items-center gap-3 border-y border-line px-1 text-sm text-text hover:bg-panel-2',
        interactiveClassName
      )}
    >
      <Icon.PiLaunchpad aria-hidden className="text-text-dim" />
      <span className="flex-1">{t('travel.starMap.jumpDrive.fromHere')}</span>
      <Checkbox checked={on} onChange={() => toggle(system.id)} />
    </label>
  );
}
