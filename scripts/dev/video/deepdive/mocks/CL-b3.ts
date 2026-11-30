/**
 * CL-B3: Halcyon Forge Industries' Corp Tax Book for the B3 tutorial clip. Reuses D13's seed, but never wipes the
 * emulator (other clips share it) and skips the SRP docs; adds one open declaration for Needs you.
 */
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import type { Page } from '@playwright/test';
import { hideSandboxNoise } from '../../recorder';
import { openWorld } from '../world';
import { installHalcyonEsi } from './D13-esi';
import { installCallables } from './D13-callables';
import { seedHalcyon } from './D13-seed';
import { CORP_ID, STRUCTURES, memberByName } from './D13-hfind';

const DAY = 86_400_000;
const HOUR = 3_600_000;
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST, OPTIONS' };

const require = createRequire(fileURLToPath(new URL('../../../../../functions/package.json', import.meta.url)));
const { getFirestore } = require('firebase-admin/firestore');

export async function seedB3(): Promise<void> {
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (input: unknown, init?: { method?: string }) => {
    if (init?.method === 'DELETE') return new Response('{}');
    return realFetch(input as string, init as RequestInit);
  }) as typeof fetch;
  process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080';
  const { initializeApp, getApps } = require('firebase-admin/app');
  if (getApps().length === 0) initializeApp({ projectId: 'demo-neocom-desk' });
  const proto = Object.getPrototypeOf(getFirestore().batch());
  const realSet = proto.set;
  proto.set = function (ref: { path: string }, data: unknown) {
    if (/\/srp/.test(ref.path)) return this;
    return realSet.call(this, ref, data);
  };
  const bookRef = getFirestore().collection('corps').doc(String(CORP_ID));
  for (const sub of await bookRef.listCollections()) {
    if (/^srp/.test(sub.id)) continue;
    const docs = await sub.listDocuments();
    for (let i = 0; i < docs.length; i += 400) {
      const batch = getFirestore().batch();
      for (const d of docs.slice(i, i + 400)) batch.delete(d);
      await batch.commit();
    }
  }
  try {
    await seedHalcyon();
  } finally {
    proto.set = realSet;
    globalThis.fetch = realFetch;
  }
  const book = getFirestore().collection('corps').doc(String(CORP_ID));
  const NOW = Date.now();
  const notices = await book.collection('lateNotices').get();
  for (const d of notices.docs) {
    if (!/^ln-/.test(d.id)) continue;
    await d.ref.update({ issuedAt: new Date(NOW - 18 * DAY).toISOString(), 'mail.lastAt': new Date(NOW - 18 * DAY).toISOString() });
  }
  await book.update({ lastSync: { at: NOW - 3 * HOUR, byCharacterId: 90_000_001, byName: 'Arden Kessil', gaps: [] } });
  const casimir = memberByName('Casimir Vael');
  const today = new Date(NOW).toISOString().slice(0, 10);
  const athanor = STRUCTURES.find((x) => x.id === 1_040_000_000_001)!;
  for (const [typeId, quantity] of [[45490, 2_500], [45491, 1_800], [45492, 3_100]] as const) {
    const row = {
      structureId: athanor.id, characterId: casimir.id, recordedCorporationId: CORP_ID, typeId, date: today, quantity,
      cachedAt: new Date(NOW - 40 * 60_000).toISOString(), solarSystemId: athanor.systemId, moonId: athanor.moonId,
    };
    await book.collection('observed').doc(`${casimir.id}_${typeId}_${today}_${athanor.id}`).set({ ...row, uid: `char:${casimir.id}` });
  }
  const wystan = memberByName('Wystan Pryce');
  const id = 'x-cl-b3-wystan';
  await getFirestore().collection('corps').doc(String(CORP_ID)).collection('declarations').doc(id).set({
    id, statementId: `ln-${wystan.id}-1`, kind: 'contract', at: new Date(Date.now() - 26 * 3_600_000).toISOString(),
    recordedBy: wystan.id, via: 'player', minerId: `solo:${wystan.id}`, uids: [`char:${wystan.id}`],
    amount: 18_400_000, note: 'Sent it as an item exchange contract to Arden, 18.4m.',
  });
}

export async function openB3(page: Page, path: string): Promise<void> {
  await seedB3();
  await hideSandboxNoise(page);
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await openWorld(page, path, {
    active: 'arden',
    warm: false,
    before: async (p) => {
      await installHalcyonEsi(p);
      await installCallables(p);
      await p.route('**/corpTaxBookCall', async (route) => {
        const request = route.request();
        if (request.method() === 'OPTIONS') return route.fallback();
        const body = (request.postDataJSON() as { data?: { action?: string; data?: { extractions?: unknown[] } } } | null)?.data;
        if (body?.action === 'syncCorpTaxBookCallable') {
          await new Promise((r) => setTimeout(r, 1200));
          await getFirestore().collection('corps').doc(String(CORP_ID)).update({ lastSync: { at: Date.now(), byCharacterId: 90_000_001, byName: 'Arden Kessil', gaps: [] } });
          return route.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify({ result: { observedChanged: 0, extractions: body.data?.extractions?.length ?? 0, donationsAdded: 0 } }) });
        }
        if (body?.action === 'editCorpTaxBookCallable') return route.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify({ result: { ok: true } }) });
        return route.fallback();
      });
      await p.addInitScript(() => {
        try { localStorage.setItem('corpTaxBook.setupChecklistDismissed:98000001', '1'); } catch { /* private mode */ }
        const swap = (node: Node) => {
          const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
          for (let c = walker.nextNode(); c; c = walker.nextNode()) {
            const text = c.nodeValue ?? '';
            if (text.includes(location.origin)) c.nodeValue = text.split(location.origin).join('https://neocomdesk.com');
          }
        };
        new MutationObserver((records) => {
          for (const r of records) {
            if (r.type === 'characterData') swap(r.target);
            else r.addedNodes.forEach((a) => swap(a));
          }
        }).observe(document, { childList: true, subtree: true, characterData: true });
      });
      let mailId = 481_220_000;
      await p.route(/esi\.evetech\.net\/.*characters\/\d+\/mail\/?(\?.*)?$/, async (route) => {
        if (route.request().method() !== 'POST') return route.fallback();
        await route.fulfill({ status: 201, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: String(mailId++) });
      });
    },
  });
}
