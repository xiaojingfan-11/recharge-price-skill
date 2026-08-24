import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, test } from 'vitest';

const read = (name: string) => readFileSync(resolve(import.meta.dirname, '..', name), 'utf8');

describe('category-based public positioning', () => {
  test.each(['视频会员', '音乐会员', '办公创作', '健身会员', '游戏加速器', '平台会员'])('%s is documented for users and agents', (label) => {
    expect(read('README.md')).toContain(label);
    expect(read('SKILL.md')).toContain(label);
  });

  test('keeps the category promise bounded and every query live', () => {
    const content = `${read('README.md')}\n${read('SKILL.md')}`;
    expect(content).toContain('按品类');
    expect(content).toContain('每次');
    expect(content).toContain('实时');
    expect(content).not.toContain('保证全网最低');
  });
});
