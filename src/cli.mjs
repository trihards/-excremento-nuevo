import { readFile, readdir, lstat, realpath, mkdir, mkdtemp, writeFile, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateIssues } from './validate.mjs';
import { generate } from './generate.mjs';

export async function loadIssues(directory) {
  if (directory instanceof URL) directory = fileURLToPath(directory);
  if ((await lstat(directory)).isSymbolicLink()) throw new Error('Input directory cannot be a symlink');
  const entries = await readdir(directory, {withFileTypes: true});
  const issues = [];
  for (const entry of entries.sort((a,b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)) {
    if (entry.name === '.gitkeep' && entry.isFile()) continue;
    if (!entry.isFile() || !entry.name.endsWith('.json')) throw new Error('Issue directory may contain only JSON files');
    const file = path.join(directory, entry.name);
    if ((await lstat(file)).size > 256 * 1024) throw new Error('Issue exceeds size limit');
    let issue;
    try { issue = JSON.parse(await readFile(file, 'utf8')); } catch { throw new Error('Invalid issue JSON'); }
    issues.push(issue);
  }
  return validateIssues(issues);
}
export async function build(input, output, baseURL) {
  // Resolve existing ancestors to prevent source/output aliases via symlinks.
  const source = await realpath(input);
  const target = path.resolve(output);
  async function resolveMissing(directory) {
    try { return await realpath(directory); } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      return path.join(await resolveMissing(path.dirname(directory)), path.basename(directory));
    }
  }
  const parent = await resolveMissing(path.dirname(target));
  const canonicalTarget = path.join(parent, path.basename(target));
  if (source === canonicalTarget || source.startsWith(canonicalTarget + path.sep) || canonicalTarget.startsWith(source + path.sep)) throw new Error('Input and output must not overlap');
  try { await lstat(target); throw new Error('Output already exists; choose a fresh directory'); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  const files = generate(await loadIssues(input), baseURL);
  await mkdir(parent, {recursive: true});
  const stage = await mkdtemp(path.join(parent, '.excremento-build-'));
  try {
    for (const [file, content] of files) {
      const destination = path.join(stage, file);
      await mkdir(path.dirname(destination), {recursive: true});
      await writeFile(destination, content, 'utf8');
    }
    await rename(stage, target);
  } catch (error) { await rm(stage, {recursive: true, force: true}); throw error; }
  return files.size;
}
export async function main(args) {
  const [command, ...options] = args;
  if (!['validate', 'build'].includes(command)) throw new Error('Usage: node src/cli.mjs validate|build [--input content/issues] [--out dist] [--base-url https://your-domain/path/]');
  const opts = new Map();
  for (let i = 0; i < options.length; i += 2) {
    const key = options[i], value = options[i + 1];
    if (!['--input', '--out', '--base-url'].includes(key) || !value || value.startsWith('--') || opts.has(key)) throw new Error('Invalid or repeated option');
    opts.set(key, value);
  }
  const input = opts.get('--input') ?? 'content/issues';
  if (command === 'validate') {
    if (opts.has('--out') || opts.has('--base-url')) throw new Error('validate only accepts --input');
    console.log(`Validated ${(await loadIssues(input)).length} public issues.`);
  } else {
    if (!opts.has('--base-url')) throw new Error('build requires --base-url; no production URL is assumed');
    console.log(`Built ${await build(input, opts.get('--out') ?? 'dist', opts.get('--base-url'))} static files.`);
  }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2)).catch(() => {
  // Avoid exposing input values, local paths or raw parser errors in CI logs.
  console.error('Validation/build failed. Check schema, public-content rules, CLI options, and use a fresh output directory.');
  process.exitCode = 1;
});
