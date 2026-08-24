import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, test } from 'vitest';

const openapi = JSON.parse(readFileSync(resolve(import.meta.dirname, '..', 'openapi.json'), 'utf8')) as Record<string, any>;

describe('public OpenAPI contract', () => {
  test('covers every backend public route and common error responses', () => {
    expect(Object.keys(openapi.paths).sort()).toEqual(['/healthz', '/v1/recharge/catalog', '/v1/recharge/compare', '/v1/recharge/search']);
    for (const route of ['/v1/recharge/catalog', '/v1/recharge/compare', '/v1/recharge/search']) {
      const operation = openapi.paths[route][route.endsWith('catalog') ? 'get' : 'post'];
      expect(Object.keys(operation.responses)).toEqual(expect.arrayContaining(['400', '413', '415', '429', '500', '503']));
    }
  });

  test('matches backend search limits and returns full public SKU facts', () => {
    const search = openapi.components.schemas.SearchRequest;
    expect(search.minProperties).toBe(1);
    expect(search.properties.keyword).toMatchObject({ minLength: 1, maxLength: 120 });
    expect(search.properties.brand).toMatchObject({ minLength: 1, maxLength: 80 });
    expect(search.properties.tier).toMatchObject({ minLength: 1, maxLength: 80 });
    expect(search.properties.productLine).toMatchObject({ minLength: 1, maxLength: 80 });
    expect(search.properties.budgetMinor).toMatchObject({ minimum: 0, maximum: 10_000_000 });
    expect(openapi.components.schemas.SearchResponse.required).toEqual(['items', 'observedAt', 'renderedText']);
    expect(openapi.components.schemas.PublicSku.required).toEqual(expect.arrayContaining(['id', 'title', 'description', 'purchaseUrl', 'availability']));
  });

  test('models every compare status as a discriminated response variant', () => {
    const variants = openapi.components.schemas.CompareResponse.oneOf;
    const statuses = variants.map((variant: any) => variant.properties.status.const).sort();
    expect(statuses).toEqual(['matched', 'needs_clarification', 'needs_confirmation', 'no_match']);
    expect(variants.find((variant: any) => variant.properties.status.const === 'matched').required).toEqual(expect.arrayContaining(['recommendation', 'alternatives', 'renderedText']));
    expect(variants.find((variant: any) => variant.properties.status.const === 'needs_clarification').required).toEqual(expect.arrayContaining(['missingDiscriminator', 'message', 'renderedText']));
  });
});
