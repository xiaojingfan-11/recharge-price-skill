export type RechargeQuery = {
  category?: 'video' | 'music-audio' | 'office-creator' | 'fitness' | 'gaming-accelerator' | 'platform-membership' | 'other-digital';
  keyword?: string;
  brand?: string;
  tier?: string;
  productLine?: string;
  duration?: '3小时' | '可暂停110小时' | '天卡' | '周卡' | '月卡' | '季卡' | '半年卡' | '年卡' | '三年卡' | 'unknown';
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
  constructor(public readonly code: 'INVALID_INPUT' | 'TIMEOUT' | 'NETWORK_ERROR' | 'API_ERROR' | 'MALFORMED_RESPONSE' | 'RESPONSE_TOO_LARGE', message: string) {
    super(message);
    this.name = 'RechargeApiError';
  }
}

const DEFAULT_TIMEOUT_MS = 12_000;
const MAX_RESPONSE_BYTES = 128 * 1024;
const MAX_RENDERED_TEXT_LENGTH = 12_000;
const categories = new Set<NonNullable<RechargeQuery['category']>>(['video', 'music-audio', 'office-creator', 'fitness', 'gaming-accelerator', 'platform-membership', 'other-digital']);
const durations = new Set<NonNullable<RechargeQuery['duration']>>(['3小时', '可暂停110小时', '天卡', '周卡', '月卡', '季卡', '半年卡', '年卡', '三年卡', 'unknown']);
const deviceScopes = new Set<NonNullable<RechargeQuery['deviceScope']>>(['mobile', 'tv', 'all-platform', 'unknown']);
const searchKeys = new Set(['keyword', 'category', 'brand', 'tier', 'productLine', 'duration', 'deviceScope', 'budgetMinor', 'limit']);
const compareKeys = new Set(['brand', 'tier', 'productLine', 'duration', 'deviceScope']);

export class RechargeApiClient {
  private readonly discoverEndpoint: URL;
  private readonly searchEndpoint: URL;
  private readonly compareEndpoint: URL;
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;

  constructor(options: RechargeApiClientOptions) {
    const origin = createBaseOrigin(options.baseUrl);
    this.discoverEndpoint = new URL('/v1/recharge/discover', origin);
    this.searchEndpoint = new URL('/v1/recharge/search', origin);
    this.compareEndpoint = new URL('/v1/recharge/compare', origin);
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  }

  async discover(): Promise<string> {
    return this.postForRenderedText(this.discoverEndpoint, {});
  }

  async search(query: RechargeQuery): Promise<string> {
    const body = validateAndNormalizeQuery(query, searchKeys, false);
    return this.postForRenderedText(this.searchEndpoint, body);
  }

  async compare(query: RechargeCompareQuery): Promise<string> {
    const body = validateAndNormalizeQuery(query, compareKeys, true);
    return this.postForRenderedText(this.compareEndpoint, body);
  }

  private async postForRenderedText(endpoint: URL, body: RechargeQuery | Record<string, never>): Promise<string> {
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

function validateAndNormalizeQuery(query: RechargeQuery, allowedKeys: Set<string>, requireBrand: boolean): RechargeQuery {
  if (!isRecord(query)) throw new RechargeApiError('INVALID_INPUT', '查询条件无效。');
  const entries = Object.entries(query);
  if (entries.some(([key]) => !allowedKeys.has(key))) throw new RechargeApiError('INVALID_INPUT', '查询条件包含不支持的字段。');
  const body = Object.fromEntries(entries.filter(([, value]) => value !== undefined)) as RechargeQuery;
  const textKeys = ['keyword', 'brand', 'tier', 'productLine'] as const;
  for (const key of textKeys) {
    const maximum = key === 'keyword' ? 120 : 80;
    if (body[key] !== undefined && (typeof body[key] !== 'string' || !body[key]?.trim() || body[key]!.length > maximum)) throw new RechargeApiError('INVALID_INPUT', '查询条件无效。');
    if (body[key]) body[key] = body[key]!.trim();
  }
  if (Object.keys(body).length === 0) throw new RechargeApiError('INVALID_INPUT', '请提供品牌、会员等级、时长或关键词。');
  if (requireBrand && !body.brand) throw new RechargeApiError('INVALID_INPUT', '请提供比价品牌。');
  if (body.category !== undefined && !categories.has(body.category)) throw new RechargeApiError('INVALID_INPUT', '品类条件无效。');
  if (body.duration !== undefined && !durations.has(body.duration)) throw new RechargeApiError('INVALID_INPUT', '时长条件无效。');
  if (body.deviceScope !== undefined && !deviceScopes.has(body.deviceScope)) throw new RechargeApiError('INVALID_INPUT', '终端范围无效。');
  if (body.budgetMinor !== undefined && (!Number.isSafeInteger(body.budgetMinor) || body.budgetMinor < 0 || body.budgetMinor > 10_000_000)) throw new RechargeApiError('INVALID_INPUT', '预算金额无效。');
  if (body.limit !== undefined && (!Number.isSafeInteger(body.limit) || body.limit < 1 || body.limit > 20)) throw new RechargeApiError('INVALID_INPUT', '返回数量无效。');
  return body;
}

async function safelyParseJson(response: Response): Promise<unknown> {
  const contentLength = response.headers.get('content-length');
  if (contentLength && Number(contentLength) > MAX_RESPONSE_BYTES) throw responseTooLarge();
  const text = await readBoundedResponseText(response);
  try { return JSON.parse(text); } catch { throw new RechargeApiError('MALFORMED_RESPONSE', '充值比价服务返回格式异常，请稍后重试。'); }
}
function isRenderedText(value: unknown): value is { renderedText: string } {
  return typeof value === 'object' && value !== null && 'renderedText' in value
    && typeof (value as { renderedText?: unknown }).renderedText === 'string'
    && (value as { renderedText: string }).renderedText.length > 0
    && (value as { renderedText: string }).renderedText.length <= MAX_RENDERED_TEXT_LENGTH;
}
function isAbortError(error: unknown): boolean { return error instanceof DOMException && error.name === 'AbortError'; }
function isRecord(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null && !Array.isArray(value); }
function responseTooLarge(): RechargeApiError { return new RechargeApiError('RESPONSE_TOO_LARGE', '充值比价服务响应过大，请缩小查询范围后重试。'); }

async function readBoundedResponseText(response: Response): Promise<string> {
  if (!response.body) return '';
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_RESPONSE_BYTES) {
        await reader.cancel();
        throw responseTooLarge();
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const merged = new Uint8Array(bytes);
  let offset = 0;
  for (const chunk of chunks) { merged.set(chunk, offset); offset += chunk.byteLength; }
  return new TextDecoder('utf-8', { fatal: true }).decode(merged);
}
