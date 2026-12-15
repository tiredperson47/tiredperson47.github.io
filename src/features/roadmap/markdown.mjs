import { parseFragment, serialize } from 'parse5';

const elements = new Set('p h1 h2 h3 h4 h5 h6 strong em b i del ul ol li a blockquote pre code table thead tbody tr th td img hr br span div details summary code-copy'.split(' '));

export async function cleanMarkdown(markup, resolveImage, id) {
  const tree = parseFragment(markup);
  const prefix = 'milestone-' + id + '-';
  async function visit(parent) {
    const kept = [];
    for (const node of parent.childNodes ?? []) {
      if (node.nodeName === '#text') {
        kept.push(node);
        continue;
      }
      if (!elements.has(node.tagName)) continue;
      if (/^h[1-6]$/.test(node.tagName)) {
        node.tagName = node.nodeName = 'h' + Math.min(6, Number(node.tagName[1]) + 2);
      }
      const attrs = Object.fromEntries(node.attrs.map(({ name, value }) => [name, value]));
      const safe = [];
      if (attrs.id && /^[\w-]+$/.test(attrs.id)) safe.push({ name: 'id', value: prefix + attrs.id });
      if (node.tagName === 'div' && attrs.class === 'code-block') safe.push({ name: 'class', value: 'code-block' });
      if (node.tagName === 'a' && attrs.href) {
        const href = attrs.href.trim();
        if (href.startsWith('#')) safe.push({ name: 'href', value: '#' + prefix + href.slice(1) });
        else if ((href.startsWith('/') && !/^[\/\\]{2}/.test(href)) || /^(https?:\/\/|mailto:)/i.test(href)) {
          safe.push({ name: 'href', value: href });
        }
      }
      if (node.tagName === 'img') {
        if (!attrs.src) continue;
        const asset = await resolveImage(attrs.src);
        safe.push(...Object.entries({ ...asset, alt: attrs.alt ?? '', loading: 'lazy', decoding: 'async' })
          .map(([name, value]) => ({ name, value: String(value) })));
      }
      node.attrs = safe;
      await visit(node);
      kept.push(node);
    }
    parent.childNodes = kept;
  }
  await visit(tree);
  return serialize(tree);
}
