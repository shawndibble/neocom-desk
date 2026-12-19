export type LocaleTree = { [key: string]: string | LocaleTree };

const PLURAL_SUFFIX = /_(zero|one|two|few|many|other)$/;
const TOKEN = /\{\{[^}]+\}\}|\$t\([^)]*\)|<\/?[A-Za-z0-9]+(?:\s[^>]*)?\/?>/g;

export function flatten(tree: LocaleTree, prefix = ''): Map<string, string> {
  const out = new Map<string, string>();
  for (const [key, value] of Object.entries(tree)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'string') out.set(path, value);
    else for (const [p, v] of flatten(value, path)) out.set(p, v);
  }
  return out;
}

function tokens(text: string): string[] {
  return (text.match(TOKEN) ?? []).map((t) => t.replace(/\s+/g, ' ')).sort();
}

function pluralBase(key: string): string | null {
  return PLURAL_SUFFIX.test(key) ? key.replace(PLURAL_SUFFIX, '') : null;
}

export function pluralCategories(language: string): string[] {
  return new Intl.PluralRules(language).resolvedOptions().pluralCategories;
}

export function compareLocale(en: LocaleTree, other: LocaleTree, language: string): string[] {
  const problems: string[] = [];
  const source = flatten(en);
  const target = flatten(other);
  const categories = pluralCategories(language);

  const groups = new Map<string, string[]>();
  for (const key of source.keys()) {
    const base = pluralBase(key);
    if (base !== null) groups.set(base, [...(groups.get(base) ?? []), key]);
  }

  for (const [key, text] of source) {
    const base = pluralBase(key);
    if (base !== null && groups.get(base)!.length > 1) continue;
    const translated = target.get(key);
    if (translated === undefined) problems.push(`missing ${key}`);
    else if (translated.trim() === '') problems.push(`empty ${key}`);
    else if (tokens(translated).join('\u0000') !== tokens(text).join('\u0000'))
      problems.push(`tokens ${key}: ${tokens(text).join(' ')} -> ${tokens(translated).join(' ')}`);
  }

  for (const [base, forms] of groups) {
    if (forms.length < 2) continue;
    const allowed = new Set(forms.flatMap((form) => tokens(source.get(form)!)));
    for (const category of categories) {
      const key = `${base}_${category}`;
      const translated = target.get(key);
      if (translated === undefined) problems.push(`missing ${key}`);
      else if (translated.trim() === '') problems.push(`empty ${key}`);
      else if (tokens(translated).some((t) => !allowed.has(t)))
        problems.push(`tokens ${key}: ${tokens(translated).join(' ')}`);
    }
  }

  const known = new Set<string>();
  for (const key of source.keys()) known.add(key);
  for (const base of groups.keys()) for (const c of categories) known.add(`${base}_${c}`);
  for (const key of target.keys()) if (!known.has(key)) problems.push(`extra ${key}`);
  return problems;
}
