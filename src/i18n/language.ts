import i18n from 'i18next';
import { readLocal, removeLocal, writeLocal } from '@/lib/safeLocalStorage';
import { DEFAULT_LANGUAGE, resolveLanguage, type LanguageCode } from './languages';

let latestRequest = 0;

export const LANGUAGE_STORAGE_KEY = 'neocom.language';

type Bundle = { default: Record<string, unknown> };

const bundles = import.meta.glob<Bundle>(['./locales/*.json', '!./locales/en.json']);

export function savedLanguage(): string | null {
  return readLocal(LANGUAGE_STORAGE_KEY);
}

export function detectLanguage(): LanguageCode {
  const browser = typeof navigator === 'undefined' ? [] : navigator.languages;
  return resolveLanguage(savedLanguage(), browser);
}

export function hasTranslations(code: LanguageCode): boolean {
  return code === DEFAULT_LANGUAGE || `./locales/${code}.json` in bundles;
}

async function loadBundle(code: LanguageCode): Promise<boolean> {
  if (code === DEFAULT_LANGUAGE || i18n.hasResourceBundle(code, 'translation')) return true;
  const load = bundles[`./locales/${code}.json`];
  if (!load) return false;
  try {
    i18n.addResourceBundle(code, 'translation', (await load()).default, true, true);
    return true;
  } catch {
    return false;
  }
}

async function apply(code: LanguageCode): Promise<void> {
  const target = (await loadBundle(code)) ? code : DEFAULT_LANGUAGE;
  await i18n.changeLanguage(target);
  document.documentElement.lang = target;
}

export function initLanguage(): Promise<void> {
  return apply(detectLanguage());
}

export async function chooseLanguage(code: LanguageCode | 'auto'): Promise<void> {
  if (code === 'auto') removeLocal(LANGUAGE_STORAGE_KEY);
  else writeLocal(LANGUAGE_STORAGE_KEY, code);
  const request = ++latestRequest;
  const target = code === 'auto' ? detectLanguage() : code;
  const loaded = (await loadBundle(target)) ? target : DEFAULT_LANGUAGE;
  if (request !== latestRequest) return;
  await i18n.changeLanguage(loaded);
  document.documentElement.lang = loaded;
}
