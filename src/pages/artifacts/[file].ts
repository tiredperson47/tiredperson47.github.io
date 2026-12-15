import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { APIRoute } from 'astro';
import photos from '../../data/photography/gallery.json';

export function getStaticPaths() {
  return photos.map(({ url }) => {
    const file = url.split('/').at(-1)!;
    return { params: { file }, props: { path: resolve('src/assets/photography', file) } };
  });
}

export const GET: APIRoute = async ({ props }) =>
  new Response(new Uint8Array(await readFile(props.path)), {
    headers: { 'Content-Type': 'image/jpeg' },
  });
