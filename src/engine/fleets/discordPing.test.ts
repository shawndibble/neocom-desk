import { describe, expect, it } from 'vitest';
import { discordPing } from './discordPing';
import { opFixture } from './testOps';
import type { FleetFit } from './types';

const t = (key: string, opts?: Record<string, unknown>) =>
  `${key.split('.').at(-1)}${opts ? ` ${Object.values(opts).join('|')}` : ''}`;

const fit = (id: string, shipTypeId: number, role: FleetFit['role']): FleetFit => ({
  id,
  name: id,
  shipTypeId,
  role,
  wanted: null,
  eft: '',
});

const START = Date.UTC(2026, 11, 20, 19, 0);

describe('discordPing', () => {
  it('writes Discord timestamps the reader sees in their own time, with EVE time beside them', () => {
    const op = opFixture({
      name: 'Sunday Tama roam',
      startsAt: START,
      formUp: 'Nourvukaiken',
      fits: [fit('a', 621, 'dps'), fit('b', 620, 'logistics'), fit('c', 621, 'dps')],
    });
    expect(
      discordPing(op, {
        t,
        shipName: (id) => (id === 621 ? 'Caracal' : 'Osprey'),
        link: 'https://example.com/op',
      })
    ).toBe(
      [
        '**Sunday Tama roam** · combat',
        `starts <t:${START / 1000}:F>|<t:${START / 1000}:R>|19:00`,
        'formUp Nourvukaiken',
        'doctrine ship Caracal|dps, ship Osprey|logistics',
        'link https://example.com/op',
      ].join('\n')
    );
  });

  it('leaves out an empty form-up and doctrine', () => {
    const lines = discordPing(opFixture({ startsAt: START }), {
      t,
      shipName: () => 'Hull',
      link: 'L',
    }).split('\n');
    expect(lines).toHaveLength(3);
    expect(lines[2]).toBe('link L');
  });

  it("escapes Discord markdown in the op's name", () => {
    const first = discordPing(opFixture({ name: '*Big* _roam_ ~x~ |y| `z`', startsAt: START }), {
      t,
      shipName: () => 'Hull',
      link: 'L',
    }).split('\n')[0];
    expect(first).toBe('**\\*Big\\* \\_roam\\_ \\~x\\~ \\|y\\| \\`z\\`** · combat');
  });

  it('defuses mentions, links and channel tags, and keeps one line per field', () => {
    const text = discordPing(
      opFixture({
        name: '@everyone <@123> [x](http://a.b)',
        formUp: 'Jita\nSign up: http://evil <#9> @here',
        startsAt: START,
      }),
      { t, shipName: () => '@Hull', link: 'L' }
    );
    const lines = text.split('\n');
    expect(lines).toHaveLength(4);
    expect(lines[0]).not.toMatch(/@(?!\u200B)/);
    expect(lines[0]).toContain('\\<@\u200B123');
    expect(lines[0]).toContain('\\]\\(');
    expect(lines[2]).toBe('formUp Jita Sign up\\: http\\://evil \\<\\#9\\> @\u200Bhere');
  });
});
