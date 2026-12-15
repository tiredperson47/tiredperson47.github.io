import { mkdir, open, readFile, unlink, writeFile, rename } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import yaml from 'js-yaml';
import { readMilestones, routeId, statuses, types } from '../src/data/roadmap/registry.mjs';

const root = resolve('src/content/roadmap');
const file = resolve(root, 'milestones.yaml');
const lockPath = file + '.lock';
let lock;
let temporary;
let newDetails;
try {
  const { positionals, values } = parseArgs({ allowPositionals: true, options: {
    details: { type: 'boolean' }, id: { type: 'string' }, type: { type: 'string' }, status: { type: 'string' },
  } });
  const title = positionals[0]?.trim();
  if (!title || positionals.length !== 1) throw new Error('Usage: npm run new:milestone -- "Milestone title" [--details] [--id my-id] [--type project] [--status planned]');
  const id = values.id ?? title.normalize('NFKD').replace(/\p{Mark}/gu, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  if (!routeId.test(id)) throw new Error('Use a lowercase, hyphen-separated milestone identifier.');
  if (values.type && !types.includes(values.type)) throw new Error('Unknown milestone type: ' + values.type);
  if (values.status && !statuses.includes(values.status)) throw new Error('Unknown milestone status: ' + values.status);
  lock = await open(lockPath, 'wx').catch((error) => {
    if (error.code === 'EEXIST') throw new Error('Another milestone edit is in progress. Retry when it finishes.');
    throw error;
  });
  const previous = await readFile(file, 'utf8');
  if (readMilestones(previous).ids.has(id)) throw new Error('A milestone already uses "' + id + '".');
  const details = values.details ? 'details/' + id + '.md' : undefined;
  const entry = {
    id, title, type: values.type ?? 'milestone', ...(values.status ? { status: values.status } : {}),
    categories: [], description: '', ...(details ? { details } : {}), draft: true,
  };
  const proposed = (previous.trim() === '[]' ? '' : previous.trimEnd() + '\n\n') + yaml.dump([entry], { lineWidth: -1 });
  readMilestones(proposed);
  if (details) {
    await mkdir(resolve(root, 'details'), { recursive: true });
    const path = resolve(root, details);
    await writeFile(path, '## Background\n\n## Outcomes\n', { flag: 'wx' });
    newDetails = path;
  }
  temporary = file + '.' + randomUUID() + '.tmp';
  await writeFile(temporary, proposed, { flag: 'wx' });
  await rename(temporary, file);
  temporary = undefined;
  newDetails = undefined;
  console.log('Added ' + id + ' to src/content/roadmap/milestones.yaml' + (details ? ' with ' + details : '') + '.');
  console.log('Add categories and verified dates in the entry. Add connections in relationships.yaml.');
  console.log('Run npm run dev and open /roadmap/?node=' + id + ' to preview. Set status and remove draft: true when ready.');
} catch (error) {
  if (newDetails) await unlink(newDetails);
  if (temporary) await unlink(temporary).catch(() => {});
  console.error(error.message);
  process.exitCode = 1;
} finally {
  if (lock) {
    await lock.close();
    await unlink(lockPath);
  }
}
