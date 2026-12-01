import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdtemp, mkdir, readdir, symlink, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { validateIssue, validateIssues, publicURL, checkSchema } from '../src/validate.mjs';
import { generate } from '../src/generate.mjs';
import { build, loadIssues, main } from '../src/cli.mjs';
const fixture = JSON.parse(await readFile(new URL('./fixtures/synthetic-issue.json', import.meta.url)));
const copy = () => structuredClone(fixture);
const base = 'https://example.org/music/';
async function temporary(t) {
  const dir = await mkdtemp(path.join(tmpdir(), 'excremento-test-'));
  t.after(() => rm(dir, {recursive:true, force:true}));
  return dir;
}
test('original handoff files remain byte-for-byte intact', async () => {
  for (const [file, expected, source] of [
    ['manual-handoff.json', 'e041bac606e2c9be529d775fae87ec37bd8f1843', 'interactive-chat'],
    ['scheduled-handoff.json', '0c5780aae677def57fb720a59b7c4232cba5ad85', 'scheduled-automation']
  ]) {
    const data = await readFile(new URL(file, import.meta.url));
    assert.equal(createHash('sha1').update(`blob ${data.length}\0`).update(data).digest('hex'), expected);
    assert.deepEqual(JSON.parse(data), {test:true, source, status:'ok'});
  }
});
test('valid synthetic issue satisfies schema', () => validateIssue(copy()));
const invalidMutations = {
  'missing title': x => delete x.title,
  'unknown conversation field': x => x.conversation = 'private',
  'unknown entry field': x => x.entries[0].email = 'hidden',
  'wrong version': x => x.schema_version = 2,
  'wrong date type': x => x.date = 20260107,
  'impossible date': x => x.date = '2026-02-30',
  'date missing zero': x => x.date = '2026-1-07',
  'non-leap February': x => x.date = '2025-02-29',
  'old date': x => x.date = '0000-01-01',
  'private audience': x => x.audience = 'private',
  'conversation provenance': x => x.provenance = 'private-chat',
  'path traversal': x => x.slug = '../secret',
  'empty title': x => x.title = '',
  'blank title': x => x.title = '   ',
  'long title': x => x.title = 'a'.repeat(161),
  'null entry': x => x.entries = [null],
  'empty entries': x => x.entries = [],
  'too many entries': x => x.entries = Array(31).fill(x.entries[0]),
  'entries object': x => x.entries = {},
  'duplicate URL': x => x.entries[1].url = x.entries[0].url,
  'email': x => x.intro = 'Contact synthetic@example.org',
  'phone': x => x.intro = 'Call 202-555-0199',
  'SSN pattern': x => x.intro = '000-00-0000',
  'private chat link': x => x.intro = 'https://chatgpt.com/c/synthetic',
  'token': x => x.intro = 'ghp_synthetic000000000000000',
  'XML control': x => x.intro = 'hello\u0000world',
  'XML noncharacter': x => x.intro = 'hello\uffffworld',
  'lone surrogate': x => x.intro = '\ud800'
};
for (const [label, mutate] of Object.entries(invalidMutations)) test(`rejects ${label}`, () => {
  const value = copy(); mutate(value); assert.throws(() => validateIssue(value));
});
const badURLs = ['http://example.org/', 'javascript:alert(1)', 'data:text/html,bad', '//example.org/', '/relative', 'https://user:pass@example.org/', 'https://example.org/?token=secret', 'https://example.org/#secret', 'https://example.org:8443/', 'https://localhost/', 'https://service.internal/', 'https://127.0.0.1/', 'https://2130706433/', 'https://[::1]/', 'https://github.com/private/repo', 'https://chatgpt.com/c/private', 'https://example.org/%0aevil', 'https://example.org/%250aevil', 'https://example.org/%ZZ', 'https://example.org/a b', 'https://example.org/" onclick="evil', 'https://example.org/\\evil', 'https://example.org./', 'https://example.org/a/../b', 'https://example.org/%3Ftoken', 'https://example.org/synthetic%40example.org'];
for (let i=0; i<badURLs.length; i++) test(`rejects unsafe URL case ${i+1}`, () => assert.throws(() => publicURL(badURLs[i])));
test('valid music URLs and leap date', () => {
  publicURL('https://open.spotify.com/album/synthetic'); publicURL('https://synthetic.bandcamp.com/album/fiction');
  const value = copy(); value.date = '2024-02-29'; validateIssue(value);
});
test('unsupported schema extensions fail closed', () => {
  assert.throws(() => checkSchema({type:'string', unknown:true}));
  assert.throws(() => checkSchema({type:'string', format:'email'}));
});
test('duplicate issue slugs rejected', () => assert.throws(() => validateIssues([copy(), copy()])));
test('stable date ordering and slug tie-break irrespective of input order', () => {
  const a=copy(), b=copy(), c=copy(); a.slug='alpha'; b.slug='beta'; c.slug='older'; c.date='2025-12-31';
  const first=generate([a,b,c],base); assert.deepEqual(first,generate([c,b,a],base));
  assert.deepEqual([...first.keys()].filter(x=>x.startsWith('issues/')),['issues/alpha/index.html','issues/beta/index.html','issues/older/index.html']);
  assert.match(first.get('rss.xml'),/<lastBuildDate>Wed, 07 Jan 2026 00:00:00 GMT/);
});
test('hostile text is escaped in HTML and nested RSS HTML; XML parses', () => {
  const value=copy(); value.title='<script>alert("x")</script> & café'; value.entries[0].description='<img src=x onerror="evil"> & \'quote\'';
  const files=generate([value],base), html=files.get(`issues/${value.slug}/index.html`), rss=files.get('rss.xml');
  assert.ok(html.includes('&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; café'));
  assert.ok(html.includes('&lt;img src=x onerror=&quot;evil&quot;&gt;')); assert.ok(rss.includes('&amp;lt;img'));
  assert.doesNotMatch(html,/<script|<img|<iframe/i);
  const parsed=spawnSync('python3',['-c','import sys,xml.etree.ElementTree as E; r=E.fromstring(sys.stdin.read()); assert r.tag=="rss"; d=r.find("channel/item/description").text; assert "&lt;img" in d; assert "<img" not in d'],{input:rss,encoding:'utf8'});
  assert.equal(parsed.status,0,parsed.stderr);
});
test('subpath hosting and feed URLs', () => {
  const files=generate([copy()],base); assert.ok(files.get('rss.xml').includes(`${base}issues/synthetic-signal/index.html`));
  assert.ok(files.get('rss.xml').includes(`${base}rss.xml`)); assert.ok(files.get('issues/synthetic-signal/index.html').includes('href="../../styles.css"'));
  assert.ok(files.get('index.html').includes('href="styles.css"')); assert.throws(()=>generate([],'https://example.org/music'));
});
test('empty archive has valid empty feed without invented date', () => {
  const files=generate([],base); assert.match(files.get('index.html'),/first dispatch/); assert.doesNotMatch(files.get('rss.xml'),/<item>|lastBuildDate/);
});
test('output allowlist excludes source, tests, scripts, embeds and analytics', () => {
  const files=generate([copy()],base);
  assert.deepEqual([...files.keys()],['index.html','issues/synthetic-signal/index.html','rss.xml','styles.css','robots.txt','_headers','.nojekyll']);
  for (const [name,content] of files) {
    assert.doesNotMatch(content,/<script|<iframe|<embed|<object|<img|@import|url\(/i,name);
    assert.doesNotMatch(content,/interactive-chat|scheduled-automation|manual-handoff|conversationId|trihards/);
  }
});
test('filesystem builds are byte deterministic and preserve source', async t => {
  const dir=await temporary(t), input=path.join(dir,'input'); await mkdir(input);
  const bytes=JSON.stringify(copy()); await writeFile(path.join(input,'issue.json'),bytes);
  const first=path.join(dir,'first'), second=path.join(dir,'second'); await build(input,first,base); await build(input,second,base);
  for (const [file,content] of generate([copy()],base)) {
    assert.equal(await readFile(path.join(first,file),'utf8'),content); assert.equal(await readFile(path.join(second,file),'utf8'),content);
  }
  assert.equal(await readFile(path.join(input,'issue.json'),'utf8'),bytes); await assert.rejects(build(input,first,base),/already exists/);
});
test('invalid batch leaves no partial output', async t => {
  const dir=await temporary(t), input=path.join(dir,'input'); await mkdir(input);
  await writeFile(path.join(input,'a.json'),JSON.stringify(copy())); await writeFile(path.join(input,'b.json'),'{private bad JSON');
  await assert.rejects(build(input,path.join(dir,'out'),base)); assert.deepEqual(await readdir(dir),['input']);
});
test('overlapping directories and symlink inputs rejected', async t => {
  const dir=await temporary(t), input=path.join(dir,'input'); await mkdir(input);
  await assert.rejects(build(input,path.join(input,'new','dist'),base),/overlap/); assert.deepEqual(await readdir(input),[]); await assert.rejects(build(input,dir,base),/overlap/);
  await writeFile(path.join(dir,'outside.json'),JSON.stringify(copy())); await symlink(path.join(dir,'outside.json'),path.join(input,'issue.json')); await assert.rejects(loadIssues(input));
});
test('production content empty; handoff folder is not an issue source', async () => {
  assert.deepEqual(await loadIssues(new URL('../content/issues/',import.meta.url)),[]); await assert.rejects(loadIssues(new URL('./',import.meta.url)));
});
test('CLI rejects ambiguous options and requires explicit base URL', async () => {
  await assert.rejects(main(['build'])); await assert.rejects(main(['build','--secret','value'])); await assert.rejects(main(['validate','--input','a','--input','b']));
});
test('CLI fails without echoing confidential values', async t => {
  const dir=await temporary(t); await writeFile(path.join(dir,'bad.json'),'{SYNTHETIC_PRIVATE_SENTINEL');
  const result=spawnSync(process.execPath,[new URL('../src/cli.mjs',import.meta.url).pathname,'validate','--input',dir],{encoding:'utf8'});
  assert.equal(result.status,1); assert.doesNotMatch(result.stdout+result.stderr,/SYNTHETIC_PRIVATE_SENTINEL/);
});
test('timezone and locale do not affect bytes', () => {
  const script=`import {generate} from './src/generate.mjs'; import {readFileSync} from 'node:fs'; console.log(JSON.stringify([...generate([JSON.parse(readFileSync('tests/fixtures/synthetic-issue.json','utf8'))],'https://example.org/')]));`;
  const run=tz=>spawnSync(process.execPath,['--input-type=module','-e',script],{cwd:new URL('../',import.meta.url),env:{...process.env,TZ:tz,LANG:tz==='UTC'?'C':'tr_TR.UTF-8'},encoding:'utf8'});
  const a=run('UTC'),b=run('Pacific/Honolulu'); assert.equal(a.status,0,a.stderr); assert.equal(b.status,0,b.stderr); assert.equal(a.stdout,b.stdout);
});
