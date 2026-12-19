import i18n from 'i18next';

export function withArticle(name: string): string {
  if (!i18n.language?.startsWith('en')) return name;
  return `${/^[aeiou]/i.test(name) ? 'an' : 'a'} ${name}`;
}
