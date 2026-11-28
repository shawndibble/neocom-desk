import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  loadContacts: vi.fn(),
  loadOrgContacts: vi.fn(),
  resolveAffiliations: vi.fn(),
}));
vi.mock('./contacts', () => ({
  loadContacts: mocks.loadContacts,
  loadOrgContacts: mocks.loadOrgContacts,
}));
vi.mock('./affiliations', () => ({ resolveAffiliations: mocks.resolveAffiliations }));

import { effectiveStanding, loadViewerStandings } from './contactStandings';

describe('loadViewerStandings', () => {
  beforeEach(() => vi.resetAllMocks());

  it('folds your, your corporation and your alliance contacts into one index', async () => {
    mocks.loadContacts.mockResolvedValue({
      cached: { data: [{ contact_id: 5, contact_type: 'corporation', standing: -10 }] },
    });
    mocks.loadOrgContacts.mockImplementation((_: number, kind: string) =>
      Promise.resolve([
        { contact_id: kind === 'corporation' ? 6 : 8, contact_type: 'alliance', standing: 5 },
      ])
    );
    mocks.resolveAffiliations.mockResolvedValue(
      new Map([[7, { character_id: 7, corporation_id: 70, alliance_id: 71 }]])
    );
    const { index, corporationId, allianceId } = await loadViewerStandings(7);
    expect({ corporationId, allianceId }).toEqual({ corporationId: 70, allianceId: 71 });
    expect(effectiveStanding(index, { corporationId: 5 })).toMatchObject({ owner: 'personal' });
    expect(effectiveStanding(index, { allianceId: 6 })).toMatchObject({ owner: 'corporation' });
    expect(effectiveStanding(index, { allianceId: 8 })).toMatchObject({ owner: 'alliance' });
    expect(mocks.loadOrgContacts).toHaveBeenCalledWith(7, 'corporation', 70);
    expect(mocks.loadOrgContacts).toHaveBeenCalledWith(7, 'alliance', 71);
  });

  it('asks for no alliance list without an alliance, and no corporation list for an NPC one', async () => {
    mocks.loadContacts.mockResolvedValue({ cached: null });
    mocks.loadOrgContacts.mockResolvedValue([]);
    mocks.resolveAffiliations.mockResolvedValue(
      new Map([[7, { character_id: 7, corporation_id: 1000167 }]])
    );
    await loadViewerStandings(7);
    expect(mocks.loadOrgContacts).not.toHaveBeenCalled();
  });

  it('is empty without a Character, asking ESI nothing', async () => {
    expect((await loadViewerStandings(null)).index.size).toBe(0);
    expect(mocks.loadContacts).not.toHaveBeenCalled();
  });

  it('is empty when every request fails', async () => {
    mocks.loadContacts.mockRejectedValue(new Error('no scope'));
    mocks.resolveAffiliations.mockRejectedValue(new Error('down'));
    expect(await loadViewerStandings(7)).toEqual({
      index: new Map(),
      corporationId: null,
      allianceId: null,
    });
    expect(mocks.loadOrgContacts).not.toHaveBeenCalled();
  });
});
