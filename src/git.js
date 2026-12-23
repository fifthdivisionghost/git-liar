import { spawn } from 'node:child_process';

const RECORD = '\x1e';
const FIELD = '\x1f';
const END = '\x1d';
const FORMAT = `%x1e%H%x1f%aI%x1f%an%x1f%s%x1f%b%x1d`;

// Yields commits newest first, one at a time, so huge histories stay cheap.
export async function* readCommits(repo, { since, until, author } = {}) {
  const args = [
    '-C', repo, '-c', 'core.quotePath=false',
    'log', '-z', '--no-merges', '--numstat', '-M', '-w',
    '--no-ext-diff', '--no-textconv', '--no-color', '--no-show-signature', `--format=${FORMAT}`,
  ];
  if (since) args.push(`--since=${since}`);
  if (until) args.push(`--until=${until}`);
  if (author) args.push(`--author=${author}`);
  args.push('--');

  const child = spawn('git', args, { stdio: ['ignore', 'pipe', 'pipe'] });
  let stderr = '';
  child.stderr.setEncoding('utf8').on('data', (text) => { stderr += text; });
  const exit = new Promise((resolve, reject) => {
    child.on('error', reject);
    child.on('close', resolve);
  });
  exit.catch(() => {}); // Reported by the await below.

  let pending = '';
  for await (const chunk of child.stdout.setEncoding('utf8')) {
    const parts = (pending + chunk).split(RECORD);
    pending = parts.pop();
    for (const part of parts) {
      const commit = parseCommit(part);
      if (commit) yield commit;
    }
  }
  const last = parseCommit(pending);
  if (last) yield last;

  let code;
  try {
    code = await exit;
  } catch (error) {
    throw new Error(error.code === 'ENOENT' ? 'git is not installed, or not on your PATH.' : error.message);
  }
  if (code !== 0) throw new Error(friendly(stderr, repo));
}

function friendly(stderr, repo) {
  if (/not a git repository/i.test(stderr)) return `${repo} is not a git repository.`;
  if (/does not have any commits/i.test(stderr)) return 'This repository has no commits yet.';
  return stderr.trim() || 'git log failed.';
}

export function parseCommit(record) {
  const end = record.indexOf(END);
  if (end === -1) return null;
  const [hash, date, author, subject, ...body] = record.slice(0, end).split(FIELD);
  if (!/^[0-9a-f]{40,64}$/.test(hash)) return null;
  return { hash, date, author, subject, body: body.join(FIELD), files: parseNumstat(record.slice(end + 1)) };
}

// With -z, a normal entry is "added\tdeleted\tpath" and a rename is
// "added\tdeleted\t" followed by the old path and the new path.
function parseNumstat(text) {
  const files = [];
  const tokens = text.split('\0');
  for (let i = 0; i < tokens.length; i++) {
    const match = /^\s*(\d+|-)\t(\d+|-)\t([^]*)$/.exec(tokens[i]);
    if (!match) continue;
    const path = match[3] || tokens[(i += 2)];
    files.push({
      path,
      binary: match[1] === '-',
      added: Number(match[1]) || 0,
      deleted: Number(match[2]) || 0,
    });
  }
  return files;
}
