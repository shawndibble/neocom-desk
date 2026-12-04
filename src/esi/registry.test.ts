import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';
import { appSourceFiles } from '@/test/sourceRatchet';
import * as endpointsModule from './endpoints';
import {
  ESI_REGISTRY,
  PUBLIC,
  permissionsForEndpoints,
  requiredScopesForEndpoints,
  type EsiEndpointSpec,
} from './registry';

const wrapperNames = Object.entries(endpointsModule)
  .filter(([, value]) => typeof value === 'function')
  .map(([name]) => name)
  .sort();

const entries = Object.entries(ESI_REGISTRY) as [string, EsiEndpointSpec][];

describe('ESI_REGISTRY covers endpoints.ts exactly', () => {
  it('has one entry per exported endpoint wrapper', () => {
    expect(Object.keys(ESI_REGISTRY).sort()).toEqual(wrapperNames);
  });

  it('finds a non-trivial number of wrappers (guards the reflection above)', () => {
    expect(wrapperNames.length).toBeGreaterThan(20);
  });
});

describe('route templates', () => {
  it('are unique across the whole registry', () => {
    const routes = entries.map(([, spec]) => spec.route);
    expect(new Set(routes).size).toBe(routes.length);
  });

  it('are absolute paths whose only variables are {snake_case} placeholders', () => {
    for (const [id, spec] of entries) {
      expect(spec.route, id).toMatch(/^\/[a-z/{}_-]*$/);
      for (const placeholder of spec.route.match(/\{[^}]*\}/g) ?? []) {
        expect(placeholder, id).toMatch(/^\{[a-z]+(_[a-z]+)*\}$/);
      }
    }
  });
});

describe('scope declarations', () => {
  it('declares either a well-formed ESI scope or the explicit PUBLIC marker', () => {
    for (const [id, spec] of entries) {
      if (spec.scope === PUBLIC) continue;
      expect(spec.scope, id).toMatch(
        /^(esi-[a-z_]+\.[a-z_]+\.v\d+|esi\.[a-z_]+\.[a-z_]+:[a-z_]+)$/
      );
    }
  });
});

describe('permissionsForEndpoints', () => {
  it('names the one Permission an endpoint belongs to', () => {
    expect(permissionsForEndpoints(['getCharacterMailHeaders'])).toEqual(['mail']);
  });

  it('dedupes across endpoints sharing a Permission', () => {
    expect(permissionsForEndpoints(['getCharacterWallet', 'getCharacterWalletJournal'])).toEqual([
      'wallet',
    ]);
  });

  it('returns nothing for a Core Grant endpoint — there is no Permission to name', () => {
    expect(permissionsForEndpoints(['getCharacterSkills'])).toEqual([]);
  });

  it('returns nothing for a PUBLIC-only endpoint', () => {
    expect(permissionsForEndpoints(['postUniverseNames'])).toEqual([]);
  });

  it('names every distinct Permission across a mixed endpoint list', () => {
    expect(
      [...permissionsForEndpoints(['getCharacterMailHeaders', 'getCharacterContracts'])].sort()
    ).toEqual(['contracts', 'mail']);
  });
});

describe('requiredScopesForEndpoints', () => {
  it('names the scope an endpoint requires', () => {
    expect(requiredScopesForEndpoints(['getCharacterImplants'])).toEqual([
      ESI_REGISTRY.getCharacterImplants.scope,
    ]);
  });

  it('dedupes a scope shared across endpoints', () => {
    expect(requiredScopesForEndpoints(['getCharacterWallet', 'getCharacterWalletJournal'])).toEqual(
      [ESI_REGISTRY.getCharacterWallet.scope]
    );
  });

  it('drops PUBLIC-only endpoints', () => {
    expect(requiredScopesForEndpoints(['postUniverseNames'])).toEqual([]);
  });
});

const KEPT_UNIVERSE_ROUTES = [
  '/universe/ids',
  '/universe/names',
  '/universe/structures/{structure_id}',
  '/universe/system_jumps',
  '/universe/system_kills',
];

const RETIRED_UNIVERSE_CALL =
  /\/universe\/(?!(ids|names|structures|system_jumps|system_kills)\b)[a-z_]+/;

function functionsSourceFiles(): { path: string; source: string }[] {
  const dir = join(__dirname, '..', '..', 'functions', 'src');
  return readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((file) => /\.ts$/.test(file) && !/\.test\.ts$/.test(file))
    .map((file) => ({
      path: `functions/src/${file}`,
      source: readFileSync(join(dir, file), 'utf8'),
    }));
}

describe('static /universe routes ESI retires from compatibility date 2026-11-19', () => {
  it('registers only the /universe routes ESI keeps', () => {
    const universe = entries
      .map(([, spec]) => spec.route)
      .filter((r) => r.startsWith('/universe/'));
    expect(universe.sort()).toEqual(KEPT_UNIVERSE_ROUTES);
  });

  it('calls none of the retired routes from the app or the functions', () => {
    const callers = [...appSourceFiles(), ...functionsSourceFiles()]
      .filter((file) => RETIRED_UNIVERSE_CALL.test(file.source))
      .map((file) => file.path);
    expect(callers).toEqual([]);
  });
});
