import type { ForfeitBasis } from './corpTaxBookEngine.js';
import type { RunningAccountCheckpoint } from './corpTaxBookCheckpoint.js';
import type { LateNotice } from './corpTaxBookLateNotice.js';
import type { NoticeRules } from './corpTaxBookKinds.js';
import type { OwedDay } from './corpTaxBookRunningAccounts.js';
import type { PopSharingOverridePatch, PopSharingSettings } from './popSharing.js';

type DatedRate =
  | { scope: 'corp' | 'guest'; pct: number; effectiveFrom: string }
  | { scope: 'miner'; minerId: string; pct: number; effectiveFrom: string }
  | { scope: 'moon'; moonId: number; pct: number; effectiveFrom: string }
  | { scope: 'structure'; structureId: number; pct: number; effectiveFrom: string }
  | { scope: 'feeder' | 'feeder-member'; feederId: number; pct: number; effectiveFrom: string };

type TaxContact =
  { kind: 'mailingList'; id: number; name: string } | { kind: 'characters'; ids: number[] };

interface SettingsPatch {
  hubId?: string;
  oreForm?: 'compressed' | 'raw';
  graceHours?: number;
  overdueDays?: number;
  divisions?: number[];
  divisionsBase?: number[];
  primaryDivision?: number;
  addDivision?: number;
  divisionNames?: Record<string, string>;
  chunkM3PerHour?: number;
  structureExpiryHours?: Record<string, number>;
  dismissApprovalAboveIsk?: number | null;
  taxContact?: TaxContact | null;
  startDate?: string;
  showToMembers?: true;
  noticeRules?: NoticeRules;
  dayTolerancePct?: number;
}

interface SurveyScanSnapshot {
  at?: number;
  volumeM3: number;
  ores: { typeId: number; volumeM3: number }[];
}

type CloseCredit = { kind: 'refund' } | { kind: 'forfeit'; basis: ForfeitBasis };

type LateNoticeMailKind = 'notice' | 'reminder';

type RecordedCheckpoint = Omit<RunningAccountCheckpoint, 'at' | 'by'>;

interface RecordedRunningAccount {
  minerId: string;
  owed: number;
  paid: number;
  days: number;
  oldest?: string;
  paidThrough?: string;
  unpaidDays?: OwedDay[];
  settledThrough?: string;
  credit?: number;
  snapshot?: RecordedCheckpoint;
}

export type EditAction =
  | { action: 'addRate'; rate: DatedRate }
  | { action: 'addRates'; rates: DatedRate[] }
  | { action: 'setRecordRate'; recordKey: string; pct: number; reason: string }
  | { action: 'updateSettings'; patch: SettingsPatch }
  | {
      action: 'recordPayment';
      paymentId: string;
      minerId: string;
      characterId: number;
      amount: number;
      at: string;
      note?: string;
      declarationId?: string;
    }
  | { action: 'markNotTax'; paymentId: string; notTaxAmount: number; reason?: string }
  | {
      action: 'assignPayment';
      paymentId: string;
      minerId: string;
      declarationId?: string;
    }
  | { action: 'reassignPayment'; paymentId: string; minerId: string | null }
  | { action: 'ignoreUncounted'; uncountedId: string }
  | {
      action: 'dismiss';
      scope: 'record' | 'miner' | 'moon' | 'extraction';
      targetId: string;
      reason: string;
      amountIsk?: number;
    }
  | {
      action: 'dismissRecords';
      targets: { targetId: string; amountIsk: number }[];
      reason: string;
    }
  | { action: 'reverseDismissal'; dismissalId: string; reason: string }
  | {
      action: 'linkSurvey';
      extractionId: string;
      surveyId: string | null;
      surveyScan?: SurveyScanSnapshot;
    }
  | { action: 'setFullyMined'; extractionId: string; fullyMined: boolean }
  | { action: 'setMiner'; minerId: string; characterIds: number[]; mainCharacterId: number }
  | {
      action: 'unlink';
      minerId: string;
      characterId: number;
      leftOn?: string;
    }
  | {
      action: 'regroupMiner';
      minerId: string;
      characterIds: number[];
      mainCharacterId: number;
      absorbMinerIds: string[];
    }
  | {
      action: 'addAdjustment';
      minerId: string;
      date: string;
      amount: number;
      reason: string;
      kind?: 'opening';
    }
  | { action: 'reverseAdjustment'; adjustmentId: string; reason: string }
  | {
      action: 'editAdjustment';
      adjustmentId: string;
      date: string;
      amount: number;
      reason: string;
    }
  | { action: 'reverseWriteOff'; writeOffId: string; reason: string }
  | {
      action: 'setToleranceExemption';
      minerId: string;
      date: string;
      forgive: number;
      reason: string;
    }
  | { action: 'writeOff'; minerId: string; amount: number; reason: string }
  | { action: 'rebill'; minerId: string; fromDate: string; reason: string }
  | {
      action: 'closeAccount';
      minerId: string;
      reason: string;
      notice?: LateNotice;
      credit: CloseCredit;
      runningCredit?: number;
    }
  | { action: 'issueLateNotice'; notice: LateNotice }
  | {
      action: 'declare';
      noticeId: string;
      kind: 'contract' | 'other-division' | 'wrong-corp';
      note?: string;
    }
  | { action: 'rejectDispute'; disputeId: string; reason: string; nextStep?: string }
  | {
      action: 'dismissDispute';
      disputeId: string;
      minerId: string;
      amountIsk?: number;
      reason: string;
    }
  | {
      action: 'resolveDeclaration';
      declarationId: string;
      resolution: 'confirmed' | 'rejected';
      reason?: string;
      nextStep?: string;
    }
  | { action: 'recordReminder'; noticeId: string }
  | { action: 'setPopSharing'; enabled?: boolean; defaults?: Partial<PopSharingSettings> }
  | { action: 'setPopSharingMoon'; moonId: number; override: PopSharingOverridePatch }
  | { action: 'recordLateNoticeMail'; noticeId: string; mailId: number; kind: LateNoticeMailKind }
  | { action: 'recordAccounts'; accounts: RecordedRunningAccount[] };

export type EditActionName = EditAction['action'];

export const EDIT_ACTION_NAMES = [
  'addRate',
  'addRates',
  'setRecordRate',
  'updateSettings',
  'recordPayment',
  'markNotTax',
  'assignPayment',
  'reassignPayment',
  'ignoreUncounted',
  'dismiss',
  'dismissRecords',
  'reverseDismissal',
  'linkSurvey',
  'setFullyMined',
  'setMiner',
  'unlink',
  'regroupMiner',
  'addAdjustment',
  'reverseAdjustment',
  'editAdjustment',
  'reverseWriteOff',
  'setToleranceExemption',
  'writeOff',
  'rebill',
  'closeAccount',
  'issueLateNotice',
  'declare',
  'resolveDeclaration',
  'rejectDispute',
  'dismissDispute',
  'recordReminder',
  'recordLateNoticeMail',
  'recordAccounts',
  'setPopSharing',
  'setPopSharingMoon',
] as const satisfies readonly EditActionName[];

const LIVE_CHECK_ACTION_NAMES = [
  'dismiss',
  'dismissRecords',
  'dismissDispute',
  'reverseDismissal',
  'reverseAdjustment',
  'editAdjustment',
  'reverseWriteOff',
  'setToleranceExemption',
  'writeOff',
  'rebill',
  'markNotTax',
  'reassignPayment',
] as const satisfies readonly EditActionName[];

export const LIVE_CHECK_ACTIONS: ReadonlySet<string> = new Set(LIVE_CHECK_ACTION_NAMES);

const FORFEIT: CloseCredit['kind'] = 'forfeit';

function forfeits(credit: unknown): boolean {
  return (
    typeof credit === 'object' && credit !== null && 'kind' in credit && credit.kind === FORFEIT
  );
}

export function needsLiveCheck(edit: { action: string; credit?: unknown }): boolean {
  return (
    LIVE_CHECK_ACTIONS.has(edit.action) || (edit.action === 'closeAccount' && forfeits(edit.credit))
  );
}
