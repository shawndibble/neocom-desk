import type { ShipLostFire } from '@/engine/notificationDiffs';
import i18n from '@/i18n';
import { shipLostText, type ShipLostNames } from '../../serverEventCopy';
import type { DomainCopy } from './shared';

export type { ShipLostNames };

export const shipLostCopy: DomainCopy<ShipLostFire, ShipLostNames> = {
  poll: (fire, _character, names) => shipLostText((key, vars) => i18n.t(key, vars), fire, names),
  subjectOf: (fire) => fire.killmailId,
};
