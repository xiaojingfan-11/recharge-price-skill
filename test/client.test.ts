import { describe, expect, test, vi } from 'vitest';
import { RechargeApiClient, RechargeApiError } from '../src/client.js';

const renderedText = '同规格比价结果：\n\n推荐：QQ音乐豪华绿钻年卡｜当前价128.48元';

function response(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

describe('RechargeApiClient', () => {
  test('posts validated search body to the public backend endpoint', async () => {
    const fetchImpl = vi.fn().mockImplementation(() => Promise.resolve(response({ renderedText })));
    const client = new RechargeApiClient({ baseUrl: 'https://charge-api.example.com/', fetchImpl });

    await client.search({ keyword: 'QQ音乐 年卡', limit: 5 });

    expect(fetchImpl).toHaveBeenCalledWith('https://charge-api.example.com/v1/recharge/search', expect.objectContaining({
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ keyword: 'QQ音乐 年卡', limit: 5 }),
    }));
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
});
