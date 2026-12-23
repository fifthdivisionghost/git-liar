import { writeFile } from 'node:fs/promises';
import { basename, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { readCommits } from './git.js';
import { judge } from './judge.js';
import { renderCard, renderText } from './render.js';

const HELP = `
git-liar: find the commits that lied about being small

Usage: git-liar [repo] [options]

  -n, --number <n>    How many liars to show (default 5)
      --since <date>  Only commits after this date, e.g. "1 year ago"
      --until <date>  Only commits before this date
      --author <name> Only commits by this author
      --names         Show who wrote each commit (hidden by default)
      --card <file>   Save the worst lie as an SVG image
      --json          Print the results as JSON
  -h, --help          Show this help
`;

export async function main(argv) {
  try {
    return await run(argv);
  } catch (error) {
    console.error(`git-liar: ${error.message}`);
    return 1;
  }
}

async function run(argv) {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      number: { type: 'string', short: 'n', default: '5' },
      since: { type: 'string' },
      until: { type: 'string' },
      author: { type: 'string' },
      names: { type: 'boolean', default: false },
      card: { type: 'string' },
      json: { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });
  if (values.help) {
    console.log(HELP);
    return 0;
  }
  if (positionals.length > 1) throw new Error('give one repo path at a time.');
  const limit = Number(values.number);
  if (!Number.isInteger(limit) || limit < 1) throw new Error('-n needs a whole number of 1 or more.');

  const repo = resolve(positionals[0] ?? '.');
  const result = await judge(readCommits(repo, values));

  if (values.json) {
    const lies = result.lies.slice(0, limit).map(({ author, ...lie }) => (values.names ? { ...lie, author } : lie));
    console.log(JSON.stringify({ ...result, liars: result.lies.length, lies }, null, 2));
  } else {
    const color = process.stdout.isTTY && !process.env.NO_COLOR;
    console.log(renderText(result, { limit, names: values.names, color }));
  }

  if (values.card) {
    if (result.lies.length) {
      await writeFile(values.card, renderCard(result, { repoName: basename(repo), names: values.names }));
      console.error(`Saved ${values.card}`);
    } else {
      console.error('No lies found, so there is no card to save.');
    }
  }
  return 0;
}
