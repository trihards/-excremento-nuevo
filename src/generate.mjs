import { publicURL, validateIssues } from './validate.mjs';

export const escape = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
const name = 'Excremento Nuevo';
const description = 'Independent music discoveries, one dispatch at a time.';
const csp = "default-src 'none'; style-src 'self'; base-uri 'none'; form-action 'none'; frame-src 'none'";
const css = `:root{color-scheme:light;--paper:#f4f5ed;--ink:#20291f;--accent:#bd341b}*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font:1.0625rem/1.65 Georgia,serif}a{color:inherit;text-underline-offset:.2em}a:hover{color:var(--accent)}a:focus-visible{outline:3px solid var(--accent);outline-offset:4px}header,main,footer{max-width:760px;margin:auto;padding:2rem 1.5rem}header{border-bottom:3px solid var(--ink)}header>a{font:bold 1rem system-ui;text-transform:uppercase;letter-spacing:.12em;text-decoration:none}nav{margin-top:1rem;font:1rem system-ui}h1{font-size:clamp(2.5rem,7vw,4.5rem);line-height:1.05;letter-spacing:-.04em;margin:.4em 0}h2{font-size:1.8rem;line-height:1.25}.entry h2{font-size:1.4rem;line-height:1.3}time,.eyebrow{font:.875rem system-ui;color:#525d4f}.intro{font-size:1.25rem}.entry,.issue{border-top:1px solid #889381;padding:1rem 0;margin-top:1.5rem}p{overflow-wrap:anywhere}footer{font:.875rem system-ui;border-top:1px solid #889381} .skip{position:absolute;left:-9999px}.skip:focus{position:static}ul{padding-left:1.25rem}\n`;
const serviceLabel = value => {
  const host = new URL(value).hostname.toLowerCase();
  const matches = domain => host === domain || host.endsWith('.' + domain);
  if (matches('spotify.com')) return 'Spotify';
  if (matches('bandcamp.com')) return 'Bandcamp';
  if (matches('music.youtube.com')) return 'YouTube Music';
  if (matches('youtube.com') || matches('youtu.be')) return 'YouTube';
  if (matches('music.apple.com')) return 'Apple Music';
  if (matches('soundcloud.com')) return 'SoundCloud';
  if (matches('tidal.com')) return 'TIDAL';
  if (matches('deezer.com')) return 'Deezer';
  return host.replace(/^www\./, '');
};
const entryHTML = entry => `<section class="entry"><h2>${escape(entry.artist)} — ${escape(entry.title)}</h2><p>${escape(entry.description)}</p><p><a href="${escape(entry.url)}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">Listen on ${escape(serviceLabel(entry.url))}</a></p></section>`;
function page(title, body, root, canonical) {
  return `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="${escape(csp)}"><title>${escape(title)} · ${name}</title><meta name="description" content="${description}"><link rel="canonical" href="${escape(canonical)}"><link rel="stylesheet" href="${root}styles.css"><link rel="alternate" type="application/rss+xml" title="${name}" href="${root}rss.xml"></head><body><a class="skip" href="#content">Skip to content</a><header><a href="${root}index.html">${name}</a><nav aria-label="Main"><a href="${root}index.html">Dispatches</a> · <a href="${root}rss.xml">RSS feed</a></nav></header><main id="content">${body}</main><footer>Music worth passing along. No tracking. No embeds.</footer></body></html>\n`;
}
export function generate(issues, baseURL) {
  publicURL(baseURL, 'base-url');
  if (!baseURL.endsWith('/')) throw new Error('base-url must end in /');
  const sorted = validateIssues(issues);
  const files = new Map();
  const urlFor = issue => `${baseURL}issues/${issue.slug}/index.html`;
  const cards = sorted.slice(1).map(issue => `<article class="issue"><time datetime="${issue.date}">${issue.date}</time><h2><a href="issues/${issue.slug}/index.html">${escape(issue.title)}</a></h2><p>${escape(issue.intro)}</p></article>`).join('\n');
  files.set('index.html', page('Dispatches', `<p class="eyebrow">THE MUSIC DISPATCH</p><h1>Good sounds.<br>Pass them on.</h1><p class="intro">${description}</p>${sorted.length ? `<article class="issue"><p class="eyebrow">LATEST DISPATCH · <time datetime="${sorted[0].date}">${sorted[0].date}</time></p><h2><a href="issues/${sorted[0].slug}/index.html">${escape(sorted[0].title)}</a></h2><p class="intro">${escape(sorted[0].intro)}</p>${sorted[0].entries.map(entryHTML).join('')}</article>${cards ? `<h2>More from the crate</h2>${cards}` : ''}` : '<p>The first dispatch is on its way.</p>'}`, '', baseURL));
  for (const issue of sorted) files.set(`issues/${issue.slug}/index.html`, page(issue.title, `<time datetime="${issue.date}">${issue.date}</time><h1>${escape(issue.title)}</h1><p class="intro">${escape(issue.intro)}</p>${issue.entries.map(entryHTML).join('\n')}`, '../../', urlFor(issue)));
  const rssDate = date => new Date(`${date}T00:00:00Z`).toUTCString();
  const items = sorted.map(issue => `<item><title>${escape(issue.title)}</title><link>${escape(urlFor(issue))}</link><guid isPermaLink="true">${escape(urlFor(issue))}</guid><pubDate>${rssDate(issue.date)}</pubDate><description>${escape(`<p>${escape(issue.intro)}</p>${issue.entries.map(entryHTML).join('')}`)}</description></item>`).join('\n');
  files.set('rss.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>${name}</title><link>${escape(baseURL)}</link><description>${description}</description><language>en</language><atom:link href="${escape(baseURL)}rss.xml" rel="self" type="application/rss+xml"/>${sorted.length ? `<lastBuildDate>${rssDate(sorted[0].date)}</lastBuildDate>` : ''}${items}</channel></rss>\n`);
  files.set('styles.css', css);
  files.set('robots.txt', 'User-agent: *\nAllow: /\n');
  // Hosts that support this file add framing protection to the HTML meta CSP.
  files.set('_headers', `/*\n  Content-Security-Policy: ${csp}; frame-ancestors 'none'\n  Referrer-Policy: no-referrer\n  X-Content-Type-Options: nosniff\n  X-Frame-Options: DENY\n`);
  files.set('.nojekyll', '');
  return files;
}
