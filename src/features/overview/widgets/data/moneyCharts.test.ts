import { describe, expect, it } from 'vitest';
import { refGroup } from './moneyCharts';

describe('refGroup rewards', () => {
  it.each([
    'campaign_objective_isk_reward',
    'campaign_objective_isk_reward_tax',
    'insurgency_corruption_contribution_reward',
    'insurgency_suppression_contribution_reward',
    'freelance_jobs_reward',
    'freelance_jobs_reward_corporation_tax',
    'daily_goal_payouts',
    'daily_goal_payouts_tax',
  ])('%s is rewards', (ref) => {
    expect(refGroup(ref)).toBe('rewards');
  });

  it('keeps unknown and freelance fees in other', () => {
    expect(refGroup('freelance_jobs_broadcasting_fee')).toBe('other');
    expect(refGroup('something_new')).toBe('other');
  });
});
