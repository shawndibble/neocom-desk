import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { act, render, screen, within, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { mswServer } from '@/test/msw';
import '@/i18n';
import { configureEsi, ESI_BASE_URL } from '@/esi/client';
import { resetRevalidationState } from '@/esi/cache';
import { db } from '@/db';
import { seedGrant as seedGrantFor } from '@/test/seed';
import { requiredScopesForEndpoints } from '@/esi/registry';
import { ACTIVE_CHARACTER_KEY, useActiveCharacter } from '@/stores/activeCharacter';
import { beginEveLogin } from '@/app/loginFlow';
import { EventDetailModal } from './EventDetailModal';
import type { CalendarEventSummary } from '@/esi/endpoints';

vi.mock('@/app/loginFlow', () => ({ beginEveLogin: vi.fn().mockResolvedValue(undefined) }));

const CHAR_ID = 91;
const DETAIL = {
  event_id: 1,
  title: 'Fleet Op',
  date: '2026-09-01T18:00:00Z',
  duration: 60,
  importance: 1,
  owner_id: 1,
  owner_name: 'FC',
  owner_type: 'character',
  response: 'accepted',
  text: 'Bring your ship',
};
const EVENT: CalendarEventSummary = {
  event_id: 1,
  event_date: '2026-09-01T18:00:00Z',
  title: 'Fleet Op',
  importance: 1,
  event_response: 'accepted',
};

const server = mswServer();
beforeEach(async () => {
  configureEsi({ getToken: vi.fn(async () => 'tok') });
  await db.esiCache.clear();
  await db.tokens.clear();
  await db.settings.clear();
  resetRevalidationState();
  vi.mocked(beginEveLogin).mockClear();
});
afterEach(() => {
  vi.restoreAllMocks();
  configureEsi({ getToken: null });
});

describe('EventDetailModal', () => {
  it('shows the event title immediately and a loading state while the detail fetches', async () => {
    let requested = false;
    server.use(
      http.get(`${ESI_BASE_URL}/characters/${CHAR_ID}/calendar/1`, () => {
        requested = true;
        return new Promise(() => {});
      })
    );
    render(<EventDetailModal characterId={CHAR_ID} event={EVENT} onClose={() => {}} />);
    expect(screen.getByRole('dialog', { name: 'Fleet Op' })).toBeInTheDocument();
    expect(await screen.findByRole('status', { name: 'Loading' })).toBeInTheDocument();
    await vi.waitFor(() => expect(requested).toBe(true));
  });

  it('shows importance and markup-stripped text on success', async () => {
    server.use(
      http.get(`${ESI_BASE_URL}/characters/${CHAR_ID}/calendar/1`, () =>
        HttpResponse.json({
          event_id: 1,
          title: 'Fleet Op',
          date: '2026-09-01T18:00:00Z',
          duration: 60,
          importance: 1,
          owner_id: 1,
          owner_name: 'FC',
          owner_type: 'character',
          response: 'accepted',
          text: 'Bring your <b>ship</b>',
        })
      )
    );
    render(<EventDetailModal characterId={CHAR_ID} event={EVENT} onClose={() => {}} />);
    expect(await screen.findByText('Bring your ship')).toBeInTheDocument();
    expect(screen.getByText(/High/)).toBeInTheDocument();
  });

  it('shows no importance word when the event is not important', async () => {
    server.use(
      http.get(`${ESI_BASE_URL}/characters/${CHAR_ID}/calendar/1`, () =>
        HttpResponse.json({
          event_id: 1,
          title: 'Fleet Op',
          date: '2026-09-01T18:00:00Z',
          duration: 60,
          importance: 0,
          owner_id: 1,
          owner_name: 'FC',
          owner_type: 'character',
          response: 'accepted',
          text: 'Bring your <b>ship</b>',
        })
      )
    );
    render(<EventDetailModal characterId={CHAR_ID} event={EVENT} onClose={() => {}} />);
    expect(await screen.findByText('Bring your ship')).toBeInTheDocument();
    expect(screen.queryByText(/High/)).not.toBeInTheDocument();
  });

  describe('load failure', () => {
    it('shows a load failure with a Try again button when nothing is cached', async () => {
      server.use(
        http.get(`${ESI_BASE_URL}/characters/${CHAR_ID}/calendar/1`, () => HttpResponse.error())
      );
      render(<EventDetailModal characterId={CHAR_ID} event={EVENT} onClose={() => {}} />);
      expect(await screen.findByText('Could not load')).toBeInTheDocument();
      expect(screen.getByText(/You may be offline or EVE may be busy/)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    });

    it('Try again re-runs the load in place and renders the detail on success', async () => {
      let fail = true;
      server.use(
        http.get(`${ESI_BASE_URL}/characters/${CHAR_ID}/calendar/1`, () =>
          fail ? HttpResponse.error() : HttpResponse.json(DETAIL)
        )
      );
      render(<EventDetailModal characterId={CHAR_ID} event={EVENT} onClose={() => {}} />);
      const retry = await screen.findByRole('button', { name: 'Try again' });
      fail = false;
      await userEvent.setup().click(retry);

      expect(await screen.findByText('Bring your ship')).toBeInTheDocument();
      expect(screen.getByText(/High/)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Accept' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Download \.ics/i })).toBeInTheDocument();
    });

    it('a repeat failure returns to the failure state', async () => {
      let calls = 0;
      server.use(
        http.get(`${ESI_BASE_URL}/characters/${CHAR_ID}/calendar/1`, () => {
          calls += 1;
          return HttpResponse.error();
        })
      );
      render(<EventDetailModal characterId={CHAR_ID} event={EVENT} onClose={() => {}} />);
      await userEvent.setup().click(await screen.findByRole('button', { name: 'Try again' }));

      await vi.waitFor(() => expect(calls).toBeGreaterThanOrEqual(2));
      expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
      expect(screen.getByText('Could not load')).toBeInTheDocument();
    });

    it('a load that throws ends in the failure state, not an endless spinner', async () => {
      vi.spyOn(db.esiCache, 'get').mockRejectedValue(new Error('IDB closed'));
      server.use(
        http.get(`${ESI_BASE_URL}/characters/${CHAR_ID}/calendar/1`, () => HttpResponse.error())
      );
      render(<EventDetailModal characterId={CHAR_ID} event={EVENT} onClose={() => {}} />);
      expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
      expect(screen.queryByRole('status', { name: 'Loading' })).not.toBeInTheDocument();
    });

    it('an auth failure with nothing cached shows the re-login banner, not Try again', async () => {
      server.use(
        http.get(`${ESI_BASE_URL}/characters/${CHAR_ID}/calendar/1`, () =>
          HttpResponse.json({ error: 'missing scope' }, { status: 403 })
        )
      );
      render(<EventDetailModal characterId={CHAR_ID} event={EVENT} onClose={() => {}} />);
      expect(await screen.findByText('This character: grant Calendar')).toBeInTheDocument();
      const login = screen.getByRole('button', { name: 'Grant in EVE' });
      expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
      await userEvent.setup().click(login);
      expect(beginEveLogin).toHaveBeenCalledTimes(1);
      expect(beginEveLogin).toHaveBeenCalledWith(expect.objectContaining({ characterId: CHAR_ID }));
    });

    it('an auth failure with stale cached detail renders that detail normally', async () => {
      await db.esiCache.put({
        characterId: CHAR_ID,
        key: 'calendar:1',
        value: DETAIL,
        fetchedAt: 3,
      });
      server.use(
        http.get(`${ESI_BASE_URL}/characters/${CHAR_ID}/calendar/1`, () =>
          HttpResponse.json({ error: 'missing scope' }, { status: 403 })
        )
      );
      render(<EventDetailModal characterId={CHAR_ID} event={EVENT} onClose={() => {}} />);
      expect(await screen.findByText('Bring your ship')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Grant in EVE' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Log in' })).not.toBeInTheDocument();
      expect(screen.getByText('Showing cached data')).toBeInTheDocument();
    });
  });

  describe('RSVP', () => {
    function serveDetail(response: string) {
      server.use(
        http.get(`${ESI_BASE_URL}/characters/${CHAR_ID}/calendar/1`, () =>
          HttpResponse.json({
            event_id: 1,
            title: 'Fleet Op',
            date: '2026-09-01T18:00:00Z',
            duration: 60,
            importance: 1,
            owner_id: 1,
            owner_name: 'FC',
            owner_type: 'character',
            response,
            text: 'Bring your ship',
          })
        )
      );
    }

    async function seedGrant(scopes: readonly string[]) {
      await seedGrantFor(CHAR_ID, scopes, { expiresAt: Date.now() + 3_600_000 });
      await useActiveCharacter.getState().hydrate();
    }

    it('offers the grant note when the stored grant lacks the RSVP Permission', async () => {
      serveDetail('not_responded');
      await db.settings.put({ key: ACTIVE_CHARACTER_KEY, value: CHAR_ID });
      await seedGrant(['esi-calendar.read_calendar_events.v1']);
      render(<EventDetailModal characterId={CHAR_ID} event={EVENT} onClose={() => {}} />);
      expect(await screen.findByText('This character: grant Calendar RSVP')).toBeInTheDocument();
      expect(screen.getByText('Permission to respond to events')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Grant in EVE' })).toBeInTheDocument();
    });

    describe('answering as a named owner', () => {
      const OWNER_ID = 92;
      function serveOwnerDetail() {
        server.use(
          http.get(`${ESI_BASE_URL}/characters/${OWNER_ID}/calendar/1`, () =>
            HttpResponse.json({ ...DETAIL, response: 'not_responded' })
          )
        );
      }

      it('says who answers and PUTs with the owner, never the active Character', async () => {
        serveOwnerDetail();
        await seedGrantFor(OWNER_ID, requiredScopesForEndpoints(['putCharacterCalendarResponse']), {
          expiresAt: Date.now() + 3_600_000,
        });
        await db.settings.put({ key: ACTIVE_CHARACTER_KEY, value: CHAR_ID });
        await useActiveCharacter.getState().hydrate();
        const puts: string[] = [];
        server.use(
          http.put(/\/characters\/(\d+)\/calendar\/1\/$/, ({ request }) => {
            puts.push(new URL(request.url).pathname);
            return new HttpResponse(null, { status: 204 });
          })
        );
        render(
          <EventDetailModal
            characterId={OWNER_ID}
            ownerName="Second Pilot"
            event={EVENT}
            onClose={() => {}}
          />
        );
        expect(await screen.findByText('Answering as Second Pilot')).toBeInTheDocument();
        await userEvent.setup().click(await screen.findByRole('button', { name: 'Accept' }));
        await vi.waitFor(() => expect(puts).toEqual([`/characters/${OWNER_ID}/calendar/1/`]));
      });

      it('disables the buttons when the owner lacks the RSVP Permission', async () => {
        serveOwnerDetail();
        await seedGrantFor(OWNER_ID, ['esi-calendar.read_calendar_events.v1'], {
          expiresAt: Date.now() + 3_600_000,
        });
        render(
          <EventDetailModal
            characterId={OWNER_ID}
            ownerName="Second Pilot"
            event={EVENT}
            onClose={() => {}}
          />
        );
        const accept = await screen.findByRole('button', { name: 'Accept' });
        await vi.waitFor(() => expect(accept).toHaveAttribute('aria-disabled', 'true'));
        expect(await screen.findByText(/^Second Pilot: grant/)).toBeInTheDocument();
      });
    });

    it('shows no grant note when the RSVP Permission is held', async () => {
      serveDetail('not_responded');
      await db.settings.put({ key: ACTIVE_CHARACTER_KEY, value: CHAR_ID });
      await seedGrant(requiredScopesForEndpoints(['putCharacterCalendarResponse']));
      render(<EventDetailModal characterId={CHAR_ID} event={EVENT} onClose={() => {}} />);
      await screen.findByRole('button', { name: 'Accept' });
      expect(screen.queryByText('Permission to respond to events')).not.toBeInTheDocument();
    });

    it('PUTs the response and disables the buttons while saving', async () => {
      serveDetail('not_responded');
      let resolvePut!: () => void;
      server.use(
        http.put(
          `${ESI_BASE_URL}/characters/${CHAR_ID}/calendar/1/`,
          () =>
            new Promise((resolve) => {
              resolvePut = () => resolve(new HttpResponse(null, { status: 204 }));
            })
        )
      );
      render(<EventDetailModal characterId={CHAR_ID} event={EVENT} onClose={() => {}} />);

      const acceptButton = await screen.findByRole('button', { name: 'Accept' });
      const user = userEvent.setup();
      await user.click(acceptButton);

      expect(acceptButton).toHaveAttribute('aria-disabled', 'true');
      expect(screen.getByRole('button', { name: 'Decline' })).toHaveAttribute(
        'aria-disabled',
        'true'
      );
      expect(screen.getByRole('button', { name: 'Tentative' })).toHaveAttribute(
        'aria-disabled',
        'true'
      );

      resolvePut();
      await vi.waitFor(() => expect(acceptButton).not.toHaveAttribute('aria-disabled'));
    });

    it('does not throw when the write fails, and shows a failure message', async () => {
      serveDetail('not_responded');
      server.use(
        http.put(`${ESI_BASE_URL}/characters/${CHAR_ID}/calendar/1/`, () =>
          HttpResponse.json({ error: 'missing scope' }, { status: 403 })
        )
      );
      render(<EventDetailModal characterId={CHAR_ID} event={EVENT} onClose={() => {}} />);

      const declineButton = await screen.findByRole('button', { name: 'Decline' });
      await userEvent.setup().click(declineButton);

      await vi.waitFor(() => expect(declineButton).not.toHaveAttribute('aria-disabled'));
      expect(await screen.findByText(/couldn't save your response/i)).toBeInTheDocument();
    });

    it('says offline, not a generic failure, when the write never reached ESI', async () => {
      serveDetail('not_responded');
      server.use(
        http.put(`${ESI_BASE_URL}/characters/${CHAR_ID}/calendar/1/`, () => HttpResponse.error())
      );
      render(<EventDetailModal characterId={CHAR_ID} event={EVENT} onClose={() => {}} />);

      await userEvent.setup().click(await screen.findByRole('button', { name: 'Decline' }));

      expect(await screen.findByText(/you're offline — your response wasn't saved/i)).toBeVisible();
      expect(screen.queryByText(/couldn't save your response/i)).not.toBeInTheDocument();
    });

    it('disables the RSVP buttons while offline, with the reason in a tooltip', async () => {
      serveDetail('not_responded');
      let puts = 0;
      server.use(
        http.put(`${ESI_BASE_URL}/characters/${CHAR_ID}/calendar/1/`, () => {
          puts += 1;
          return new HttpResponse(null, { status: 204 });
        })
      );
      render(<EventDetailModal characterId={CHAR_ID} event={EVENT} onClose={() => {}} />);
      await screen.findByRole('button', { name: 'Accept' });

      Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false });
      act(() => {
        window.dispatchEvent(new Event('offline'));
      });
      try {
        const user = userEvent.setup();
        const accept = screen.getByRole('button', { name: 'Accept' });
        expect(accept).toHaveAttribute('aria-disabled', 'true');
        fireEvent.pointerMove(accept);
        expect(await screen.findByRole('tooltip')).toHaveTextContent('Needs a connection');
        await user.click(accept);
        expect(puts).toBe(0);
      } finally {
        Reflect.deleteProperty(navigator, 'onLine');
      }
    });

    it('marks the current response with aria-pressed, not color alone', async () => {
      serveDetail('tentative');
      render(<EventDetailModal characterId={CHAR_ID} event={EVENT} onClose={() => {}} />);

      const tentativeButton = await screen.findByRole('button', { name: 'Tentative' });
      expect(tentativeButton).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByRole('button', { name: 'Accept' })).toHaveAttribute(
        'aria-pressed',
        'false'
      );
      expect(screen.queryByText('Tentative', { selector: 'p' })).not.toBeInTheDocument();
    });

    it('shows a status badge only while no response has been picked yet', async () => {
      serveDetail('not_responded');
      render(<EventDetailModal characterId={CHAR_ID} event={EVENT} onClose={() => {}} />);

      expect(await screen.findByText('Not responded', { selector: 'p' })).toBeInTheDocument();
    });
  });

  it('names the RSVP buttons as one group', async () => {
    server.use(
      http.get(`${ESI_BASE_URL}/characters/${CHAR_ID}/calendar/1`, () => HttpResponse.json(DETAIL))
    );
    render(<EventDetailModal characterId={CHAR_ID} event={EVENT} onClose={() => {}} />);
    const group = await screen.findByRole('group', { name: 'Your response' });
    expect(within(group).getAllByRole('button')).toHaveLength(3);
  });
});
