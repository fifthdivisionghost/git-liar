import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, before, test } from 'node:test';
import { bodyConfesses, findClaim } from '../src/claims.js';
import { isIgnored } from '../src/ignore.js';
import { renderCard, shorten, when } from '../src/render.js';

const BIN = new URL('../bin/git-liar.js', import.meta.url).pathname;
const lines = (n, word = 'line') => Array.from({ length: n }, (_, i) => `${word} ${i}\n`).join('');
let repo;

function git(...args) {
  return execFileSync('git', ['-C', repo, ...args], {
    encoding: 'utf8',
    env: {
      ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null',
      GIT_AUTHOR_NAME: 'Test Author', GIT_AUTHOR_EMAIL: 't@example.com', GIT_AUTHOR_DATE: '2024-03-15T18:52:00+05:30',
      GIT_COMMITTER_NAME: 'Test', GIT_COMMITTER_EMAIL: 't@example.com', GIT_COMMITTER_DATE: '2024-03-15T18:52:00+05:30',
    },
  }).trim();
}
function commit(message, files = {}) {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(repo, path)), { recursive: true });
    writeFileSync(join(repo, path), text);
  }
  git('add', '-A');
  git('commit', '-q', '-m', message);
  return git('rev-parse', 'HEAD');
}
const run = (...args) => execFileSync('node', [BIN, repo, ...args], { encoding: 'utf8' });

before(() => {
  repo = mkdtempSync(join(tmpdir(), 'git-liar-'));
  git('init', '-q');
  commit('Initial commit', { 'move me.js': lines(300, 'move'), 'sweep.md': lines(200, 'teh') });
  const lie = commit('fix typo', { 'src/ünïcode "x".js': lines(500) });
  commit(`Revert "fix typo"\n\nThis reverts commit ${lie}.`, { 'src/ünïcode "x".js': '' });
  commit('minor cleanup', { 'a.js': lines(700, 'a'), 'b.js': lines(100, 'b') });
  commit('small fix', { 'package-lock.json': lines(5000), 'c.js': 'one\n' });
  commit('fix typos', { 'sweep.md': lines(200, 'the') });
  commit(`minor change\n\n${'This rewrites the parser because the old one was slow. '.repeat(5)}`, { 'd.js': lines(900, 'd') });
  commit('minor tweak', { 'a.js': lines(700, 'a').replace(/^/gm, '    ').trimEnd() + '\n' });
  commit('Initialize README', { 'README.md': lines(7), 'node_modules/dep/index.js': lines(1000), 'node_modules/dep/README.md': lines(50), 'yarn.lock': lines(9) });
  commit('Update README', { 'README.md': lines(9), 'dist/bundle.js': lines(900), 'docs/index.html': lines(900), 'package.json': '{}\n' });
  mkdirSync(join(repo, 'lib'));
  renameSync(join(repo, 'move me.js'), join(repo, 'lib/moved.js'));
  commit('tiny fix');
});
after(() => rmSync(repo, { recursive: true, force: true }));

test('ranks the real lies and clears the honest commits', () => {
  const result = JSON.parse(run('--json'));
  assert.deepEqual(result.lies.map((lie) => lie.subject), ['fix typo', 'Initialize README', 'minor cleanup']);
  assert.equal(result.total, 11);
  assert.equal(result.lies[0].added, 500);
  assert.equal(result.lies[2].files, 2);
  const { files, added, readmeLines } = result.lies[1];
  assert.deepEqual({ files, added, readmeLines }, { files: 4, added: 1066, readmeLines: 7 });
  assert.match(run(), /Only 7 lines were the README/);
  assert.ok(result.lies[0].revertedOn);
});

test('names the closest call when nobody lied', () => {
  const honest = run('--since', '2030-01-01');
  assert.match(honest, /None claimed to be small/);
  const result = JSON.parse(run('--json'));
  assert.ok(result.closest.lines < 100);
});

test('hides names unless asked', () => {
  assert.doesNotMatch(run(), /Test Author/);
  assert.doesNotMatch(run('--json'), /Test Author/);
  assert.match(run('--names'), /Test Author/);
});

test('prints the author\'s local time and the revert', () => {
  assert.match(run(), /Friday 15 Mar 2024, 18:52 Reverted the same day\./);
});

test('saves a card', () => {
  const card = join(repo, '..', `card-${process.pid}.svg`);
  run('--card', card);
  assert.match(readFileSync(card, 'utf8'), /^<svg[^]*fix typo[^]*500 lines/);
  rmSync(card);
});

test('fails clearly outside a repository and on bad options', () => {
  const fail = (...args) => {
    try { execFileSync('node', [BIN, ...args], { stdio: 'pipe', encoding: 'utf8' }); } catch (e) { return e; }
    assert.fail('expected a failure');
  };
  assert.match(fail(join(tmpdir(), 'nope-nope')).stderr, /^git-liar: /);
  assert.match(fail(repo, '-n', 'x').stderr, /whole number/);
  assert.match(fail(repo, '--bogus').stderr, /^git-liar: .*bogus/);
});

test('spots claims of smallness', () => {
  const claims = {
    'fix typo': 'typo', 'Typo': 'typo', 'docs: fix a small typo in README': 'typo', 'Fixed some typos': 'typo',
    'minor fixes': 'minor', 'Some more quick fixes.': 'small', 'Fix `_.partialRight` doc typo. [ci skip]': 'typo', 'chore(ui): minor cleanup': 'minor', 'small CSS tweaks': 'small', 'Quick fix': 'small',
    'trivial change': 'tiny', 'one-line fix': 'tiny', 'nits': 'nit', 'Initialize README': 'readme', 'docs: update README.md': 'readme', 'Update the README with install steps': 'readme', 'README': 'readme', 'Fix style:test lint nits.': 'nit', 'Lint nits. [ci skip]': 'nit', 'oops': 'oops',
  };
  for (const [subject, claim] of Object.entries(claims)) assert.equal(findClaim(subject)?.claim, claim, subject);
});

test('does not accuse messages that claim nothing', () => {
  for (const subject of [
    'Add typo checker', 'Fix typo checker crash', 'Fix crash on small screens', 'Bump minor version', 'Add quicksort', 'Update quickstart',
    'Fix typo and add new parser', 'Rewrite the scheduler, minor fixes', 'Revert "minor fix"', 'Fix layout', 'Add README and parser', 'Add parser, update README', 'Update README for v2, new API', 'Move README', 'Add readme generator', 'Fix bug #2773, jQuery.fn.is, and a small fix for winnow', 'Fixed #1727 plus two minor white space changes', 'Fix race condition and typo', 'Release 2.0 with minor fixes',
  ]) assert.equal(findClaim(subject), null, subject);
});

test('accepts a real explanation but not trailers', () => {
  assert.equal(bodyConfesses('We rewrote this. '.repeat(20)), true);
  assert.equal(bodyConfesses('Signed-off-by: A Very Long Name <a@example.com>\n'.repeat(20)), false);
});

test('ignores generated files only', () => {
  for (const path of ['yarn.lock', 'web/dist/app.js', 'vendor/x.go', 'doc/README.md', 'a.min.js']) assert.equal(isIgnored(path), true, path);
  for (const path of ['src/build.js', 'README.md', 'src/doc.js', 'src/layout/a.js', 'distance.js', 'lock.js']) assert.equal(isIgnored(path), false, path);
});

test('neutralises hostile commit messages', () => {
  assert.equal(shorten('a\x1b[31mb\u202e', 20), 'a [31mb ');
  const lie = { subject: '<script>&"', added: 1, deleted: 2, files: 1, timesBigger: 9, date: '2024-01-01T00:00:00Z', author: 'x' };
  const svg = renderCard({ lies: [lie] }, { repoName: '<b>', names: false });
  assert.doesNotMatch(svg, /<script>|<b>/);
});

test('keeps the date in the author\'s time zone', () => {
  assert.equal(when('2024-03-15T23:30:00-11:00'), 'Friday 15 Mar 2024, 23:30');
});
