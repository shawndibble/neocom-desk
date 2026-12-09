const KNOWN_HOSTS: ReadonlySet<string> = new Set([
  'zkillboard.com',
  'evewho.com',
  'mutamarket.com',
  'dotlan.net',
  'everef.net',
  'evetycoon.com',
  'fuzzwork.co.uk',
  'janice.e-351.com',
  'eveuniversity.org',
  'discord.gg',
  'discord.com',
  'github.com',
  'youtube.com',
  'youtu.be',
  'eveonline.com',
  'ccpgames.com',
]);

export function knownHostOf(href: string): string {
  try {
    const host = new URL(href, 'https://neocomdesk.com').hostname.replace(
      /^(www|wiki|developers)\./,
      ''
    );
    return KNOWN_HOSTS.has(host) ? host : 'other';
  } catch {
    return 'other';
  }
}
