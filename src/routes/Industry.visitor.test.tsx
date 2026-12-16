import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import { db } from '@/db';
import { isVisitorPath } from '@/app/visitorMode';
import { VISITOR_OWNER_ID } from '@/lib/visitorOwner';
import { ACTIVE_CHARACTER_KEY, useActiveCharacter } from '@/stores/activeCharacter';
import { installIndustryHarness, seedPlan, server } from '@/test/industryPage';
import { renderIndustryRoutes } from '@/test/industryRoutes';

vi.mock('@/features/market/priceVsMedian', async () =>
  (await import('@/test/industryMocks')).priceVsMedianMock()
);
vi.mock('@/sde/loadSde', async () => (await import('@/test/industryMocks')).loadSdeMock());

installIndustryHarness();

const authedCalls: string[] = [];

beforeEach(async () => {
  await db.characters.clear();
  await db.tokens.clear();
  await db.settings.delete(ACTIVE_CHARACTER_KEY);
  useActiveCharacter.setState({ activeCharacterId: null, hydrated: false });
  authedCalls.length = 0;
  server.events.removeAllListeners();
  server.events.on('request:start', ({ request }) => {
    if (/esi\.evetech\.net\/characters\//.test(request.url)) authedCalls.push(request.url);
  });
});

describe('Industry in Visitor mode', () => {
  it('marks the Industry routes visitor', () => {
    expect(isVisitorPath('/industry/plans')).toBe(true);
    expect(isVisitorPath('/industry/plans/abc')).toBe(true);
    expect(isVisitorPath('/industry/groups/abc')).toBe(true);
  });

  it('opens a build plan with the assumptions label and no authed ESI request', async () => {
    await db.buildPlans.add(seedPlan({ characterId: VISITOR_OWNER_ID }));
    window.history.pushState({}, '', '/industry/plans/bp-1');
    await renderIndustryRoutes();

    expect((await screen.findAllByText(/new-pilot defaults/)).length).toBeGreaterThan(0);
    expect(screen.getByText(/Sign in to see your running jobs/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Log production/i })).not.toBeInTheDocument();
    expect(authedCalls).toEqual([]);
  });

  it('lists Visitor plans, and shows the sign-in card on Opportunities and Logs', async () => {
    await db.buildPlans.add(seedPlan({ characterId: VISITOR_OWNER_ID }));
    window.history.pushState({}, '', '/industry/plans');
    await renderIndustryRoutes();
    expect(await screen.findByText('Rifter run')).toBeInTheDocument();
    expect(screen.queryByText('Pilot One')).not.toBeInTheDocument();

    window.history.pushState({}, '', '/industry/logs');
    await renderIndustryRoutes();
    expect(await screen.findByText(/keep a production log/)).toBeInTheDocument();

    window.history.pushState({}, '', '/industry/opportunities');
    await renderIndustryRoutes();
    expect(await screen.findByText(/rank builds by the blueprints/)).toBeInTheDocument();
    await waitFor(() => expect(authedCalls).toEqual([]));
  });
});
