const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const count = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, ',');
const plural = (n, word) => `${count(n)} ${word}${n === 1 ? '' : 's'}`;

// Commit messages are untrusted: strip control characters so they cannot drive the terminal.
export const clean = (text) => text.replace(/[\p{Cc}\p{Bidi_Control}]/gu, ' ');

const segmenter = new Intl.Segmenter();
export function shorten(text, max) {
  const chars = [...segmenter.segment(clean(text))].map((part) => part.segment);
  return chars.length > max ? `${chars.slice(0, max - 1).join('')}…` : chars.join('');
}

// Reads the clock on the author's wall, not ours.
export function when(iso) {
  const [, y, m, d, hh, mm] = /^(\d+)-(\d+)-(\d+)T(\d+):(\d+)/.exec(iso);
  const day = DAYS[new Date(Date.UTC(+y, m - 1, +d)).getUTCDay()];
  return `${day} ${+d} ${MONTHS[m - 1]} ${y}, ${hh}:${mm}`;
}

function reverted(lie) {
  const days = Math.round((Date.parse(lie.revertedOn) - Date.parse(lie.date)) / 86_400_000);
  return days < 1 ? 'Reverted the same day.' : `Reverted ${plural(days, 'day')} later.`;
}

// What makes the size absurd, given what the message claimed.
function punchline(lie) {
  if (lie.readmeLines === undefined) return `${count(lie.timesBigger)}× bigger than claimed`;
  return lie.readmeLines ? `Only ${plural(lie.readmeLines, 'line')} ${lie.readmeLines === 1 ? 'was' : 'were'} the README` : 'None of it was the README';
}

function verdict({ claims, lies, honesty }) {
  return `${plural(claims, 'commit')} claimed to be small. ${count(lies.length)} lied. Honesty: ${honesty}%`;
}

export function renderText(result, { limit, names, color }) {
  const paint = (code) => (text) => (color ? `\x1b[${code}m${text}\x1b[0m` : text);
  const [bold, dim, red, green, yellow] = [1, 2, 31, 32, 33].map(paint);
  const out = [''];

  if (!result.claims) {
    out.push(`  Checked ${plural(result.total, 'commit')}. None claimed to be small, so nobody lied.`, '');
    return out.join('\n');
  }
  if (!result.lies.length) {
    out.push(`  ${green('No liars found.')} ${verdict(result)}`);
    if (result.closest) {
      const { subject, lines, hash } = result.closest;
      out.push(`  Closest call: "${shorten(subject, 70)}" changed ${plural(lines, 'line')} ${dim(`(${hash.slice(0, 8)})`)}`);
    }
    out.push('');
    return out.join('\n');
  }

  result.lies.slice(0, limit).forEach((lie, i) => {
    out.push(`  ${bold(`${i + 1}.`)} ${bold(`"${shorten(lie.subject, 70)}"`)}`);
    out.push(`     ${plural(lie.files, 'file')}, ${green(`+${count(lie.added)}`)} ${red(`−${count(lie.deleted)}`)}  ${yellow(punchline(lie))}`);
    const facts = [lie.hash.slice(0, 8), when(lie.date)];
    if (names) facts.push(clean(lie.author));
    out.push(`     ${dim(facts.join(' · '))}${lie.revertedOn ? red(` ${reverted(lie)}`) : ''}`, '');
  });
  const hidden = result.lies.length - limit;
  if (hidden > 0) out.push(dim(`  …and ${count(hidden)} more. Use -n to see them.`), '');
  out.push(`  ${bold(verdict(result))}`, '');
  return out.join('\n');
}

const escape = (text) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// A share card for the single worst commit.
export function renderCard(result, { repoName, names }) {
  const lie = result.lies[0];
  const title = shorten(lie.subject, 60);
  const size = Math.min(52, Math.floor(1040 / (title.length + 2) / 0.6));
  const facts = [shorten(repoName, 40), when(lie.date)];
  if (names) facts.push(shorten(lie.author, 30));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" font-family="ui-monospace, Menlo, Consolas, monospace">
  <rect width="1200" height="630" fill="#f4efe4"/>
  <path d="M0 505h230l14-26 16 52 18-88 20 118 22-150 24 176 22-128 18 66 14-20h180l12-60 18 118 20-196 24 236 22-170 20 96 16-24h530" fill="none" stroke="#c8321f" stroke-width="3" stroke-linejoin="round" opacity=".5" transform="translate(0 490) scale(1 .35) translate(0 -505)" vector-effect="non-scaling-stroke"/>
  <text x="80" y="104" font-size="26" fill="#6b6455">The commit said</text>
  <text x="80" y="186" font-size="${size}" font-weight="700" fill="#1d1a14">“${escape(title)}”</text>
  <text x="80" y="270" font-size="26" fill="#6b6455">It changed</text>
  <text x="80" y="356" font-size="72" font-weight="700" fill="#c8321f">${count(lie.added + lie.deleted)} lines</text>
  <text x="80" y="408" font-size="28" fill="#1d1a14">in ${plural(lie.files, 'file')}. ${lie.readmeLines === undefined ? 'That is ' : ''}${punchline(lie)}.</text>
  <text x="80" y="580" font-size="22" fill="#6b6455">${escape(facts.join(' · '))}</text>
  <text x="1120" y="580" font-size="22" font-weight="700" text-anchor="end" fill="#1d1a14">git-liar</text>
</svg>
`;
}
