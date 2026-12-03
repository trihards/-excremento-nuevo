import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { editionDate, makeRoundup, publishRoundup } from '../src/roundup.mjs';
import { generate } from '../src/generate.mjs';

const now = new Date('2026-12-02T18:00:00Z');
const item = (n = 1) => ({title: `Synthetic discovery ${n}`, url: `https://daily.bandcamp.com/features/synthetic-${n}`, published: '2026-12-01T12:00:00+00:00'});
const parse = input => spawnSync('python3', [new URL('../src/feed.py', import.meta.url).pathname, '--parse'], {input, encoding: 'utf8'});
const rss = inner => `<rss version="2.0"><channel>${inner}</channel></rss>`;
const xmlItem = '<item><title>Synthetic &amp; sound</title><link>https://daily.bandcamp.com/features/synthetic</link><pubDate>Tue, 01 Dec 2026 12:00:00 -0000</pubDate><description>PRIVATE_SENTINEL</description></item>';

test('RSS extracts only public title, URL and date; never descriptions or authors', () => {
  const result = parse(rss(xmlItem));
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), [{title: 'Synthetic & sound', url: 'https://daily.bandcamp.com/features/synthetic', published: '2026-12-01T12:00:00+00:00'}]);
  assert.doesNotMatch(result.stdout, /PRIVATE_SENTINEL/);
});
test('RSS rejects malformed XML, DTDs, entities, wrong roots and oversized feeds', () => {
  for (const xml of ['<rss>', '<!DOCTYPE rss [<!ENTITY x "secret">]>' + rss(xmlItem), '<feed/>', '<!ENTITY x "secret">', ' '.repeat(2 * 1024 * 1024 + 1), rss(xmlItem).replace('Synthetic', '\u0000Synthetic')]) {
    const result = parse(xml); assert.notEqual(result.status, 0); assert.equal(result.stdout, '');
  }
});
test('RSS skips missing fields, invalid dates and nested title markup', () => {
  const result = parse(rss('<item><title>Incomplete</title></item>' + xmlItem.replace('Tue, 01 Dec 2026 12:00:00 -0000', 'bad') + xmlItem.replace('Synthetic &amp; sound', '<b>nested</b>')));
  assert.equal(result.status, 0); assert.deepEqual(JSON.parse(result.stdout), []);
});
test('editions roll over only on Wednesday UTC, including year boundaries', () => {
  assert.equal(editionDate(now), '2026-12-02');
  assert.equal(editionDate('2026-12-08T23:59:59Z'), '2026-12-02');
  assert.equal(editionDate('2026-12-09T00:00:00Z'), '2026-12-09');
  assert.equal(editionDate('2027-01-01T12:00:00Z'), '2026-12-30');
});
test('roundups are deterministic, capped at five, source credited and not reviews', () => {
  const items = Array.from({length: 8}, (_, i) => item(i));
  const a = makeRoundup(items, [], now), b = makeRoundup([...items].reverse(), [], now);
  assert.deepEqual(a, b); assert.equal(a.entries.length, 5);
  assert.match(a.intro, /not original reviews/);
  assert.ok(a.entries.every(e => e.artist === 'Bandcamp Daily'));
});
test('roundups exclude archive duplicates, stale/future dates, private text and off-source URLs', () => {
  const bad = [
    {...item(), published:'2026-12-03T00:00:00Z'}, {...item(), published:'2026-01-01T00:00:00Z'}, {...item(), published:'bad'},
    ...['https://evil.example/features/a', 'https://daily.bandcamp.com.evil.example/features/a', 'https://daily.bandcamp.com/features/a?tracking=yes', 'http://daily.bandcamp.com/features/a', 'https://daily.bandcamp.com/unsupported/a', 'https://daily.bandcamp.com/features/../a'].map(url => ({...item(), url})),
    {...item(), title:'Contact synthetic@example.org'}, {...item(), title:'bad\ntext'}, {...item(), title:'x'.repeat(161)},
  ];
  assert.equal(makeRoundup(bad, [], now), null);
  const prior = makeRoundup([item()], [], new Date('2026-12-01T18:00:00Z'));
  assert.equal(makeRoundup([item()], [prior], now), null);
  assert.equal(makeRoundup([item(), item()], [], now).entries.length, 1);
});
test('saving is idempotent and preserves an existing edition byte for byte', async t => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'roundup-'));
  t.after(() => rm(dir, {recursive:true, force:true}));
  assert.equal(await publishRoundup(dir, [item()], now), true);
  const filename = path.join(dir, (await readdir(dir))[0]), before = await readFile(filename, 'utf8');
  assert.equal(await publishRoundup(dir, [item(2)], now), false);
  assert.equal(await readFile(filename, 'utf8'), before);
});
test('no eligible links creates no empty issue', async t => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'roundup-'));
  t.after(() => rm(dir, {recursive:true, force:true}));
  assert.equal(await publishRoundup(dir, [], now), false);
  assert.deepEqual(await readdir(dir), []);
});
test('homepage contains latest listening links; hostile headlines stay escaped in HTML and RSS', () => {
  const issue = makeRoundup([{...item(), title:'<script>alert("synthetic")</script>'}], [], now);
  const files = generate([issue], 'https://example.org/');
  assert.match(files.get('index.html'), /Listen on Bandcamp/);
  assert.match(files.get('index.html'), /&lt;script&gt;/);
  for (const value of files.values()) assert.doesNotMatch(value, /<script>/);
  assert.match(files.get('rss.xml'), /&amp;lt;script&amp;gt;/);
});

test('Aquarium Drunkard articles receive correct credit and strict path checks', () => {
  const good = {...item(), url:'https://aquariumdrunkard.com/2026/12/01/synthetic-record/'};
  const issue = makeRoundup([good, {...good, url:'https://aquariumdrunkard.com/account/'}], [], now);
  assert.equal(issue.entries.length, 1);
  assert.equal(issue.entries[0].artist, 'Aquarium Drunkard');
  assert.match(issue.entries[0].description, /public Aquarium Drunkard feed/);
  assert.equal(makeRoundup([{...good,url:'https://aquariumdrunkard.com.evil.example/2026/12/01/synthetic-record/'}], [], now), null);
});
test('public feed fallback is bounded, handles empty feeds and propagates total failure', () => {
  const script = `
import sys
sys.path.insert(0, 'src')
import feed
calls=[]
def unavailable_then_ok(url):
    calls.append(url)
    if url == feed.FEEDS[0]: raise ValueError('synthetic failure')
    return [{'title':'Synthetic'}]
feed.fetch_one=unavailable_then_ok
assert feed.fetch_feed() == [{'title':'Synthetic'}]
assert calls == list(feed.FEEDS)
feed.fetch_one=lambda url: [] if url == feed.FEEDS[0] else [{'title':'Fallback'}]
assert feed.fetch_feed() == [{'title':'Fallback'}]
feed.fetch_one=lambda url: []
try:
    feed.fetch_feed()
except feed.FeedFormatError:
    pass
else:
    raise AssertionError('empty feeds must fail')
`;
  const result = spawnSync('python3', ['-c', script], {encoding:'utf8', cwd:new URL('../', import.meta.url)});
  assert.equal(result.status, 0, result.stderr);
});
