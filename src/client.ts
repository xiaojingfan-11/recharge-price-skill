export type RechargeQuery = {
  keyword?: string;
  brand?: string;
  tier?: string;
  productLine?: string;
  duration?: '3小时' | '天卡' | '周卡' | '月卡' | '季卡' | '半年卡' | '年卡' | '三年卡' | 'unknown';
  deviceScope?: 'mobile' | 'tv' | 'all-platform' | 'unknown';
  budgetMinor?: number;
  limit?: number;
};

export type RechargeApiClientOptions = {
  baseUrl: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
};

export type RechargeCompareQuery = Pick<RechargeQuery, 'brand' | 'productLine' | 'tier' | 'duration' | 'deviceScope'> & { brand: string };

export class RechargeApiError extends Error {
  constructor(public readonly code: 'INVALID_INPUT' | 'TIMEOUT' | 'NETWORK_ERROR' | 'API_ERROR' | 'MALFORMED_RESPONSE', message: string) {
    super(message);
    this.name = 'RechargeApiError';
  }
}

const DEFAULT_TIMEOUT_MS = 12_000;

export class RechargeApiClient {
  private readonly searchEndpoint: URL;
  private readonly compareEndpoint: URL;
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;

  constructor(options: RechargeApiClientOptions) {
    const origin = createBaseOrigin(options.baseUrl);
    this.searchEndpoint = new URL('/v1/recharge/search', origin);
    this.compareEndpoint = new URL('/v1/recharge/compare', origin);
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  }

  async search(query: RechargeQuery): Promise<string> {
    const body = validateAndNormalizeQuery(query);
    return this.postForRenderedText(this.searchEndpoint, body);
  }

  async compare(query: RechargeCompareQuery): Promise<string> {
    const body = validateAndNormalizeQuery(query);
    if (!body.brand) throw new RechargeApiError('INVALID_INPUT', '请提供比价品牌。');
    delete body.keyword;
    delete body.budgetMinor;
    delete body.limit;
    return this.postForRenderedText(this.compareEndpoint, body);
  }

  private async postForRenderedText(endpoint: URL, body: RechargeQuery): Promise<string> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await this.fetchImpl(endpoint.toString(), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      if (!response.ok) throw new RechargeApiError('API_ERROR', `充值比价服务暂时不可用（HTTP ${response.status}）。`);
      const payload = await safelyParseJson(response);
      if (!isRenderedText(payload)) throw new RechargeApiError('MALFORMED_RESPONSE', '充值比价服务返回格式异常，请稍后重试。');
      return payload.renderedText;
    } catch (error) {
      if (error instanceof RechargeApiError) throw error;
      if (isAbortError(error) || controller.signal.aborted) throw new RechargeApiError('TIMEOUT', '充值比价查询超时，请稍后重试。');
      throw new RechargeApiError('NETWORK_ERROR', '充值比价服务暂时无法连接，请稍后重试。');
    } finally {
      clearTimeout(timer);
    }
  }
}

function createBaseOrigin(baseUrl: string): URL {
  let origin: URL;
  try { origin = new URL(baseUrl); } catch { throw new RechargeApiError('INVALID_INPUT', '充值比价服务地址无效。'); }
  if (origin.protocol !== 'https:') throw new RechargeApiError('INVALID_INPUT', '充值比价服务必须使用 HTTPS。');
  if (origin.username || origin.password) throw new RechargeApiError('INVALID_INPUT', '充值比价服务地址不能包含 credentials。');
  if (origin.search || origin.hash) throw new RechargeApiError('INVALID_INPUT', '充值比价服务地址不能包含查询参数或片段。');
  return new URL(origin.origin);
}

function validateAndNormalizeQuery(query: RechargeQuery): RechargeQuery {
  const body = Object.fromEntries(Object.entries(query).filter(([, value]) => value !== undefined && value !== '')) as RechargeQuery;
  const textKeys = ['keyword', 'brand', 'tier', 'productLine'] as const;
  for (const key of textKeys) {
    if (body[key] !== undefined && (!body[key]?.trim() || body[key]!.length > 120)) throw new RechargeApiError('INVALID_INPUT', '查询条件无效。');
    if (body[key]) body[key] = body[key]!.trim();
  }
  if (Object.keys(body).length === 0) throw new RechargeApiError('INVALID_INPUT', '请提供品牌、会员等级、时长或关键词。');
  if (body.budgetMinor !== undefined && (!Number.isSafeInteger(body.budgetMinor) || body.budgetMinor < 0)) throw new RechargeApiError('INVALID_INPUT', '预算金额无效。');
  if (body.limit !== undefined && (!Number.isSafeInteger(body.limit) || body.limit < 1 || body.limit > 20)) throw new RechargeApiError('INVALID_INPUT', '返回数量无效。');
  return body;
}

async function safelyParseJson(response: Response): Promise<unknown> {
  try { return await response.json(); } catch { throw new RechargeApiError('MALFORMED_RESPONSE', '充值比价服务返回格式异常，请稍后重试。'); }
}
function isRenderedText(value: unknown): value is { renderedText: string } {
  return typeof value === 'object' && value !== null && 'renderedText' in value
    && typeof (value as { renderedText?: unknown }).renderedText === 'string'
    && (value as { renderedText: string }).renderedText.length > 0;
}
function isAbortError(error: unknown): boolean { return error instanceof DOMException && error.name === 'AbortError'; }
