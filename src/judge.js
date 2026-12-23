import { bodyConfesses, findClaim } from './claims.js';
import { isIgnored } from './ignore.js';

const MIN_LINES = 100;
const MIN_RATIO = 4;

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

    const files = commit.files.filter((file) => !file.binary && !isIgnored(file.path));
    if (!files.length) continue;
    claims++;

    const added = files.reduce((sum, file) => sum + file.added, 0);
    const deleted = files.reduce((sum, file) => sum + file.deleted, 0);
    const lines = added + deleted;
    const ratio = lines / claim.allowance;
    if (lines < MIN_LINES || ratio < MIN_RATIO) {
      if (!closest || ratio > closest.ratio) closest = { hash: commit.hash, subject: commit.subject, lines, ratio };
      continue;
    }
    if (bodyConfesses(commit.body)) continue;
    // Line-for-line swaps are what a real typo sweep looks like.
    if (claim.claim === 'typo' && files.every((file) => file.added === file.deleted)) continue;

    lies.push({
      hash: commit.hash,
      date: commit.date,
      author: commit.author,
      subject: commit.subject,
      claim: claim.claim,
      files: files.filter((file) => file.added + file.deleted > 0).length,
      added,
      deleted,
      timesBigger: Math.round(ratio),
    });
  }

  for (const lie of lies) {
    const revert = [...revertedOn].find(([hash]) => lie.hash.startsWith(hash));
    if (revert) lie.revertedOn = revert[1];
  }
  lies.sort((a, b) => b.timesBigger - a.timesBigger || b.added + b.deleted - a.added - a.deleted);
  return { total, claims, lies, closest, honesty: claims ? Math.floor((1 - lies.length / claims) * 100) : null };
}
