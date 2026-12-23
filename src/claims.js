// Decides whether a commit message claims the change is small.
// `allowance` is how many changed lines that claim can honestly cover.

const CHANGE = '(?:fix(?:es|ed)?|bug ?fix(?:es)?|hot ?fix(?:es)?|change[sd]?|tweak(?:s|ed)?|clean(?:ing)?[ -]?ups?|updates?|edits?|refactor(?:s|ing)?|improvements?|inconsistenc(?:y|ies)|corrections?|adjust(?:ment)?s?|modifications?|bugs?|issues?|nits?|stuff|things?|typos?|patch(?:es)?|polish(?:ing)?|details?)';
const near = (words) => new RegExp(`\\b(?:${words})\\s+(?:[\\w./-]+\\s+){0,2}?${CHANGE}\\b`, 'i');

const SMALL_CLAIMS = [
  { claim: 'tiny', allowance: 10, re: near('tiny|teeny|trivial|one[- ]?line(?:r)?') },
  { claim: 'small', allowance: 40, re: near('small|little|quick|slight|simple') },
  { claim: 'minor', allowance: 40, re: near('minor') },
  { claim: 'nit', allowance: 20, re: /^(?:[\w`.:-]+\s+){0,5}nits?\W*$/i },
  { claim: 'oops', allowance: 30, re: /^(?:oops|whoops)\b/i },
];

const TYPO = /^(?:(?:fix(?:e[sd]|ing)?|correct(?:s|ed)?)\s+)?(?:(?:a|an|the|some|few|more|another|minor|small|tiny|stupid|silly|dumb)\s+){0,3}(?:(?!and\b|or\b|plus\b|with\b)[\w./`'-]+\s+){0,3}?(typos?)\b(?!\s+(?:check|detect|squat|correct|toler))/i;

// Another verb means the message admits to doing something else as well.
const OTHER_WORK = /\b(?:add(?:s|ed|ing)?|implement(?:s|ed)?|introduc(?:e[sd]?|ing)|rewr(?:ite|ote|itten)|replac(?:e[sd]?|ing)|remov(?:e[sd]?|ing)|delet(?:e[sd]?|ing)|migrat(?:e[sd]?|ing)|mov(?:e[sd]?|ing)|renam(?:e[sd]?|ing)|import(?:s|ed)?|merg(?:e[sd]?|ing)|convert(?:s|ed)?|support(?:s|ed)?|upgrad(?:e[sd]?|ing)|bump(?:s|ed)?|releas(?:e[sd]?|ing)|reformat(?:s|ted)?|regenerat(?:e[sd]?|ing)|creat(?:e[sd]?|ing)|port(?:s|ed)?|split|extract(?:s|ed)?)\b/i;

// "Update README", "Add README.md", "Initialize README with install steps"
const README = /^(?:(?:initiali[sz]e|init|initial|add(?:ed)?|creat(?:e|ed)|updat(?:e|ed)|edit(?:ed)?|fix(?:ed)?|improv(?:e|ed)|tweak(?:ed)?|chang(?:e|ed)|modif(?:y|ied)|writ(?:e|ten)|wrote)\s+)?(?:(?:the|a|an|my|new|basic|initial|main|project|root)\s+){0,3}readme(?:\.\w+)?(?:\s+file)?(?=[.!]?$|\s+(?:with|for|about)\b(?!.*(?:\band\b|[,&+])))/i;

const PREFIX = /^(?:\[[^\]]+\]\s*|[\w./-]+(?:\([^)]*\))?!?:\s+)+/;
const SKIP = /^(?:revert\b|merge\b|reapply\b|squash!|fixup!|amend!)/i;

export function findClaim(subject) {
  if (SKIP.test(subject)) return null;
  const text = subject.replace(PREFIX, '').replace(/\s*(?:\[[^\]]*\]|\(#\d+\))\s*$/, '').trim();

  const typo = TYPO.exec(text);
  if (typo) {
    const plural = typo[1].toLowerCase() === 'typos';
    return OTHER_WORK.test(text)
      ? null
      : { claim: 'typo', allowance: plural ? 40 : 10 };
  }
  for (const { claim, allowance, re } of SMALL_CLAIMS) {
    const match = re.exec(text);
    if (!match) continue;
    return leads(text, match.index) && !admitsMore(text, match[0]) ? { claim, allowance } : null;
  }
  const readme = README.exec(text);
  if (readme && !admitsMore(text, readme[0])) return { claim: 'readme', allowance: 40 };
  return null;
}

// "Fix the parser, and a small fix for tests" only calls part of the work small.
function leads(text, index) {
  const before = text.slice(0, index).trim();
  return before === '' || (/^[\w' ]+$/.test(before) && before.split(/\s+/).length <= 3 && !/\b(?:and|plus|with)\b/i.test(before));
}

function admitsMore(text, matched) {
  return OTHER_WORK.test(text.replace(matched, ' '));
}

// A long explanation under a modest title is not a lie.
const TRAILER = /^(?:[\w-]+-by|change-id|pr-url|reviewed-on|closes?|fixes|refs?|see|git-svn-id|cc|bug|issue)\b\s*:?/i;
const CONFESSION_LENGTH = 200;

export function bodyConfesses(body) {
  const prose = body
    .split('\n')
    .filter((line) => line.trim() && !TRAILER.test(line.trim()))
    .join(' ');
  return prose.length >= CONFESSION_LENGTH;
}
