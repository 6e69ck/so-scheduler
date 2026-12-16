import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  output: 'static',
  integrations: [react()],
  vite: {
    plugins: [tailwindcss()],
    // Keep Astro's cookie implementation in the bundle. An external import from
    // generated output can resolve to the older CommonJS cookie used by Express.
    ssr: { noExternal: ['cookie'] },
    environments: {
      prerender: { resolve: { noExternal: ['cookie'] } },
    },
  },
});
