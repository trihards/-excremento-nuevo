import { readFileSync } from 'node:fs';
import { isIP } from 'node:net';

export const issueSchema = JSON.parse(readFileSync(new URL('../schemas/issue.schema.json', import.meta.url), 'utf8'));
export class ValidationError extends Error {}
const fail = (path, message) => { throw new ValidationError(`${path}: ${message}`); };
// Deliberately conservative. Values are never echoed into diagnostics.
const privateText = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}|\b\d{3}-\d{2}-\d{4}\b|(?:\+\d[\d ().-]{7,}\d)|\b\d{3}[-. ]\d{3}[-. ]\d{4}\b|(?:chatgpt\.com|chat\.openai\.com|chatgpt-conversation:)|\b(?:sk-|ghp_|github_pat_)[A-Za-z0-9_-]{12,}/i;
const forbiddenHosts = /(?:^|\.)(?:localhost|local|internal|lan|test|invalid|onion|github\.com|githubusercontent\.com|chatgpt\.com|openai\.com)$/i;

export function publicURL(value, path = 'url') {
  if (typeof value !== 'string' || value.length > 2048 || /[^\x21-\x7e]|[\\<>"']/.test(value)) fail(path, 'expected a plain HTTPS URL');
  let url;
  try { url = new URL(value); } catch { fail(path, 'invalid URL'); }
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.port) fail(path, 'HTTPS only; credentials, queries, fragments and custom ports are forbidden');
  const host = url.hostname;
  if (isIP(host) || host.includes(':') || !host.includes('.') || host.endsWith('.') || forbiddenHosts.test(host) || !host.split('.').every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))) fail(path, 'expected a public DNS hostname');
  // Reject encoded controls, delimiters and privacy markers rather than normalizing them away.
  let decoded;
  try { decoded = decodeURIComponent(value); } catch { fail(path, 'invalid URL encoding'); }
  if (/[\x00-\x20\x7f\\<>"'@?#]/.test(decoded) || /%[0-9a-f]{2}/i.test(decoded) || privateText.test(decoded)) fail(path, 'unsafe or private URL');
  if (url.href !== value) fail(path, 'use the canonical URL spelling');
  return value;
}

export function publicText(value, path) {
  if (!value.trim() || /[\p{Cc}\p{Cs}]/u.test(value) || /[\uFFFE\uFFFF]/u.test(value)) fail(path, 'expected nonblank XML-safe text');
  if (privateText.test(value)) fail(path, 'possible personal or private data');
}

// This is the supported subset of JSON Schema used by issue.schema.json, not a
// general-purpose validator. Unknown schema keywords fail closed on every run.
const keywords = new Set(['$schema', 'title', 'type', 'additionalProperties', 'required', 'properties', 'const', 'minLength', 'maxLength', 'pattern', 'format', 'minItems', 'maxItems', 'items']);
export function checkSchema(schema) {
  for (const key of Object.keys(schema)) if (!keywords.has(key)) throw new Error(`Unsupported schema keyword: ${key}`);
  if (schema.format && !['date', 'public-https'].includes(schema.format)) throw new Error('Unsupported schema format');
  if (schema.type && !['object', 'array', 'string'].includes(schema.type)) throw new Error('Unsupported schema type');
  for (const child of Object.values(schema.properties ?? {})) checkSchema(child);
  if (schema.items) checkSchema(schema.items);
}
function validate(value, schema, path) {
  if ('const' in schema && value !== schema.const) fail(path, 'unexpected constant');
  if (schema.type === 'object') {
    if (!value || typeof value !== 'object' || Array.isArray(value)) fail(path, 'expected object');
    for (const key of schema.required ?? []) if (!Object.hasOwn(value, key)) fail(path, 'missing required field');
    for (const key of Object.keys(value)) {
      if (!Object.hasOwn(schema.properties, key)) fail(path, 'unknown field');
      validate(value[key], schema.properties[key], `${path}.${key}`);
    }
  } else if (schema.type === 'array') {
    if (!Array.isArray(value) || value.length < schema.minItems || value.length > schema.maxItems) fail(path, 'invalid array length');
    value.forEach((item, i) => validate(item, schema.items, `${path}[${i}]`));
  } else if (schema.type === 'string') {
    if (typeof value !== 'string') fail(path, 'expected string');
    const length = [...value].length;
    if (length < (schema.minLength ?? 0) || length > (schema.maxLength ?? Infinity)) fail(path, 'invalid text length');
    publicText(value, path);
    if (schema.pattern && !new RegExp(schema.pattern).test(value)) fail(path, 'invalid spelling');
    if (schema.format === 'public-https') publicURL(value, path);
    if (schema.format === 'date') {
      const parsed = new Date(`${value}T00:00:00.000Z`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value < '1970-01-01' || !Number.isFinite(+parsed) || parsed.toISOString().slice(0, 10) !== value) fail(path, 'expected a real YYYY-MM-DD date from 1970 onward');
    }
  }
}
export function validateIssue(issue) {
  checkSchema(issueSchema);
  validate(issue, issueSchema, 'issue');
  const links = issue.entries.map(entry => entry.url);
  if (new Set(links).size !== links.length) fail('issue.entries', 'duplicate source URL');
  return issue;
}
export function validateIssues(issues) {
  issues.forEach(validateIssue);
  if (new Set(issues.map(issue => issue.slug)).size !== issues.length) fail('issues', 'duplicate slug');
  const edition = issue => Number(issue.slug.match(/(?:^|-)issue-(\d+)$/)?.[1] ?? 0);
  return [...issues].sort((a, b) => a.date === b.date ? (edition(b) - edition(a) || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0)) : a.date > b.date ? -1 : 1);
}
