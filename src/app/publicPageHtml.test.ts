import { describe, it, expect } from 'vitest';
import indexHtml from '/index.html?raw';
import { publicPageHtml } from './publicPageHtml';

const page = { path: 'share/map', title: 'Map & more — App', description: 'A "free" map' };

describe('publicPageHtml', () => {
  it('gives the page its own title and description, escaped', () => {
    const html = publicPageHtml(indexHtml, page);
    expect(html).toContain('<title>Map &amp; more — App</title>');
    expect(html).toMatch(/name="description"\s+content="A &quot;free&quot; map"/);
    expect(html).toContain('property="og:title" content="Map &amp; more — App"');
    expect(html).toMatch(/property="og:description"\s+content="A &quot;free&quot; map"/);
    expect(html).not.toContain('content="Free EVE Online companion app');
  });

  it('fails the build when index.html loses a tag it replaces', () => {
    expect(() => publicPageHtml('<html></html>', page)).toThrow(/no match/);
  });
});
