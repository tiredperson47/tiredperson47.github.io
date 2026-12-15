import { getImage } from 'astro:assets';
import { createMarkdownProcessor } from '@astrojs/markdown-remark';
import type { ImageMetadata } from 'astro';
import { posix, resolve, sep } from 'node:path';
import { stat } from 'node:fs/promises';
import { detailSources, type Milestone } from '../data/roadmap';
import { cleanMarkdown } from '../features/roadmap/markdown.mjs';
import codeBlocks from '../features/article/code-blocks.mjs';

const base = '../content/roadmap/';
const images = import.meta.glob<ImageMetadata>('../content/roadmap/details/**/*.{jpg,jpeg,png,webp,avif,gif,JPG,PNG}', {
  eager: true, import: 'default',
});
let processor: ReturnType<typeof createMarkdownProcessor> | undefined;

export async function roadmapMarkdown(milestone: Milestone, detail = false) {
  const name = detail ? milestone.details : 'milestones.yaml';
  if (!name) return '';
  const source = detail ? detailSources['../' + base + name] : milestone.description;
  if (!source) return '';
  const markdown = await (processor ??= createMarkdownProcessor({ syntaxHighlight: false, remarkPlugins: [codeBlocks] }));
  const { code } = await markdown.render(source);
  return cleanMarkdown(code, async (raw: string) => {
    const context = name + ' [' + milestone.id + ']';
    if (/^https?:\/\//i.test(raw)) return { src: raw };
    if (raw.startsWith('/') && !/^[\/\\]{2}/.test(raw)) {
      const directory = resolve('public');
      const path = resolve(directory, '.' + decodeURI(new URL(raw, 'https://local.invalid').pathname));
      if (path.startsWith(directory + sep) && (await stat(path).catch(() => null))?.isFile()) return { src: raw };
      throw new Error(context + ': public image not found "' + raw + '".');
    }
    const relative = posix.normalize(posix.join(posix.dirname(name), decodeURI(raw)));
    const asset = images[base + relative];
    if (!asset) throw new Error(context + ': unknown image "' + raw + '". Use a relative image inside details/.');
    const image = await getImage({ src: asset, width: Math.min(1200, asset.width), format: 'webp' });
    return { src: image.src, width: image.attributes.width, height: image.attributes.height };
  }, milestone.id + (detail ? '-detail' : ''));
}
