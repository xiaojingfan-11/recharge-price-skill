import { describe, expect, test } from 'vitest';
import { scanRepositoryBoundaries } from '../scripts/check-boundaries.js';

describe('public repository boundaries', () => {
  test('contains no embedded SKU snapshot, secret assignment, commission logic, or private endpoint', () => {
    expect(scanRepositoryBoundaries()).toEqual([]);
  });
});
