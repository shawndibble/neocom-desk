import { describe, expect, it } from 'vitest';
import { isAllowedSyncedSettingKey, SYNCED_SETTING_KEYS } from './syncedSettings';

const PINNED_SYNCED_SETTING_KEYS: string[] = [
  'sync.avoidEdencom',
  'sync.avoidLawless',
  'sync.avoidPodKills',
  'sync.avoidTriglavian',
  'sync.avoidedSystemsEnabled',
  'sync.podKillThreshold',
  'sync.routeHoleHubs',
  'sync.routeHoleMinLife',
  'sync.routeHoleShipSize',
  'sync.routeHoles',
  'sync.routePreference',
  'sync.routeSecurityPenalty',
  'sync.avoidedSystems',
  'sync.bpcHideAuctions',
  'sync.bpcHidePlex',
  'sync.cloneNicknames',
  'sync.corpDarkAfterDays',
  'sync.courierHighCollateralRatio',
  'sync.defaultCharacterFilter',
  'sync.fleetPayoutDefaults',
  'sync.fleetReimbursement',
  'sync.fittingDamageProfileId',
  'sync.fittingDamageProfiles',
  'sync.fittingTargetProfileId',
  'sync.fittingTargetProfiles',
  'sync.industryAssumedMe',
  'sync.industryAssumedTe',
  'sync.industryBuildGroups',
  'sync.industryFacilityDefaults',
  'sync.industryReactionFacilityDefaults',
  'sync.itemContractFlagMultiple',
  'sync.loyaltyLpValue',
  'sync.marketHub',
  'sync.marketHubByCharacter',
  'sync.pageHubs',
  'sync.pageHubsParked',
  'sync.marketHubClosest',
  'sync.marketPricePercent',
  'sync.pagePricePercents',
  'sync.miningTaxDefaultOptOuts',
  'sync.miningTaxManualIgnoredTypeIds',
  'sync.miningTaxCompressedOre',
  'sync.miningTaxManualMoonOreTypeIds',
  'sync.miningTaxOreValueMode',
  'sync.miningTaxSurveyConnections',
  'sync.navColors',
  'sync.navHidden',
  'sync.notificationFeedPrefs',
  'sync.oreRefiningStructureRate',
  'sync.overviewCardOrder',
  'sync.overviewHiddenCards',
  'sync.corpOverviewLayout',
  'sync.corpStockTargets',
  'sync.piCustomsRates',
  'sync.piExpiringSoonHours',
  'sync.moonsHiddenCorps',
  'sync.permissionMarkDismissals',
  'sync.placeNicknames',
  'sync.reprocessingTaxRate',
  'sync.skillCloneStates',
  'sync.spExtractionMonitoringEnabled',
  'sync.spExtractionThresholdSp',
  'sync.spFarmCharacters',
  'sync.structureBrokerFees',
  'sync.stockLists',
  'sync.surveyHistory',
  'sync.surveyInfoTemplates',
  'sync.playHours',
  'sync.systemNotes',
  'sync.targetSkillPlan',
];

describe('SYNCED_SETTING_KEYS', () => {
  it('matches the pinned allow-list', () => {
    expect([...SYNCED_SETTING_KEYS].sort()).toEqual([...PINNED_SYNCED_SETTING_KEYS].sort());
  });

  it('every allowed key is sync.-prefixed and not internal', () => {
    for (const key of SYNCED_SETTING_KEYS) {
      expect(key.startsWith('sync.')).toBe(true);
      expect(key.startsWith('sync.__')).toBe(false);
    }
  });

  it('rejects keys that are not on the allow-list', () => {
    expect(isAllowedSyncedSettingKey('sync.notReal')).toBe(false);
    expect(isAllowedSyncedSettingKey('activeCharacterId')).toBe(false);
  });
});
