import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { scanRepositoryBoundaries } from '../scripts/check-boundaries.js';

describe('public repository boundaries', () => {
  test('contains no embedded SKU snapshot, secret assignment, share tracking behavior, or private endpoint', () => {
    expect(scanRepositoryBoundaries()).toEqual([]);
  });

  test('scans every text file while skipping ignored and binary files safely', () => {
    const root = mkdtempSync(join(tmpdir(), 'recharge-skill-boundary-'));
    try {
      mkdirSync(join(root, 'docs'));
      mkdirSync(join(root, 'node_modules'));
      writeFileSync(join(root, 'docs', 'note.txt'), `${['api', 'Key'].join('')} = 'should-be-detected'`);
      writeFileSync(join(root, 'docs', 'binary.dat'), Buffer.from([0, 1, 2, 3]));
      writeFileSync(join(root, 'node_modules', 'ignored.txt'), `${['api', 'Key'].join('')} = 'ignored'`);

      expect(scanRepositoryBoundaries(root)).toEqual(['docs/note.txt: embedded credential assignment']);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test('detects unquoted env secrets but accepts obvious placeholders', () => {
    const root = mkdtempSync(join(tmpdir(), 'recharge-skill-env-'));
    try {
      const key = ['API', '_KEY'].join('');
      writeFileSync(join(root, '.env'), `${key}=real-secret-value`);
      writeFileSync(join(root, '.env.example'), `${key}=your-api-key`);

      expect(scanRepositoryBoundaries(root)).toEqual(['.env: embedded credential assignment']);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test('detects prefixed and suffixed credential names while accepting placeholders', () => {
    const root = mkdtempSync(join(tmpdir(), 'recharge-skill-prefixed-env-'));
    try {
      writeFileSync(join(root, '.env.local'), [
        'JUTUIKE_API_KEY=real-secret',
        'RECHARGE_API_SECRET=real-secret',
        'JWT_SECRET=real-secret',
        'SUPPLIER_TOKEN=real-secret',
        'ADMIN_PASSWORD=real-secret',
      ].join('\n'));
      writeFileSync(join(root, '.env.example'), [
        'JUTUIKE_API_KEY=your-api-key',
        'RECHARGE_API_SECRET=<placeholder>',
        'JWT_SECRET=${JWT_SECRET}',
      ].join('\n'));

      expect(scanRepositoryBoundaries(root)).toEqual(['.env.local: embedded credential assignment']);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test('detects quoted prefixed secrets while accepting quoted placeholders', () => {
    const root = mkdtempSync(join(tmpdir(), 'recharge-skill-quoted-env-'));
    try {
      writeFileSync(join(root, '.env.production'), [
        'JUTUIKE_API_KEY="real-secret"',
        "JWT_SECRET='real-secret'",
      ].join('\n'));
      writeFileSync(join(root, '.env.example'), [
        'JUTUIKE_API_KEY="your-api-key"',
        "JWT_SECRET='${JWT_SECRET}'",
        'SUPPLIER_TOKEN="<placeholder>"',
      ].join('\n'));

      expect(scanRepositoryBoundaries(root)).toEqual(['.env.production: embedded credential assignment']);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
