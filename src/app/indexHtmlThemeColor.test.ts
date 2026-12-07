// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import indexHtml from '/index.html?raw';

const APP_THEME = '#0d1117';
const PREVIEW_STRIPE = '#57c7f4';

function parsedHead(): HTMLHeadElement {
  return new DOMParser().parseFromString(indexHtml, 'text/html').head;
}

afterEach(() => {
  document.head.innerHTML = '';
});

describe('index.html theme-color', () => {
  it('ships the accent for link-preview scrapers, which run no scripts', () => {
    const metas = parsedHead().querySelectorAll('meta[name="theme-color"]');
    expect(metas).toHaveLength(1);
    expect(metas[0].getAttribute('content')).toBe(PREVIEW_STRIPE);
  });

  it('restores the app theme from a blocking script right after the tag', () => {
    const head = parsedHead();
    const meta = head.querySelector('meta[name="theme-color"]');
    const script = meta?.nextElementSibling;
    expect(script?.id).toBe('theme-color-boot');
    expect(script?.hasAttribute('src')).toBe(false);
    expect(script?.hasAttribute('defer')).toBe(false);
    expect(script?.hasAttribute('async')).toBe(false);

    document.head.innerHTML = `<meta name="theme-color" content="${PREVIEW_STRIPE}" />`;
    (0, eval)(script?.textContent ?? '');
    expect(document.querySelector('meta[name="theme-color"]')?.getAttribute('content')).toBe(
      APP_THEME
    );
  });
});
