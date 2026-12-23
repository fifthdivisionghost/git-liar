import { bodyConfesses, findClaim } from './claims.js';
import { isDependency, isIgnored, isReadme } from './ignore.js';

const MIN_LINES = 100;
const MIN_RATIO = 4;

const countLines = (files) => files.reduce((sum, file) => sum + file.added + file.deleted, 0);

// Rebuilt docs may follow a README edit, but node_modules has no excuse.
const countsAgainstReadme = ({ path, binary }) => !binary && !isReadme(path) && (isDependency(path) || !isIgnored(path));

export async function judge(commits) {
  const lies = [];
  const revertedOn = new Map();
  let total = 0;
  let claims = 0;
  let closest = null;

  for await (const commit of commits) {
    total++;
    for (const [, hash] of commit.body.matchAll(/This reverts commit ([0-9a-f]{7,64})/g)) {
      revertedOn.set(hash, commit.date);
    }
    const claim = findClaim(commit.subject);
    if (!claim) continue;

    const aboutReadme = claim.claim === 'readme';
    const files = commit.files.filter((file) => (aboutReadme ? countsAgainstReadme(file) : !file.binary && !isIgnored(file.path)));
    if (!files.length && !(aboutReadme && commit.files.some((file) => isReadme(file.path)))) continue;
    claims++;

    const lines = countLines(files);
    const ratio = lines / claim.allowance;
    if (lines < MIN_LINES || ratio < MIN_RATIO) {
      if (lines && (!closest || ratio > closest.ratio)) closest = { hash: commit.hash, subject: commit.subject, lines, ratio };
      continue;
    }
    if (bodyConfesses(commit.body)) continue;
    // Line-for-line swaps are what a real typo sweep looks like.
    if (claim.claim === 'typo' && files.every((file) => file.added === file.deleted)) continue;

    // A README lie is about everything that came along, so report the whole commit.
    const shown = aboutReadme ? commit.files : files.filter((file) => file.added + file.deleted > 0);
    lies.push({
      hash: commit.hash,
      date: commit.date,
      author: commit.author,
      subject: commit.subject,
      claim: claim.claim,
      files: shown.length,
      added: shown.reduce((sum, file) => sum + file.added, 0),
      deleted: shown.reduce((sum, file) => sum + file.deleted, 0),
      timesBigger: Math.round(ratio),
      ...(aboutReadme && { readmeLines: countLines(commit.files.filter((file) => isReadme(file.path))) }),
    });
  }

  for (const lie of lies) {
    const revert = [...revertedOn].find(([hash]) => lie.hash.startsWith(hash));
    if (revert) lie.revertedOn = revert[1];
  }
  lies.sort((a, b) => b.timesBigger - a.timesBigger || b.added + b.deleted - a.added - a.deleted);
  return { total, claims, lies, closest, honesty: claims ? Math.floor((1 - lies.length / claims) * 100) : null };
}
