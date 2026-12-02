import { spawnSync } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { loadIssues } from './cli.mjs';
import { publicURL, validateIssue } from './validate.mjs';

const sources = new Map([
  ['aquariumdrunkard.com', {name: 'Aquarium Drunkard', path: /^\/\d{4}\/\d{2}\/\d{2}\/[a-z0-9-]+\/$/}],
  ['daily.bandcamp.com', {name: 'Bandcamp Daily', path: /^\/(album-of-the-day|features|lists|best-of|tape-label-report|scene-report)\/[a-z0-9-]+$/}],
]);

// Each Wednesday starts one edition. Pushes and manual runs may retry that
// edition, but cannot overwrite it or republish links from the archive.
export function editionDate(now) {
  const day = new Date(now);
  if (!Number.isFinite(+day)) throw new Error('Invalid date');
  day.setUTCHours(0, 0, 0, 0);
  day.setUTCDate(day.getUTCDate() - (day.getUTCDay() + 4) % 7);
  return day.toISOString().slice(0, 10);
}

export function makeRoundup(items, existing, now) {
  const date = editionDate(now), slug = `${date}-weekly-crate-notes`;
  if (existing.some(issue => issue.slug === slug)) return null;
  const seen = new Set(existing.flatMap(issue => issue.entries.map(entry => entry.url)));
  const entries = [];
  const ordered = [...items].sort((a, b) => Date.parse(b.published) - Date.parse(a.published) || (a.url < b.url ? -1 : a.url > b.url ? 1 : 0));
  for (const item of ordered) {
    const timestamp = Date.parse(item.published);
    if (!Number.isFinite(timestamp) || timestamp > +now || timestamp < +now - 14 * 86400000) continue;
    try {
      publicURL(item.url);
      const url = new URL(item.url);
      const source = sources.get(url.hostname);
      if (!source || !source.path.test(url.pathname) || seen.has(item.url)) continue;
      const entry = {
        artist: source.name, title: item.title,
        description: `From the public ${source.name} feed, published ${new Date(timestamp).toISOString().slice(0, 10)}. Follow the link for the original music reporting and listening recommendations.`,
        url: item.url,
      };
      // Apply the same text, privacy and URL rules before any file is written.
      validateIssue({schema_version: 1, slug, date, title: 'Weekly crate notes', intro: 'Public music links.', audience: 'public', provenance: 'public-sources', entries: [entry]});
      entries.push(entry);
      seen.add(item.url);
      if (entries.length === 5) break;
    } catch { /* Skip unsafe or unsupported items without logging their text. */ }
  }
  if (!entries.length) return null;
  return validateIssue({
    schema_version: 1, slug, date, title: `Weekly crate notes · ${date}`,
    intro: 'Coffee on, a few new rabbit holes ready. This automatic link roundup gathers recent stories from public music feeds. The headlines and reporting belong to the credited sources; these are reading and listening leads, not original reviews. Dig in wherever something catches your ear.',
    audience: 'public', provenance: 'public-sources', entries,
  });
}

export async function publishRoundup(directory, items, now) {
  const issue = makeRoundup(items, await loadIssues(directory), now);
  if (!issue) return false;
  await writeFile(path.join(directory, `${issue.slug}.json`), JSON.stringify(issue, null, 2) + '\n', {flag: 'wx'});
  return true;
}

async function main() {
  if (process.argv.length !== 2) throw new Error('Unexpected arguments');
  const directory = 'content/issues', now = new Date();
  const existing = await loadIssues(directory);
  if (existing.some(issue => issue.slug === `${editionDate(now)}-weekly-crate-notes`)) {
    console.log('This week’s roundup is already saved.');
    return;
  }
  const feed = spawnSync('python3', [fileURLToPath(new URL('./feed.py', import.meta.url))], {encoding: 'utf8', timeout: 90000, maxBuffer: 3 * 1024 * 1024});
  if (feed.status !== 0) {
    const diagnostic = feed.stderr?.match(/^Public feed failure: [A-Za-z]+(?: HTTP \d{3})?\.$/m);
    if (diagnostic) console.error(diagnostic[0]);
    throw new Error('Feed unavailable');
  }
  console.log(await publishRoundup(directory, JSON.parse(feed.stdout), now) ? 'Saved a validated weekly roundup.' : 'No new eligible links; existing issues are unchanged.');
}
// Article-feed publishing was withdrawn: keep pure functions for regression tests.
// This also makes previously queued workflows harmless when they check out main.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.log('Article-feed publishing is disabled. No content was changed.');
}
