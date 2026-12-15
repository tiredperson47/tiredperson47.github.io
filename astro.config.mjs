import { copyFile, readFile } from 'node:fs/promises';
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import { unified } from '@astrojs/markdown-remark';
import sitemap from '@astrojs/sitemap';
import codeBlocks from './src/features/article/code-blocks.mjs';
import imageSizing from './src/features/article/image-sizing.mjs';

let outputDirectory;

export default defineConfig({
  site: 'https://tiredperson.com',
  trailingSlash: 'always',
  integrations: [
    react(),
    sitemap({
      async serialize(page) {
        const { pathname } = new URL(page.url);
        const html = await readFile(new URL(`.${pathname}index.html`, outputDirectory), 'utf8');
        // Redirects share the /blogs/ prefix with canonical articles.
        return html.includes('<meta name="robots" content="noindex') ? undefined : page;
      },
    }),
    {
      name: 'legacy-sitemap-url',
      hooks: {
        'astro:config:done': ({ config }) => { outputDirectory = config.outDir; },
        'astro:build:done': ({ dir }) => copyFile(new URL('sitemap-index.xml', dir), new URL('sitemap.xml', dir)),
      },
    },
  ],
  markdown: {
    processor: unified({ remarkPlugins: [imageSizing, codeBlocks] }),
    shikiConfig: { theme: 'github-dark' },
  },
});
