// Files that are usually generated, so their size proves nothing.
// Docs folders are here because many projects rebuild them on every change.

const LOCKFILES = new Set([
  'package-lock.json', 'npm-shrinkwrap.json', 'yarn.lock', 'pnpm-lock.yaml', 'bun.lock', 'bun.lockb', 'deno.lock',
  'composer.lock', 'gemfile.lock', 'cargo.lock', 'poetry.lock', 'pipfile.lock', 'uv.lock', 'pdm.lock',
  'go.sum', 'flake.lock', 'podfile.lock', 'package.resolved', 'pubspec.lock', 'mix.lock', 'packages.lock.json',
  'gradle.lockfile', '.pnp.cjs', '.pnp.js',
]);

const FOLDERS = /(?:^|\/)(?:node_modules|bower_components|vendor|vendored|third[_-]?party|dist|build|out|coverage|\.yarn|__snapshots__|__generated__|generated|fixtures|testdata|docs?|documentation|locales?|translations|i18n|l10n)\//i;

const NAMES = /(?:\.min\.(?:js|css)|\.bundle\.js|\.map|\.snap|\.svg|\.csv|\.tsv|\.po|\.pot|\.mo|\.ipynb|\.pbxproj|\.pb\.go|_pb2\.py|\.g\.dart|\.designer\.cs|\.generated\.\w+|\.gen\.\w+)$/i;

export const isReadme = (path) => /(?:^|\/)readme[^/]*$/i.test(path) && !isDependency(path);

export const isDependency = (path) => /(?:^|\/)node_modules\//.test(path);

export function isIgnored(path) {
  const name = path.slice(path.lastIndexOf('/') + 1).toLowerCase();
  return LOCKFILES.has(name) || FOLDERS.test(path) || NAMES.test(path);
}
