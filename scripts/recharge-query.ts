import { RechargeApiClient, RechargeApiError, type RechargeQuery } from '../src/client.js';

const baseUrl = process.env.RECHARGE_API_BASE_URL ?? 'https://charge-api.richisme.xyz';
const query = parseArgs(process.argv.slice(2));

try {
  const text = await new RechargeApiClient({ baseUrl }).search(query);
  process.stdout.write(text);
} catch (error) {
  const message = error instanceof RechargeApiError ? error.message : '充值比价查询暂时不可用，请稍后重试。';
  process.stderr.write(`${message}\n`);
  process.exitCode = 1;
}

function parseArgs(args: string[]): RechargeQuery {
  const query: Record<string, string | number> = {};
  for (let index = 0; index < args.length; index += 2) {
    const flag = args[index];
    const value = args[index + 1];
    if (!flag?.startsWith('--') || value === undefined) throw new RechargeApiError('INVALID_INPUT', '用法：--keyword 或 --brand 等查询字段。');
    const key = flag.slice(2);
    if (!['keyword', 'brand', 'tier', 'productLine', 'duration', 'deviceScope', 'budgetMinor', 'limit'].includes(key)) throw new RechargeApiError('INVALID_INPUT', `不支持的查询字段：${key}`);
    query[key] = ['budgetMinor', 'limit'].includes(key) ? Number(value) : value;
  }
  return query as RechargeQuery;
}
