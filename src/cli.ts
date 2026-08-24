import { RechargeApiClient, RechargeApiError, type RechargeCompareQuery, type RechargeQuery } from './client.js';

type RechargeClient = Pick<RechargeApiClient, 'search' | 'compare'>;
type CliOptions = {
  client?: RechargeClient;
  createClient?: () => RechargeClient;
  stdout: (text: string) => void;
  stderr: (text: string) => void;
};

export async function runCli(args: string[], options: CliOptions): Promise<number> {
  try {
    const { query, compare } = parseArgs(args);
    const client = options.client ?? options.createClient?.();
    if (!client) throw new RechargeApiError('INVALID_INPUT', '充值比价客户端未配置。');
    const text = compare
      ? await client.compare(query as RechargeCompareQuery)
      : await client.search(query);
    options.stdout(text);
    return 0;
  } catch (error) {
    const message = error instanceof RechargeApiError ? error.message : '充值比价查询暂时不可用，请稍后重试。';
    options.stderr(`${message}\n`);
    return 1;
  }
}

function parseArgs(args: string[]): { query: RechargeQuery; compare: boolean } {
  const query: Record<string, string | number> = {};
  let compare = false;
  for (let index = 0; index < args.length; index += 1) {
    const flag = args[index];
    if (flag === '--compare') { compare = true; continue; }
    if (!flag?.startsWith('--')) throw new RechargeApiError('INVALID_INPUT', '用法：--keyword 或 --brand 等查询字段。');
    const value = args[index + 1];
    if (value === undefined || value.startsWith('--')) throw new RechargeApiError('INVALID_INPUT', `缺少 ${flag} 的值。`);
    const key = flag.slice(2);
    if (!['keyword', 'category', 'brand', 'tier', 'productLine', 'duration', 'deviceScope', 'budgetMinor', 'limit'].includes(key)) throw new RechargeApiError('INVALID_INPUT', `不支持的查询字段：${key}`);
    query[key] = ['budgetMinor', 'limit'].includes(key) ? Number(value) : value;
    index += 1;
  }
  return { query: query as RechargeQuery, compare };
}
