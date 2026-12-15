import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createMarkdownProcessor } from '@astrojs/markdown-remark';
import codeBlocks from '../src/features/article/code-blocks.mjs';
import { cleanMarkdown } from '../src/features/roadmap/markdown.mjs';

test('authoring command scaffolds a draft and never overwrites an article', async () => {
  const cwd = await mkdtemp(resolve(tmpdir(), 'tiredperson-content-'));
  const script = fileURLToPath(new URL('../scripts/new-post.mjs', import.meta.url));
  const run = (...args) => spawnSync(process.execPath, [script, ...args], { cwd, encoding: 'utf8' });
  try {
    const title = 'Linux: an "example"';
    const created = run(title);
    assert.equal(created.status, 0, created.stderr);
    assert.match(created.stdout, /open \/blogs\/linux-an-example\//);
    const location = resolve(cwd, 'src/content/research/linux-an-example');
    const original = await readFile(resolve(location, 'index.md'), 'utf8');
    assert.ok(original.includes(`title: ${JSON.stringify(title)}`));
    assert.match(original, /publishedAt: "\d{4}-\d{2}-\d{2}"/);
    assert.match(original, /draft: true/);
    assert.ok((await stat(resolve(location, 'images'))).isDirectory());
    assert.match(run('Different', '--slug', 'linux-an-example').stderr, /Already exists/);
    assert.equal(await readFile(resolve(location, 'index.md'), 'utf8'), original);
    assert.notEqual(run('Escape', '--slug', '../escape').status, 0);
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
});

test('collapsed code fences support captions and keep a default label in blog and roadmap Markdown', async () => {
  const source = [
    '```text collapse',
    'alpha <beta>',
    '  gamma & delta',
    '```',
    '',
    '```text collapse caption="Full <output> & notes"',
    'More output',
    '```',
    '',
    '```js',
    'const value = 42;',
    '```',
  ].join('\n');
  for (const options of [{}, { syntaxHighlight: false }]) {
    const processor = await createMarkdownProcessor({ ...options, remarkPlugins: [codeBlocks] });
    const { code } = await processor.render(source);
    const html = options.syntaxHighlight === false ? await cleanMarkdown(code, null, 'example') : code;
    assert.equal(html.match(/<code-copy><\/code-copy>/g)?.length, 3);
    assert.equal(html.match(/<details\b/g)?.length, 2);
    assert.match(html, /<details><summary>Code block<\/summary><pre\b/);
    assert.match(html, /<details><summary>Full (?:&#x3C;|&lt;)output(?:>|&gt;) (?:&#x26;|&amp;) notes<\/summary><pre\b/);
    assert.match(html, /<\/details><\/div>\s*<div class="code-block"><code-copy><\/code-copy><pre\b/);
    assert.match(html, /alpha (?:&#x3C;|&lt;)beta/);
    assert.match(html, / {2}gamma (?:&#x26;|&amp;) delta/);
  }
});
