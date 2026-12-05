export interface PublicPage {
  path: string;
  title: string;
  description: string;
}

const escapeHtml = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

function replaceOnce(html: string, pattern: RegExp, value: string): string {
  if (!pattern.test(html)) throw new Error(`index.html has no match for ${pattern}`);
  return html.replace(pattern, (_, open: string, close: string) => open + value + close);
}

export function publicPageHtml(html: string, page: PublicPage): string {
  const title = escapeHtml(page.title);
  const description = escapeHtml(page.description);
  let out = replaceOnce(html, /(<title>)[^<]*(<\/title>)/, title);
  out = replaceOnce(out, /(<meta\s+name="description"\s+content=")[^"]*(")/, description);
  out = replaceOnce(out, /(<meta\s+property="og:title"\s+content=")[^"]*(")/, title);
  return replaceOnce(out, /(<meta\s+property="og:description"\s+content=")[^"]*(")/, description);
}
