import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetShortOpLinks, shortOpLink } from './shortOpLink';

const fetchMock = vi.fn();
const OP = 'ffcd4389-1e94-41f3-b706-b7422e8be487';
const linkOp = { id: OP, audience: { kind: 'link' as const, id: null, name: '' } };

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockReset();
  resetShortOpLinks();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('shortOpLink', () => {
  it('asks the short link service for the op and returns the short link', async () => {
    fetchMock.mockResolvedValue({ ok: true, json: () => Promise.resolve({ id: 'k7m3pq' }) });
    const url = await shortOpLink(linkOp);
    expect(JSON.parse(fetchMock.mock.calls[0]![1].body)).toEqual({ fleetOp: OP });
    expect(url.endsWith('/s/k7m3pq')).toBe(true);
  });

  it('asks once per op and remembers the answer', async () => {
    fetchMock.mockResolvedValue({ ok: true, json: () => Promise.resolve({ id: 'k7m3pq' }) });
    await Promise.all([shortOpLink(linkOp), shortOpLink(linkOp)]);
    await shortOpLink(linkOp);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('falls back to the long share link when the service fails, and asks again next time', async () => {
    fetchMock.mockRejectedValueOnce(new Error('offline'));
    const url = await shortOpLink(linkOp);
    expect(url.endsWith(`/share/fleet/${OP}`)).toBe(true);
    fetchMock.mockResolvedValue({ ok: true, json: () => Promise.resolve({ id: 'k7m3pq' }) });
    expect((await shortOpLink(linkOp)).endsWith('/s/k7m3pq')).toBe(true);
  });

  it('leaves an op that needs a login on its own page, with no request', async () => {
    const url = await shortOpLink({
      id: OP,
      audience: { kind: 'corp' as const, id: '98000001', name: 'Halcyon Forge Industries' },
    });
    expect(url.endsWith(`/fleets/${OP}`)).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
