import { describe, expect, test, vi } from 'vitest';
import { RechargeApiClient, RechargeApiError, type RechargeCompareQuery, type RechargeQuery } from '../src/client.js';

const renderedText = '同规格比价结果：\n\n推荐：QQ音乐豪华绿钻年卡｜当前价128.48元';

function response(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

describe('RechargeApiClient', () => {
  test('discovers fresh category samples for every generic recharge trigger', async () => {
    const fetchImpl = vi.fn().mockImplementation(() => Promise.resolve(response({ renderedText })));
    const client = new RechargeApiClient({ baseUrl: 'https://charge-api.example.com/', fetchImpl });

    await client.discover();
    await client.discover();

    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(fetchImpl).toHaveBeenCalledWith('https://charge-api.example.com/v1/recharge/discover', expect.objectContaining({
      method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}',
    }));
  });

  test('posts validated search body to the public backend endpoint', async () => {
    const fetchImpl = vi.fn().mockImplementation(() => Promise.resolve(response({ renderedText })));
    const client = new RechargeApiClient({ baseUrl: 'https://charge-api.example.com/', fetchImpl });

    await client.search({ keyword: 'QQ音乐 年卡', limit: 5 });

    expect(fetchImpl).toHaveBeenCalledWith('https://charge-api.example.com/v1/recharge/search', expect.objectContaining({
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ keyword: 'QQ音乐 年卡', limit: 5 }),
    }));
  });

  test('supports explicit category searches for each reviewed recharge business line', async () => {
    const fetchImpl = vi.fn().mockImplementation(() => Promise.resolve(response({ renderedText })));
    const client = new RechargeApiClient({ baseUrl: 'https://charge-api.example.com/', fetchImpl });

    for (const category of ['video', 'music-audio', 'office-creator', 'fitness', 'gaming-accelerator', 'platform-membership'] as const) {
      await client.search({ category, limit: 5 });
    }

    expect(fetchImpl).toHaveBeenCalledTimes(6);
    expect(fetchImpl.mock.calls.map((call) => JSON.parse((call[1] as RequestInit).body as string))).toEqual([
      { category: 'video', limit: 5 },
      { category: 'music-audio', limit: 5 },
      { category: 'office-creator', limit: 5 },
      { category: 'fitness', limit: 5 },
      { category: 'gaming-accelerator', limit: 5 },
      { category: 'platform-membership', limit: 5 },
    ]);
  });

  test('makes a new network request for every query instead of reusing an answer', async () => {
    const fetchImpl = vi.fn().mockImplementation(() => Promise.resolve(response({ renderedText })));
    const client = new RechargeApiClient({ baseUrl: 'https://charge-api.example.com', fetchImpl });

    await client.search({ brand: 'QQ音乐', duration: '年卡' });
    await client.search({ brand: 'QQ音乐', duration: '年卡' });

    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  test('returns server renderedText verbatim without rewriting it', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(response({ renderedText }));
    const client = new RechargeApiClient({ baseUrl: 'https://charge-api.example.com', fetchImpl });

    await expect(client.search({ keyword: 'QQ音乐年卡' })).resolves.toBe(renderedText);
  });

  test('posts an explicit equivalent specification to the compare endpoint', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(response({ renderedText }));
    const client = new RechargeApiClient({ baseUrl: 'https://charge-api.example.com', fetchImpl });

    await expect(client.compare({ brand: 'QQ音乐', tier: '豪华绿钻', duration: '年卡' })).resolves.toBe(renderedText);

    expect(fetchImpl).toHaveBeenCalledWith('https://charge-api.example.com/v1/recharge/compare', expect.objectContaining({
      method: 'POST', body: JSON.stringify({ brand: 'QQ音乐', tier: '豪华绿钻', duration: '年卡' }),
    }));
  });

  test('rejects blank queries before making a request', async () => {
    const fetchImpl = vi.fn();
    const client = new RechargeApiClient({ baseUrl: 'https://charge-api.example.com', fetchImpl });

    await expect(client.search({ keyword: '   ' })).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  test('rejects non HTTPS origins and origins containing credentials', () => {
    expect(() => new RechargeApiClient({ baseUrl: 'http://charge-api.example.com' })).toThrow('HTTPS');
    expect(() => new RechargeApiClient({ baseUrl: 'https://key@charge-api.example.com' })).toThrow('credentials');
  });

  test('reports a timeout instead of returning an old answer', async () => {
    const fetchImpl = vi.fn().mockImplementation((_url: string, init: RequestInit) => new Promise((_resolve, reject) => {
      init.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
    }));
    const client = new RechargeApiClient({ baseUrl: 'https://charge-api.example.com', fetchImpl, timeoutMs: 1 });

    await expect(client.search({ keyword: 'QQ音乐' })).rejects.toMatchObject({ code: 'TIMEOUT' });
  });

  test('rejects malformed API payloads without inventing a result', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(response({ items: [] }));
    const client = new RechargeApiClient({ baseUrl: 'https://charge-api.example.com', fetchImpl });

    await expect(client.search({ keyword: 'QQ音乐' })).rejects.toMatchObject({ code: 'MALFORMED_RESPONSE' } satisfies Partial<RechargeApiError>);
  });

  test('rejects an oversized response before JSON parsing', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response(`{"renderedText":"${'x'.repeat(131_073)}"}`));
    const client = new RechargeApiClient({ baseUrl: 'https://charge-api.example.com', fetchImpl });

    await expect(client.search({ keyword: 'QQ音乐' })).rejects.toMatchObject({ code: 'RESPONSE_TOO_LARGE' });
  });

  test('rejects renderedText beyond the documented output bound', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(response({ renderedText: 'x'.repeat(12_001) }));
    const client = new RechargeApiClient({ baseUrl: 'https://charge-api.example.com', fetchImpl });

    await expect(client.search({ keyword: 'QQ音乐' })).rejects.toMatchObject({ code: 'MALFORMED_RESPONSE' });
  });

  test('rejects unknown fields and invalid backend enum values before requesting', async () => {
    const fetchImpl = vi.fn();
    const client = new RechargeApiClient({ baseUrl: 'https://charge-api.example.com', fetchImpl });

    await expect(client.search({ keyword: 'QQ音乐', unexpected: 'x' } as unknown as RechargeQuery)).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    await expect(client.search({ keyword: 'QQ音乐', duration: '两周' as RechargeQuery['duration'] })).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    await expect(client.search({ keyword: 'QQ音乐', deviceScope: 'desktop' as RechargeQuery['deviceScope'] })).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    await expect(client.search({ category: 'shopping' as RechargeQuery['category'] })).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    await expect(client.search({ keyword: 'QQ音乐', budgetMinor: 10_000_001 })).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    await expect(client.compare({ brand: 'QQ音乐', keyword: 'QQ音乐' } as unknown as RechargeCompareQuery)).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
