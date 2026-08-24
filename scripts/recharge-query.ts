import { RechargeApiClient } from '../src/client.js';
import { runCli } from '../src/cli.js';

const baseUrl = process.env.RECHARGE_API_BASE_URL ?? 'https://charge-api.richisme.xyz';
process.exitCode = await runCli(process.argv.slice(2), {
  createClient: () => new RechargeApiClient({ baseUrl }),
  stdout: (text) => process.stdout.write(text),
  stderr: (text) => process.stderr.write(text),
});
