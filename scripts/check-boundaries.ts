import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const defaultRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));
const ignoredDirectories = new Set(['.git', 'node_modules', 'dist', 'coverage', '.superpowers']);
const forbidden: readonly [RegExp, string][] = [
  [new RegExp(['https://api.', 'richisme.xyz/v1/catalog/search'].join('')), 'private upstream catalog endpoint'],
  [/\b(?:api[_-]?key|client[_-]?secret|access[_-]?token)\s*[:=]\s*['"][^'"]+/i, 'embedded credential assignment'],
  [/authorization\s*[:=]\s*['"]bearer\s+/i, 'embedded bearer token'],
  [new RegExp(['\u4f63\u91d1', 'com' + 'mission', 'settle' + 'ment'].join('|'), 'i'), ['share', ' tracking behavior'].join('')],
];

export function scanRepositoryBoundaries(root = defaultRoot): string[] {
  const violations: string[] = [];
  for (const absolute of listTextFiles(root)) {
    const path = relative(root, absolute).replaceAll('\\', '/');
    const text = readFileSync(absolute, 'utf8');
    for (const [pattern, reason] of forbidden) if (pattern.test(text)) violations.push(`${path}: ${reason}`);
    if (isEnvStyleFile(path) && hasUnquotedCredentialAssignment(text)) violations.push(`${path}: embedded credential assignment`);
  }
  return violations;
}

function isEnvStyleFile(path: string): boolean {
  return path.split('/').at(-1)?.startsWith('.env') ?? false;
}

function hasUnquotedCredentialAssignment(text: string): boolean {
  const assignments = text.matchAll(/^\s*(?:export\s+)?(?:[a-z][a-z0-9]*[_-])*(?:api[_-]?(?:key|secret)|client[_-]?secret|access[_-]?token|jwt[_-]?secret|secret|token|password)(?:[_-][a-z0-9]+)*\s*=\s*([^#\r\n]*)$/gim);
  for (const assignment of assignments) {
    const value = stripMatchingQuotes(assignment[1].trim());
    if (value.length === 0) continue;
    if (/^(?:your|replace|change|example|placeholder)[-_a-z0-9]*$/i.test(value)) continue;
    if (/^(?:<[^>]+>|\$\{[^}]+\})$/.test(value)) continue;
    return true;
  }
  return false;
}

function stripMatchingQuotes(value: string): string {
  const first = value.at(0);
  return first && (first === '"' || first === "'") && value.at(-1) === first ? value.slice(1, -1).trim() : value;
}

function listTextFiles(root: string, directory = root): string[] {
  if (!existsSync(directory)) return [];
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const absolute = resolve(directory, entry.name);
    if (entry.isDirectory()) return ignoredDirectories.has(entry.name) ? [] : listTextFiles(root, absolute);
    if (!entry.isFile() || !isTextFile(absolute)) return [];
    return [absolute];
  });
}

function isTextFile(path: string): boolean {
  const bytes = readFileSync(path);
  if (bytes.includes(0)) return false;
  const preview = bytes.subarray(0, Math.min(bytes.byteLength, 8_192));
  for (const value of preview) if (value < 9 || (value > 13 && value < 32)) return false;
  try { new TextDecoder('utf-8', { fatal: true }).decode(preview); return true; } catch { return false; }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const violations = scanRepositoryBoundaries();
  if (violations.length > 0) {
    console.error(violations.join('\n'));
    process.exitCode = 1;
  }
}
