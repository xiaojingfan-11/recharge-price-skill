import { describe, expect, test, vi } from 'vitest';
import { runCli } from '../src/cli.js';

describe('runCli', () => {
  test('reports invalid arguments through stderr without throwing or a stack trace', async () => {
    const stderr = vi.fn();
    const code = await runCli(['--bogus', 'x'], { client: { search: vi.fn(), compare: vi.fn() }, stdout: vi.fn(), stderr });

    expect(code).toBe(1);
    expect(stderr).toHaveBeenCalledWith('不支持的查询字段：bogus\n');
  });

  test('uses compare for an explicitly equivalent requirement', async () => {
    const compare = vi.fn().mockResolvedValue('服务端原文');
    const stdout = vi.fn();
    const code = await runCli(['--brand', 'QQ音乐', '--tier', '豪华绿钻', '--duration', '年卡', '--compare'], { client: { search: vi.fn(), compare }, stdout, stderr: vi.fn() });

    expect(code).toBe(0);
    expect(compare).toHaveBeenCalledWith({ brand: 'QQ音乐', tier: '豪华绿钻', duration: '年卡' });
    expect(stdout).toHaveBeenCalledWith('服务端原文');
  });

  test('passes a category query to the live search endpoint', async () => {
    const search = vi.fn().mockResolvedValue('服务端原文');
    const code = await runCli(['--category', 'fitness', '--limit', '5'], { client: { search, compare: vi.fn() }, stdout: vi.fn(), stderr: vi.fn() });

    expect(code).toBe(0);
    expect(search).toHaveBeenCalledWith({ category: 'fitness', limit: 5 });
  });
});
