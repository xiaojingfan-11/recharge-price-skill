import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const publicFiles = ['SKILL.md', 'README.md', 'openapi.json'];
const sourceDirectories = ['src', 'scripts'];
const forbidden: readonly [RegExp, string][] = [
  [/https:\/\/api\.richisme\.xyz\/v1\/catalog\/search/i, 'private/upstream catalog endpoint'],
  [/\b(?:api[_-]?key|client[_-]?secret|access[_-]?token)\s*[:=]\s*['"][^'"]+/i, 'embedded credential assignment'],
  [/authorization\s*[:=]\s*['"]bearer\s+/i, 'embedded bearer token'],
  [/\b(?:佣金|commission|settlement)\b/i, 'commission or settlement logic'],
];

export function scanRepositoryBoundaries(): string[] {
  const violations: string[] = [];
  for (const path of [...publicFiles, ...sourceDirectories.flatMap(listFiles)].filter((path) => path !== 'scripts/check-boundaries.ts')) {
    const absolute = resolve(root, path);
    if (!existsSync(absolute)) continue;
    const text = readFileSync(absolute, 'utf8');
    for (const [pattern, reason] of forbidden) if (pattern.test(text)) violations.push(`${path}: ${reason}`);
  }
  return violations;
}

function listFiles(directory: string): string[] {
  const absolute = resolve(root, directory);
  if (!existsSync(absolute)) return [];
  return readdirSync(absolute, { withFileTypes: true }).flatMap((entry) => {
    const relative = `${directory}/${entry.name}`;
    return entry.isDirectory() ? listFiles(relative) : [relative];
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const violations = scanRepositoryBoundaries();
  if (violations.length > 0) {
    console.error(violations.join('\n'));
    process.exitCode = 1;
  }
}
