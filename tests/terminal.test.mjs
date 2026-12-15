import { test } from 'node:test';
import assert from 'node:assert/strict';
import { commandCompletions, runCommand } from '../src/features/terminal/commands.mjs';

const posts = [
  { title: 'Linux internals', slug: 'elf-loading', href: '/blogs/elf-loading/', description: 'ELF notes', category: 'notes', tags: ['linux', 'elf'], legacyId: 0 },
  { title: 'Linux application examples', slug: 'tools', href: '/blogs/tools/', description: 'Tooling', category: 'notes', tags: ['linux-tools'] },
];

test('ls lists all articles and delegates tag filtering to find', () => {
  assert.deepEqual(runCommand('ls', posts).lines.map(({ href }) => href), posts.map(({ href }) => href));
  assert.match(runCommand('ls --tag linux', posts).lines[0].text, /find --tag <tag>/);
});

test('find matches a full tag independently of title text', () => {
  assert.deepEqual(runCommand(' find   --tag  LINUX ', posts).lines.map(({ href }) => href), [posts[0].href]);
  assert.match(runCommand('find --tag unknown', posts).lines[0].text, /No matching articles/);
  for (const invalid of ['find', 'find linux', 'find --tag', 'find --tag linux elf']) {
    assert.match(runCommand(invalid, posts).lines[0].text, /Usage: find --tag <tag>/);
  }
});

test('help and autocomplete expose find, tags, and article slugs', () => {
  const help = runCommand('help', posts).lines.map(({ text }) => text).join('\n');
  assert.match(help, /find --tag <tag>/);
  assert.doesNotMatch(help, /ls --tag/);
  assert.doesNotMatch(help, /\bprojects\b/);
  assert.deepEqual(commandCompletions('proj', posts), []);
  assert.deepEqual(commandCompletions('find --tag e', posts), ['find --tag elf']);
  assert.deepEqual(commandCompletions('open el', posts), ['open elf-loading']);
});

test('search uses article metadata and indexed use preserves the old destination', () => {
  assert.deepEqual(runCommand('search ELF notes', posts).lines.map(({ href }) => href), [posts[0].href]);
  assert.equal(runCommand('use 0', posts).navigateTo, posts[0].href);
  assert.equal(runCommand('open tools', posts).navigateTo, posts[1].href);
  assert.equal(runCommand('use 9', posts).navigateTo, undefined);
});
