import { readFile, readdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import type { APIRoute, GetStaticPaths } from 'astro';
import { getArticles } from '../../../lib/content';

const mediaTypes: Record<string, string> = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif',
  webp: 'image/webp', svg: 'image/svg+xml',
};

export const getStaticPaths: GetStaticPaths = async () => {
  const paths = await Promise.all((await getArticles()).map(async ({ data, filePath, body }) => {
    if (data.legacyId === undefined || !filePath) return [];
    const legacyId = String(data.legacyId);
    const directory = resolve(dirname(filePath), 'images');
    const files = await readdir(directory).catch((error) => {
      if (error.code !== 'ENOENT') throw error;
      return [];
    });
    const images = files.flatMap((file) => {
      const type = mediaTypes[file.split('.').at(-1)?.toLowerCase() ?? ''];
      return type ? [{ params: { legacyId, file }, props: { path: resolve(directory, file), type } }] : [];
    });
    const legacySource = body?.replace(/(\]\()\.\/images\//g, `$1/blogs/${legacyId}/`);
    return data.legacyFilename ? [
      ...images,
      { params: { legacyId, file: data.legacyFilename }, props: { body: legacySource, type: 'text/markdown; charset=utf-8' } },
    ] : images;
  }));
  return paths.flat();
};

export const GET: APIRoute = async ({ props }) => {
  const body = props.path ? new Uint8Array(await readFile(props.path)) : props.body;
  return new Response(body, { headers: { 'Content-Type': props.type } });
};
