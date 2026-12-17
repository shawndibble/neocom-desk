import { describe, it, expect } from 'vitest';
import {
  hasVisitorOpenTab,
  isVisitorPath,
  lockedTipKey,
  visitorLandingTab,
  visitorLocked,
} from './visitorMode';
import { MINING_TABS, SETTINGS_TABS, WALLET_TABS } from './pageTabs';
import { ROUTE_REQUIREMENTS, VISITOR } from './routeScopes';

const TABLE = { '/market': VISITOR, '/corp/assets/*': VISITOR, '/wallet': 'ungated' } as const;

describe('visitorMode', () => {
  it('matches only routes marked visitor, wildcards included', () => {
    expect(isVisitorPath('/market', TABLE)).toBe(true);
    expect(isVisitorPath('/corp/assets/a/b', TABLE)).toBe(true);
    expect(isVisitorPath('/market/orders', TABLE)).toBe(true);
    expect(isVisitorPath('/wallet', TABLE)).toBe(false);
    expect(isVisitorPath('/nowhere', TABLE)).toBe(false);
  });

  it('marks Contracts, BPC contracts and PI visitor routes', () => {
    for (const path of ['/contracts', '/bpc-contracts', '/planetary-industry'] as const)
      expect(ROUTE_REQUIREMENTS[path]).toBe(VISITOR);
  });

  it('opens Help, Settings and the legacy Settings paths to visitors', () => {
    for (const path of ['/help/faq', '/settings/display', '/settings/shortcuts'])
      expect(isVisitorPath(path)).toBe(true);
  });

  it('opens the Survey tab and the LP store, but not the rest of Mining or Wallet', () => {
    expect(isVisitorPath('/mining/survey')).toBe(true);
    expect(isVisitorPath('/wallet/lp-store/1000035')).toBe(true);
    expect(isVisitorPath('/wallet/loyalty/1000035')).toBe(true);
    expect(isVisitorPath('/mining/tax')).toBe(false);
    expect(isVisitorPath('/wallet/journal')).toBe(false);
  });

  it('keeps a page unlocked in the nav when one of its tabs is open', () => {
    expect(hasVisitorOpenTab('/mining')).toBe(true);
    expect(hasVisitorOpenTab('/wallet')).toBe(true);
    expect(hasVisitorOpenTab('/mail')).toBe(false);
  });

  it('keeps pilot-only pages off the visitor list', () => {
    expect(ROUTE_REQUIREMENTS['/wallet']).not.toBe(VISITOR);
  });

  it('marks the ships routes visitor', () => {
    expect(ROUTE_REQUIREMENTS['/ships']).toBe(VISITOR);
    expect(ROUTE_REQUIREMENTS['/ships/fittings/compare']).toBe(VISITOR);
  });

  it('opens the video deep links signed out', () => {
    for (const path of [
      '/market/browser',
      '/market/appraisal',
      '/ships/fittings',
      '/travel/route',
    ]) {
      expect(isVisitorPath(path)).toBe(true);
    }
  });

  it('marks Travel and Pilot lookup visitor routes', () => {
    expect(ROUTE_REQUIREMENTS['/travel']).toBe(VISITOR);
    expect(ROUTE_REQUIREMENTS['/pilot-lookup']).toBe(VISITOR);
  });

  it('lands a visitor on the first open tab when the default tab is locked', () => {
    expect(visitorLandingTab(MINING_TABS)).toBe('survey');
    expect(visitorLandingTab(WALLET_TABS)).toBe('lp-store');
    expect(visitorLandingTab(SETTINGS_TABS)).toBeNull();
  });

  it('locks every non-visitor page for a visitor, and defers to scopes otherwise', () => {
    expect(visitorLocked(true, '/mail', false)).toBe(true);
    expect(visitorLocked(false, '/wallet', true)).toBe(true);
    expect(visitorLocked(false, '/wallet', false)).toBe(false);
    expect(lockedTipKey(true)).toBe('nav.visitorLocked');
    expect(lockedTipKey(false)).toBe('reauth.navLocked');
  });
});
