import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import { site, base } from './site.config.mjs';

export default defineConfig({
  site,
  base,
  output: 'static',
  trailingSlash: 'ignore',
  vite: { plugins: [tailwindcss()] },
});
