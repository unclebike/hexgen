// build-pages.mjs — Write the site's generated pages into a deploy folder
//
//   node tools/build-pages.mjs dist
//
// Writes, from daily.js and skins.json so they never drift from the game:
//   daily/index.html       the Daily Dial: today's rules and the whole archive
//   daily/YYYY-MM-DD.html  one page per day, from the first web daily to today
//   how-to-play.html       the game's own how-to text, as a page
//   sitemap.xml            every page, static and generated
//
// Days after today are never written: their deals stay unseen until they come.
// The deploy runs this daily, so each day's page appears just after midnight UTC.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { dailyChallenge, todayNumber, isHelp } from '../daily.js';

const ORIGIN = 'https://hexgen.unclebike.xyz';
// The first day the web game had a daily (matches FIRST_ARCHIVE_DAY in main.js)
const FIRST_DAY = Date.UTC(2026, 10, 6) / 86_400_000;

const repo = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const out = path.resolve(process.argv[2] ?? 'dist');
const copy = JSON.parse(fs.readFileSync(path.join(repo, 'skins.json'), 'utf8')).copy;
const daily = copy.daily;

// ===== Helpers =====

const escape = text => String(text)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const iso = day => new Date(day * 86_400_000).toISOString().slice(0, 10);
const longDate = day => new Date(day * 86_400_000)
  .toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const number = day => day - FIRST_DAY + 1;
const name = modifier => daily.modifiers[modifier].title.replace(/\.$/, '');
const rulesOf = challenge => challenge.modifiers.map(name).join(daily.and);
/** The game's lower-case copy, with capitals starting each sentence. */
const sentence = text => text.replace(/(^|[.!?]\s+)([a-z])/g, (_, start, letter) => start + letter.toUpperCase());

/** A whole page in the site's shell. */
function page({ title, description, canonical, current, body, noindex = false }) {
  const nav = [['/play', 'play'], ['/daily/', 'daily'], ['/how-to-play', 'how to play']]
    .map(([href, label]) => `<a href="${href}"${href === current ? ' aria-current="page"' : ''}>${label}</a>`).join('\n    ');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(title)}</title>
<meta name="description" content="${escape(description)}">
<link rel="canonical" href="${ORIGIN}${canonical}">${noindex ? '\n<meta name="robots" content="noindex">' : ''}
<meta name="theme-color" content="#18181A">
<link rel="icon" href="/img/icon-192.png">
<link rel="apple-touch-icon" href="/img/icon-180.png">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Hexgen">
<meta property="og:title" content="${escape(title)}">
<meta property="og:description" content="${escape(description)}">
<meta property="og:url" content="${ORIGIN}${canonical}">
<meta property="og:image" content="${ORIGIN}/img/og.png">
<meta name="twitter:card" content="summary_large_image">
<link rel="preload" href="/fonts/DialhexArchivoExpanded-ExtraBold.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/site.css">
</head>
<body>
<main>
  <nav class="topbar">
    <a class="mark" href="/">HEXGEN</a>
    ${nav}
  </nav>
${body}
</main>
<footer>
  <span>© 2026 Adam Tilley</span>
  <a href="/">home</a>
  <a href="/support">support</a>
  <a href="/privacy">privacy</a>
</footer>
</body>
</html>
`;
}

/** A modifier as a card: help or twist, its name and what it does. */
const modifierCard = modifier => `<div class="card"><span class="tag">${isHelp(modifier) ? daily.helps.replace(/s$/, '') : daily.twists.replace(/s$/, '')}</span><h3>${escape(name(modifier))}</h3><p>${escape(sentence(daily.modifiers[modifier].detail))}</p></div>`;

const HOW_IT_WORKS = `<p>The daily is a three-minute sprint, the same for everyone until midnight UTC: everyone gets the same triangles, in the same order, with one rule change, or a help and a twist together. The next three triangles show under the clock, and pausing hides the board. A new one starts every day at midnight UTC.</p>`;

// ===== Daily pages =====

function dayPage(day, today) {
  const challenge = dailyChallenge(day);
  const isToday = day === today;
  const date = longDate(day);
  const rules = rulesOf(challenge);
  const label = isToday ? "today's daily" : 'play this daily';
  const prev = day > FIRST_DAY ? `<a href="/daily/${iso(day - 1)}">← ${escape(longDate(day - 1))}</a>` : '<span></span>';
  const next = day < today ? `<a href="/daily/${iso(day + 1)}">${escape(longDate(day + 1))} →</a>` : '<span></span>';
  const body = `
  <header class="page-head">
    <span class="tag">daily #${number(day)}${isToday ? ' · today' : ''}</span>
    <h1>the daily for ${escape(date.toLowerCase())}.</h1>
    <p class="lede">${escape(sentence(rules))}. ${challenge.modifiers.length > 1 ? 'A help and a twist together' : 'One rule change'}, on a three-minute sprint that was the same for everyone on ${escape(date)}.</p>
    <div class="actions"><a class="button primary" href="/play?daily=${iso(day)}">${label}</a><a class="button" href="/daily/">the archive</a></div>
  </header>

  <section>
    <h2>${challenge.modifiers.length > 1 ? 'the rule changes' : 'the rule change'}</h2>
    <div class="grid">${challenge.modifiers.map(modifierCard).join('')}</div>
  </section>

  <section class="prose">
    <h2>how the daily works</h2>
    ${HOW_IT_WORKS}
    ${isToday ? '' : `<p>Playing an earlier day deals it exactly as it was. Archive games aren't kept, and don't count toward your streak.</p>`}
  </section>

  <section class="pager">${prev}${next}</section>`;
  return page({
    title: `Hexgen daily #${number(day)}, ${date}: ${sentence(rules)}`,
    description: `The Hexgen daily puzzle for ${date}: a three-minute hexagon sprint with ${rules}. Play it free in your browser.`,
    canonical: `/daily/${iso(day)}`,
    current: '/daily/',
    body,
  });
}

function archivePage(today) {
  const challenge = dailyChallenge(today);
  const days = [];
  for (let day = today; day >= FIRST_DAY; day--) {
    days.push(`<li><a href="/daily/${iso(day)}"><span>#${number(day)} · ${escape(longDate(day))}${day === today ? ' · today' : ''}</span><span class="rules">${escape(rulesOf(dailyChallenge(day)))}</span></a></li>`);
  }
  const allModifiers = Object.keys(daily.modifiers);
  const body = `
  <header class="page-head">
    <span class="tag">the daily dial</span>
    <h1>a new hexagon puzzle every day.</h1>
    <p class="lede">One three-minute sprint a day, the same for everyone, with a twist in the rules. Today: ${escape(rulesOf(challenge))}.</p>
    <div class="actions"><a class="button primary" href="/play?daily=${iso(today)}">play today's daily</a><a class="button" href="/how-to-play">how to play</a></div>
  </header>

  <section class="prose">
    <h2>how it works</h2>
    ${HOW_IT_WORKS}
    <p>Every past daily is below, dealt exactly as it was on the day. Play any of them as often as you like.</p>
  </section>

  <section>
    <h2>every rule change</h2>
    <p class="dim">Helps make the game easier or score more. Twists make it harder or stranger. They only ever turn up in the daily.</p>
    <div class="grid">${allModifiers.map(modifierCard).join('')}</div>
  </section>

  <section>
    <h2>the archive</h2>
    <ol class="days">${days.join('\n    ')}</ol>
  </section>`;
  return page({
    title: 'The Hexgen daily: a free hexagon puzzle every day, with archive',
    description: `A new three-minute hexagon puzzle every day, the same for everyone, with a twist in the rules. Today: ${rulesOf(challenge)}. Play free in your browser, plus every past daily.`,
    canonical: '/daily/',
    current: '/daily/',
    body,
  });
}

// ===== How to play =====

function howToPage() {
  const howTo = copy.howTo;
  const only = { tvos: ' (Apple TV)', ios: ' (iPhone and iPad)' };
  const sections = howTo.sections
    .filter(section => section.id !== 'controls')
    .map(section => {
      const rules = howTo.rules.filter(rule => rule.section === section.id);
      return `
  <section>
    <h2>${escape(section.label.toLowerCase())}</h2>
    <p class="dim">${escape(sentence(section.lead))}</p>
    <div class="grid">${rules.map(rule => `<div class="card"><h3>${escape(rule.title.replace(/\.$/, ''))}${only[rule.only] ?? ''}</h3><p>${escape(sentence(rule.body))}</p></div>`).join('')}</div>
  </section>`;
    }).join('');
  const body = `
  <header class="page-head">
    <span class="tag">how to play</span>
    <h1>turn six. make one.</h1>
    <p class="lede">Triangles fall into a six-sided bin. Grab any point where six triangles meet and turn them round it. Get all six to one colour and they close into a hex and clear. Fill the bin and the game is over.</p>
    <div class="actions"><a class="button primary" href="/play">play now</a><a class="button" href="/daily/">today's daily</a></div>
  </header>
${sections}

  <section>
    <h2>controls</h2>
    <div class="grid">
      <div class="card"><h3>touch</h3><p>Tap a spot to move the dial there, tap the dial to turn it. A two-finger twist on the board turns it either way.</p></div>
      <div class="card"><h3>keyboard</h3><p>WASD or the arrow keys move the dial. Q and E turn it.</p></div>
      <div class="card"><h3>controller</h3><p>Xbox, PlayStation and other controllers: the d-pad or left stick moves, A or cross turns, X or square turns back.</p></div>
    </div>
  </section>

  <section>
    <h2>the daily's rule changes</h2>
    <div class="grid">${Object.keys(daily.modifiers).map(modifierCard).join('')}</div>
  </section>`;
  return page({
    title: 'How to play Hexgen: rules, scoring, modes and controls',
    description: 'How to play Hexgen, the hexagon puzzle: turn six triangles round a point to make a hex of one colour. Scoring, glowing pieces, every mode and the daily rule changes.',
    canonical: '/how-to-play',
    current: '/how-to-play',
    body,
  });
}

// ===== Write =====

const today = todayNumber();
fs.mkdirSync(path.join(out, 'daily'), { recursive: true });
fs.writeFileSync(path.join(out, 'daily', 'index.html'), archivePage(today));
for (let day = FIRST_DAY; day <= today; day++) {
  fs.writeFileSync(path.join(out, 'daily', `${iso(day)}.html`), dayPage(day, today));
}
fs.writeFileSync(path.join(out, 'how-to-play.html'), howToPage());

const urls = ['/', '/play', '/daily/', '/how-to-play', '/support', '/privacy'];
// Hand-written guides, if the deploy copied any
const guides = path.join(out, 'guides');
if (fs.existsSync(guides)) {
  for (const file of fs.readdirSync(guides).filter(f => f.endsWith('.html')).sort()) urls.push(`/guides/${file.slice(0, -5)}`);
}
for (let day = today; day >= FIRST_DAY; day--) urls.push(`/daily/${iso(day)}`);
fs.writeFileSync(path.join(out, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(url => `  <url><loc>${ORIGIN}${url}</loc></url>`).join('\n')}
</urlset>
`);
console.log(`wrote ${today - FIRST_DAY + 1} daily pages, the archive, how-to-play and a ${urls.length}-URL sitemap to ${out}`);
