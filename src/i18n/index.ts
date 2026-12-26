import type { Words } from '../content.config';
import { en, type Strings } from './en';
import { es } from './es';

export const LANGUAGES = ['en', 'es'] as const;
export type Language = (typeof LANGUAGES)[number];

/** The routes of a page in both languages: English at the root, Spanish under /es. */
export const languagePaths = (): { params: { lang: string | undefined } }[] => LANGUAGES.map((lang) => ({ params: { lang: lang === 'en' ? undefined : lang } }));

export const languageOf = (param: string | undefined): Language => (param === 'es' ? 'es' : 'en');

export interface Speech {
  lang: Language;
  /** the texts of the site itself */
  t: Strings;
  /** a text from a content file */
  say: (words: Words) => string;
  /** an address on this site in this language, for example `to('projects/potro')` */
  to: (path?: string) => string;
}

export function speak(lang: Language): Speech {
  return {
    lang,
    t: { en, es }[lang],
    say: (words) => (typeof words === 'string' ? words : words[lang]),
    to: (path = '') => {
      const [page, hash] = path.split('#');
      return `/${[lang === 'en' ? '' : lang, page].filter(Boolean).join('/')}${page || lang !== 'en' ? '/' : ''}${hash ? `#${hash}` : ''}`;
    },
  };
}
