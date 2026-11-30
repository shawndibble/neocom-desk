/** V7 smoke/take rig: opens the world on the emulator Vite with a virtual clock, pastes, shots. */
import type { BrowserContext, Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../../recorder';
import { openWorld } from '../world';
import { pasteText } from './D4-kit';
import { seedOrebound } from './V7-seed';
import { installDepth, installV7, makeState, seedPayee, virtualNow, type V7State } from './V7-world';

export interface Rig {
  page: Page;
  s: V7State;
  setClock: (ms: number) => Promise<void>;
  shot: (name: string) => Promise<void>;
  paste: (text: string) => Promise<void>;
}

const ALPHABET = '23456789abcdefghjkmnpqrstuvwxyz';

export async function installOrigin(context: BrowserContext, origin: string): Promise<void> {
  const host = new URL(origin).hostname;
  await context.route(`${origin}/**`, async (route) => {
    const url = new URL(route.request().url());
    const response = await route.fetch({ url: `http://localhost:5174${url.pathname}${url.search}` });
    await route.fulfill({ response });
  });
  await context.routeWebSocket((u) => u.hostname === host, () => undefined);
}

export async function installCosmetics(page: Page): Promise<void> {
  await page.addInitScript((alphabet) => {
    const style = document.createElement('style');
    style.textContent = '[data-sync-state]{visibility:hidden !important}';
    document.addEventListener('DOMContentLoaded', () => document.head.appendChild(style));
    if (navigator.clipboard) {
      const writeText = navigator.clipboard.writeText.bind(navigator.clipboard);
      navigator.clipboard.writeText = (text: string) => writeText(text.split(location.origin).join('https://neocomdesk.com'));
    }
    const swap = (node: Node) => {
      const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
      for (let current = walker.nextNode(); current; current = walker.nextNode()) {
        const text = current.nodeValue ?? '';
        if (text.includes(location.origin)) current.nodeValue = text.split(location.origin).join('https://neocomdesk.com');
      }
    };
    new MutationObserver((records) => {
      for (const record of records) {
        if (record.type === 'characterData') swap(record.target);
        else record.addedNodes.forEach((added) => swap(added));
      }
    }).observe(document, { childList: true, subtree: true, characterData: true });
    const original = crypto.getRandomValues.bind(crypto);
    (crypto as unknown as { getRandomValues: (a: ArrayBufferView) => ArrayBufferView }).getRandomValues = (array: ArrayBufferView) => {
      const forced = (window as unknown as { __forceShare?: string }).__forceShare;
      if (forced && array instanceof Uint8Array && array.length === forced.length) {
        for (let i = 0; i < forced.length; i += 1) array[i] = alphabet.indexOf(forced[i]!);
        (window as unknown as { __forceShare?: string }).__forceShare = undefined;
        return array;
      }
      return original(array);
    };
  }, ALPHABET);
}

export async function startRig(page: Page, outDir: string, startMs: number, path: string): Promise<Rig> {
  mkdirSync(outDir, { recursive: true });
  const s = makeState(startMs);
  await seedOrebound();
  await page.clock.install({ time: startMs });
  s.realStart = Date.now();
  page.on('request', (r) => { if (/corpTaxBookCall|mintFirebase|vettingCall/.test(r.url())) console.log('REQ', r.method(), r.url().slice(-40), (r.postData() ?? '').slice(0, 120)); });
  page.on('requestfailed', (r) => { if (!/images.evetech|fonts/.test(r.url())) console.log('REQFAIL', r.url().slice(0, 100), r.failure()?.errorText); });
  await hideSandboxNoise(page);
  await installCosmetics(page);
  if (process.env.V7_ORIGIN) await installOrigin(page.context(), process.env.V7_ORIGIN);
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message, (e.stack ?? '').split('\n').slice(0, 4).join(' | ')));
  page.on('console', (m) => {
    if (!/failed-precondition|Failed to load resource|Download the React|vite/.test(m.text())) console.log('CONSOLE', m.text().slice(0, 200));
  });
  await openWorld(page, path, { active: 'arden', warm: false, before: (p) => installV7(p, s),
    settings: [
      { key: 'sync.marketPricePercent', value: 90 },
      { key: 'sync.pagePricePercents', value: { contracts: 90 } },
      { key: 'miningYieldBuybackRate', value: 90 },
    ],
  });
  await installDepth(page);
  await seedPayee(page);
  await page.goto(path);
  return {
    page,
    s,
    setClock: async (ms) => {
      s.virtualStart = ms;
      s.realStart = Date.now();
      await page.clock.setSystemTime(ms);
    },
    shot: async (name) => {
      await page.waitForTimeout(6000);
      await page.screenshot({ path: `${outDir}/${name}.png` });
      console.log('SHOT', name, new Date(virtualNow(s)).toISOString());
    },
    paste: (text) => pasteText(page, text),
  };
}
