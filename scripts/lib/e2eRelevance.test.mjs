import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { describe, it, expect } from 'vitest';
import { needsBookE2e, needsBookE2eOnPr, needsE2e, needsRulesTests } from './e2eRelevance.mjs';

describe('needsE2e', () => {
  it('skips e2e when every change is docs, tooling config or backend-only', () => {
    expect(
      needsE2e([
        'docs/ARCHITECTURE.md',
        'GLOSSARY.md',
        'CLAUDE.md',
        '.claude/skills/triage/SKILL.md',
        'functions/src/index.ts',
        'rules-tests/orders.test.ts',
        'firestore.rules',
        '.github/workflows/cache-warm.yml',
        '.github/CODEOWNERS',
        'src/lib/foo.test.ts',
        'src/routes/Market.test.tsx',
      ])
    ).toBe(false);
  });

  it('runs e2e as soon as one file is app code', () => {
    expect(needsE2e(['docs/a.md', 'src/routes/Market.tsx'])).toBe(true);
    expect(needsE2e(['e2e/auth.spec.ts'])).toBe(true);
    expect(needsE2e(['public/icon.svg'])).toBe(true);
    expect(needsE2e(['index.html'])).toBe(true);
    expect(needsE2e(['package-lock.json'])).toBe(true);
    expect(needsE2e(['vite.config.ts'])).toBe(true);
    expect(needsE2e(['playwright.config.ts'])).toBe(true);
    expect(needsE2e(['src/i18n/locales/en.json'])).toBe(true);
  });

  it('runs e2e when the workflow that defines e2e changes, but not for other workflows', () => {
    expect(needsE2e(['.github/workflows/ci.yml'])).toBe(true);
    expect(needsE2e(['.github/workflows/deploy.yml'])).toBe(false);
  });

  it('runs e2e for files it does not know, so a new top-level path is never skipped by accident', () => {
    expect(needsE2e(['brand-new-dir/thing.ts'])).toBe(true);
    expect(needsE2e(['scripts/e2e-shard.mjs'])).toBe(true);
  });

  it('runs e2e when it was given no files, since an empty diff means the diff failed', () => {
    expect(needsE2e([])).toBe(true);
  });

  it('is not fooled by a doc-looking name inside app code', () => {
    expect(needsE2e(['src/features/README.md'])).toBe(true);
    expect(needsE2e(['src/docs/Guide.tsx'])).toBe(true);
  });

  it('counts a file moved out of app code as app code once the diff lists the source path', () => {
    expect(needsE2e(['src/features/x/Foo.tsx', 'docs/Foo.md'])).toBe(true);
  });
});

describe('needsBookE2e', () => {
  it('runs the Corp Tax Book specs for the backend they drive', () => {
    expect(needsBookE2e(['functions/src/corpTaxBookStore.ts'])).toBe(true);
    expect(needsBookE2e(['functions/package-lock.json'])).toBe(true);
    expect(needsBookE2e(['firestore.rules'])).toBe(true);
    expect(needsBookE2e(['firebase.json'])).toBe(true);
    expect(needsBookE2e(['e2e/corpTaxBookPayments.book.spec.ts'])).toBe(true);
    expect(needsBookE2e(['src/routes/CorpMoons.tsx'])).toBe(true);
  });

  it('skips them for what the e2e shards skip, bar the backend', () => {
    expect(
      needsBookE2e([
        'docs/ARCHITECTURE.md',
        'rules-tests/orders.test.ts',
        'functions/src/corpTaxBook.test.ts',
        '.github/workflows/cache-warm.yml',
        'src/routes/Market.test.tsx',
      ])
    ).toBe(false);
  });

  it('runs them when it was given no files', () => {
    expect(needsBookE2e([])).toBe(true);
  });
});

describe('needsBookE2eOnPr', () => {
  it('runs for the backend, the harness and tax, mining or moons code', () => {
    expect(needsBookE2eOnPr(['functions/src/corpTaxBook.ts'])).toBe(true);
    expect(needsBookE2eOnPr(['firestore.rules'])).toBe(true);
    expect(needsBookE2eOnPr(['e2e/corpTaxBookNotes.book.spec.ts'])).toBe(true);
    expect(needsBookE2eOnPr(['src/features/mining/MiningTaxPage.tsx'])).toBe(true);
    expect(needsBookE2eOnPr(['src/features/corp/moons/MoonsList.tsx'])).toBe(true);
  });

  it('skips unrelated app code, which the full run covers', () => {
    expect(needsBookE2eOnPr(['src/routes/Market.tsx', 'src/features/fittings/Fit.tsx'])).toBe(
      false
    );
  });

  it('skips unit tests even under a matching path', () => {
    expect(needsBookE2eOnPr(['src/features/mining/MiningTax.test.tsx'])).toBe(false);
    expect(needsBookE2eOnPr(['functions/src/corpTaxBook.test.ts'])).toBe(false);
  });

  it('runs when the diff failed', () => {
    expect(needsBookE2eOnPr([])).toBe(true);
  });
});

describe('needsRulesTests', () => {
  it('runs for the backend, the rules, their config and what the rules tests import', () => {
    for (const file of [
      'functions/src/corpTaxBook.ts',
      'functions/package-lock.json',
      'rules-tests/communities.rules.test.ts',
      'firestore.rules',
      'firestore.indexes.json',
      'firebase.json',
      '.firebaserc',
      'package-lock.json',
      'package.json',
      'public/data/fittingSlots.json',
      'public/data/market/jumps.json',
      'src/engine/communities/delivery.ts',
      'src/engine/contracts/contractStatus.ts',
      'vitest.rules.config.ts',
      '.github/workflows/ci.yml',
    ])
      expect(needsRulesTests([file]), file).toBe(true);
  });

  it('skips app code and docs', () => {
    expect(
      needsRulesTests([
        'src/features/mining/MiningTaxPage.tsx',
        'src/engine/industry/build.ts',
        'docs/ARCHITECTURE.md',
        '.github/workflows/deploy.yml',
      ])
    ).toBe(false);
  });

  it('runs when the diff failed', () => {
    expect(needsRulesTests([])).toBe(true);
  });

  it('runs for every app file the rules tests load at run time', () => {
    const resolve = (from, spec) => {
      const base = spec.startsWith('@/') ? join('src', spec.slice(2)) : join(dirname(from), spec);
      return [`${base}.ts`, `${base}.tsx`, join(base, 'index.ts')].find(existsSync);
    };
    const loaded = new Set();
    const visit = (file) => {
      for (const [, spec] of readFileSync(file, 'utf8').matchAll(
        /^(?:import|export) (?!type )[^;]*?from '((?:\.{1,2}\/|@\/)[^']+)'/gms
      )) {
        const target = resolve(file, spec);
        if (!target || loaded.has(target) || !normalize(target).startsWith('src')) continue;
        loaded.add(target);
        visit(target);
      }
    };
    for (const name of readdirSync('rules-tests')) visit(join('rules-tests', name));
    expect(loaded.size).toBeGreaterThan(0);
    for (const file of loaded) expect(needsRulesTests([file]), file).toBe(true);
  });
});
