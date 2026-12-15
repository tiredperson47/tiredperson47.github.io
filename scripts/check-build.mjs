import { readdir, readFile, stat } from 'node:fs/promises';
import { relative, resolve, sep } from 'node:path';
import { parse } from 'parse5';

const directory = resolve(process.argv[2] ?? 'dist');
const site = new URL('https://tiredperson.com');
const documents = new Map();
const failures = [];

function pageUrl(file) {
  const key = relative(directory, file).split(sep).join('/');
  return new URL('/' + key.replace(/(^|\/)index\.html$/, '$1'), site);
}

for (const file of await readdir(directory, { recursive: true, withFileTypes: true })) {
  if (!file.isFile() || !file.name.endsWith('.html')) continue;
  const filename = resolve(file.parentPath, file.name);
  const url = pageUrl(filename);
  const document = parse(await readFile(filename, 'utf8'));
  const ids = new Set();
  const targets = [];
  let primaryHeadings = 0;
  let canonical;
  let noindex = false;
  function visit(node) {
    const attrs = Object.fromEntries((node.attrs ?? []).map(({ name, value }) => [name, value]));
    if (attrs.id) {
      if (ids.has(attrs.id)) failures.push(`${url.pathname}: duplicate ID ${attrs.id}`);
      ids.add(attrs.id);
    }
    if (node.tagName === 'h1') primaryHeadings += 1;
    if (node.tagName === 'link' && attrs.rel === 'canonical') canonical = attrs.href;
    if (node.tagName === 'meta' && attrs.name === 'robots') noindex = attrs.content.includes('noindex');
    if (node.tagName === 'a' || node.tagName === 'link') targets.push(attrs.href);
    if (['img', 'script', 'source', 'iframe'].includes(node.tagName)) targets.push(attrs.src);
    for (const child of node.childNodes ?? []) visit(child);
  }
  visit(document);
  if (primaryHeadings !== 1) failures.push(`${url.pathname}: expected one H1, found ${primaryHeadings}`);
  if (!canonical?.startsWith(site.origin + '/')) failures.push(`${url.pathname}: missing site canonical`);
  else if (!noindex && canonical !== url.href) failures.push(`${url.pathname}: canonical mismatch: ${canonical}`);
  documents.set(url.pathname, { url, ids, targets, noindex, canonical });
}
if (!documents.has('/')) failures.push('Missing home page.');

const existingAssets = new Map();
async function exists(pathname) {
  if (!existingAssets.has(pathname)) {
    const file = resolve(directory, '.' + decodeURIComponent(pathname));
    existingAssets.set(pathname, file.startsWith(directory + sep) &&
      (await stat(file).catch((error) => {
        if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return undefined;
        throw error;
      }))?.isFile());
  }
  return existingAssets.get(pathname);
}

for (const { url, targets } of documents.values()) {
  for (const target of targets.filter(Boolean)) {
    const destination = new URL(target, url);
    if (destination.origin !== site.origin) continue;
    const clean = destination.pathname.replace(/\/index\.html$/, '/');
    const page = documents.get(clean) ?? documents.get(clean + '/');
    if (!page && !await exists(destination.pathname)) {
      failures.push(`${url.pathname}: missing local URL ${target}`);
    }
    if (page && destination.hash && !destination.hash.startsWith('#/')) {
      const id = decodeURIComponent(destination.hash.slice(1));
      const redirected = page.noindex && page.canonical
        ? documents.get(new URL(page.canonical).pathname) ?? page
        : page;
      if (!redirected.ids.has(id)) failures.push(`${url.pathname}: missing anchor ${target}`);
    }
  }
}

const sitemapFiles = (await readdir(directory)).filter((file) => /^sitemap-\d+\.xml$/.test(file));
const indexed = new Set();
for (const file of sitemapFiles) {
  const sitemap = await readFile(resolve(directory, file), 'utf8');
  for (const [, entry] of sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)) indexed.add(entry);
}
for (const { url, noindex } of documents.values()) {
  if (indexed.has(url.href) === noindex) failures.push(`${url.pathname}: unexpected sitemap membership`);
}
if (failures.length) {
  for (const failure of new Set(failures)) console.error(failure);
  process.exitCode = 1;
} else {
  console.log(`Verified internal URLs, anchors, canonicals, and sitemap entries across ${documents.size} static pages.`);
}
