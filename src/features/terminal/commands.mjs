import { profile } from '../../config/site.mjs';
import { articleMatches } from '../research/search.mjs';

const destinations = new Map([
  ['roadmap', '/roadmap/'], ['gallery', '/photography/'],
  ['resume', '/resume/'], ['connect', '/contact/'],
]);

export const usage = {
  help: 'Show available commands',
  ls: 'List all research articles',
  'find --tag <tag>': 'List articles with the specified tag',
  'search <query>': 'Search blogs',
  'open <slug>': 'Open an article',
  'use <index>': 'Open an article by its legacy index',
  whoami: 'Show the author profile',
  roadmap: 'Open the technical roadmap',
  gallery: 'Open photography',
  resume: 'Open the résumé page',
  connect: 'Open contact links',
  clear: 'Clear terminal output',
};

const commands = Object.keys(usage).map((name) => name.split(' ')[0]);
/** @typedef {{ title: string, slug: string, href: string, tags: string[], legacyId?: number }} TerminalArticle */

/** @param {string} text @param {string} [href] */
const line = (text, href = undefined) => ({ text, href });
/** @param {TerminalArticle[]} articles */
const list = (articles) => articles.length
  ? articles.map((post) => line(`${post.legacyId === undefined ? '' : `[${post.legacyId}]  `}${post.title}  ·  ${post.slug}`, post.href))
  : [line('No matching articles.')];

/** @param {string} input @param {TerminalArticle[]} articles */
export function runCommand(input, articles) {
  const [command, ...args] = input.trim().split(/\s+/u);
  const argument = args.join(' ');
  if (!command) return { lines: [] };
  if (args.length && ['help', 'ls', 'whoami', 'clear', ...destinations.keys()].includes(command)) {
    return { lines: [line(command === 'ls' && args[0] === '--tag'
      ? 'Usage: ls. To filter articles, run find --tag <tag>.'
      : `Usage: ${command}`)] };
  }
  switch (command) {
    case 'help':
      return { lines: Object.entries(usage).map(([name, description]) => line(`${name.padEnd(20)} ${description}`)) };
    case 'ls':
      return { lines: list(articles) };
    case 'find': {
      if (args[0] !== '--tag' || args.length !== 2 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(args[1])) {
        return { lines: [line('Usage: find --tag <tag> (example: find --tag linux)')] };
      }
      const tag = args[1].toLowerCase();
      return { lines: list(articles.filter((article) => article.tags.includes(tag))) };
    }
    case 'search':
      return { lines: argument ? list(articles.filter((article) => articleMatches(article, argument)))
        : [line('Usage: search <query>')] };
    case 'open':
    case 'use': {
      const article = command === 'open'
        ? articles.find(({ slug }) => slug === argument)
        : articles.find(({ legacyId }) => legacyId !== undefined && String(legacyId) === argument);
      return article ? { lines: list([article]), navigateTo: article.href }
        : { lines: [line(`Article not found. Try ${command === 'open' ? 'open <slug>' : 'use <index>'} or run ls.`)] };
    }
    case 'whoami':
      return { lines: [line(`${profile.name} · ${profile.specialty}`), line(profile.intro)] };
    case 'clear':
      return { lines: [], clear: true };
    default: {
      const destination = destinations.get(command);
      if (destination) return { lines: [], navigateTo: destination };
      const suggestion = commands.find((name) => name.startsWith(command[0]) && Math.abs(name.length - command.length) <= 1);
      return { lines: [line(`Unknown command: ${command}. ${suggestion ? `Try ${suggestion} or type help.` : 'Type help.'}`)] };
    }
  }
}

/** @param {string} input @param {TerminalArticle[]} articles @returns {string[]} */
export function commandCompletions(input, articles) {
  const options = input.startsWith('find ')
    ? [...new Set(articles.flatMap(({ tags }) => tags))].sort().map((tag) => `find --tag ${tag}`)
    : input.startsWith('open ')
      ? articles.map(({ slug }) => `open ${slug}`)
      : input.startsWith('use ')
        ? articles.flatMap(({ legacyId }) => legacyId === undefined ? [] : [`use ${legacyId}`])
        : commands;
  return options.filter((option) => option.startsWith(input));
}
