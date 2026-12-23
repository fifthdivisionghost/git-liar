# git-liar

Find the commits in your repo that lied about being small.

![The commit said "Initialize README". It changed 1,129,328 lines in 7,899 files. Only 67 lines were the README.](assets/initialize-readme.png)

*A real commit. Someone forgot to ignore `node_modules`.*

```text
$ git liar

  1. "minor cleanup"
     214 files, +9,481 −7,022  413× bigger than claimed
     3f9c2a1b · Friday 14 Mar 2025, 18:52 Reverted 3 days later.

  2. "fix typo"
     38 files, +1,204 −310  151× bigger than claimed
     a81d04ce · Tuesday 2 Sep 2025, 09:14

  212 commits claimed to be small. 31 lied. Honesty: 85%
```

*Example output.*

It needs Node.js 20 or newer and git. There is nothing to configure, and it only reads your history: no network, no AI, no changes to your repo.

## Try it

Run this inside any git repo:

```bash
npx github:fifthdivisionghost/git-liar
```

Or install it, so that `git liar` works everywhere:

```bash
npm install -g github:fifthdivisionghost/git-liar
```

## Usage

```bash
git liar                        # the current repo
git liar ../other-repo -n 20    # another repo, top 20
git liar --since "1 year ago"   # recent lies only
git liar --card lie.svg         # save the worst one as an image
```

| Option | Meaning |
| --- | --- |
| `-n, --number <n>` | How many to show (default 5) |
| `--since`, `--until <date>` | Limit the dates, in any format git accepts |
| `--author <name>` | Only commits by this author |
| `--names` | Show who wrote each commit (hidden by default) |
| `--card <file>` | Save the worst lie as an SVG image |
| `--json` | Print the results as JSON |

## How honest are famous projects?

Very. Results from 23 December 2026:

| Project | Claimed to be small | Lied | Honesty |
| --- | --- | --- | --- |
| [vuejs/core](https://github.com/vuejs/core) | 152 | 0 | 100% |
| [expressjs/express](https://github.com/expressjs/express) | 101 | 0 | 100% |
| [jquery/jquery](https://github.com/jquery/jquery) | 101 | 0 | 100% |
| [lodash/lodash](https://github.com/lodash/lodash) | 275 | 1 | 99% |

Can your repo beat them?

## What counts as a lie

A commit is a suspect when its message claims to be small: "typo", "minor fix", "quick tweak", "nit", "oops". Each claim covers a number of changed lines:

| Claim | Lines it covers |
| --- | --- |
| typo | 10 (40 for "typos") |
| tiny, trivial, one-line | 10 |
| nit | 20 |
| oops | 30 |
| minor, small, quick, simple | 40 |
| only the README, such as "Update README" | 40 outside the README |

It becomes a lie at 4 times that size and at least 100 lines.

A README claim is the one case where `node_modules` counts, because committing it by accident is the best lie of all.

To keep the accusations fair, these don't count:

- lockfiles, vendored code, build output, `docs` folders, snapshots, translations and other files that are usually generated
- whitespace changes and moved files
- merges and reverts
- commits that explain themselves in 200 or more characters of description
- commits that mention other work, such as "fix typo and add parser"
- typo sweeps that swap lines one for one

It reads English messages only, and it is a joke with a line counter. Don't use it in a performance review.

## License

MIT
