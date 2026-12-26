/**
 * The licences our repositories use, in one place: what each one lets people do, in plain words. A project names one of them in
 * its project.yaml, and `pnpm licences` compares that with the LICENSE and NOTICE of the repository itself.
 */
export interface Licence {
  name: string;
  link?: string;
  /** words that its text starts with: how `pnpm licences` recognises the file */
  starts: string;
  en: string;
  es: string;
}

export const LICENCES = {
  'CERN-OHL-P-2.0': {
    name: 'CERN Open Hardware Licence v2, permissive',
    link: 'https://cern.ch/cern-ohl',
    starts: 'CERN Open Hardware Licence Version 2 - Permissive',
    en: 'Build it, change it, sell it. Keep the credit.',
    es: 'Constrúyelo, cámbialo, véndelo. Conserva el crédito.',
  },
  MIT: {
    name: 'MIT',
    link: 'https://opensource.org/license/mit',
    starts: 'MIT License',
    en: 'Use it, change it, sell it. The licence text stays with the code.',
    es: 'Úsalo, cámbialo, véndelo. El texto de la licencia se queda con el código.',
  },
  'Apache-2.0': {
    name: 'Apache 2.0',
    link: 'https://www.apache.org/licenses/LICENSE-2.0',
    starts: 'Apache License',
    en: 'Use it, change it, sell it. Keep the notices and say what you changed.',
    es: 'Úsalo, cámbialo, véndelo. Conserva los avisos y di qué cambiaste.',
  },
  mixed: {
    name: 'LICENSES.md',
    starts: '',
    en: 'Other people’s work is in it, so its parts have different licences. The repository says which part is whose, and what you may sell.',
    es: 'Contiene trabajo de otras personas, así que sus partes tienen licencias distintas. El repositorio dice qué es de quién y qué se puede vender.',
  },
} as const satisfies Record<string, Licence>;

export type LicenceId = keyof typeof LICENCES;
export const LICENCE_IDS = Object.keys(LICENCES) as [LicenceId, ...LicenceId[]];
