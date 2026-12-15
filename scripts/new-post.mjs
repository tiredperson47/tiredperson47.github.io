import { mkdir, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';

try {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: { slug: { type: 'string' } },
  });
  const [title] = positionals;
  if (positionals.length !== 1 || !title?.trim()) {
    throw new Error('Usage: npm run new:post -- "Article title" [--slug article-slug]');
  }
  const slug = values.slug ?? title.normalize('NFKD').replace(/\p{Mark}/gu, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new Error('Use a lowercase, hyphen-separated slug.');
  const base = resolve('src', 'content', 'research');
  const folder = resolve(base, slug);
  await mkdir(base, { recursive: true });
  try {
    await mkdir(folder);
  } catch (error) {
    if (error.code === 'EEXIST') throw new Error(`Already exists: ${folder}`);
    throw error;
  }
  try {
    await mkdir(resolve(folder, 'images'));
    const date = new Intl.DateTimeFormat('sv-SE', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    const frontmatter = [
      '---',
      `title: ${JSON.stringify(title.trim())}`,
      `slug: ${slug}`,
      'description: ""',
      `publishedAt: "${date}"`,
      'category: security-research',
      'tags: []',
      'featured: false',
      'draft: true',
      '---',
      '',
      '## Introduction',
      '',
    ];
    await writeFile(resolve(folder, 'index.md'), frontmatter.join('\n'), { flag: 'wx' });
  } catch (error) {
    await rm(folder, { recursive: true, force: true });
    throw error;
  }
  console.log(`Created src/content/research/${slug}/index.md`);
  console.log(`Run npm run dev and open /blogs/${slug}/ to preview. Set draft: false when it is ready to publish.`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
