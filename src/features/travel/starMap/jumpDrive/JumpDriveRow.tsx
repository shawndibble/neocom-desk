import { useTranslation } from 'react-i18next';
import { Checkbox } from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { cx } from '@/lib/cx';
import { linkRowClassName } from '../panel/linkRow';
import { useJumpDriveRange } from './jumpDriveStore';

export function JumpDriveRow({ systemId }: { systemId: number }) {
  const { t } = useTranslation();
  const on = useJumpDriveRange((s) => s.originId === systemId);
  const toggle = useJumpDriveRange((s) => s.toggle);
  return (
    <label className={cx('cursor-pointer', linkRowClassName)}>
      <Icon.PiLaunchpad aria-hidden className="text-text-dim" />
      <span className="flex-1">{t('travel.starMap.jumpDrive.fromHere')}</span>
      <Checkbox checked={on} onChange={() => toggle(systemId)} />
    </label>
  );
}
