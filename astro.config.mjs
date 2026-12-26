// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  output: 'static',
  site: 'https://polivaw.grisu.co',
  integrations: [sitemap({ i18n: { defaultLocale: 'en', locales: { en: 'en', es: 'es' } } })],
  trailingSlash: 'always',
  devToolbar: { enabled: false },
  vite: { assetsInclude: ['**/*.parts'], worker: { format: 'es' } },
});
