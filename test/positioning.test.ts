import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, test } from 'vitest';

const read = (name: string) => readFileSync(resolve(import.meta.dirname, '..', name), 'utf8');

describe('category-based public positioning', () => {
  test.each([
    ['视频会员', 'video'],
    ['音乐会员', 'music-audio'],
    ['办公创作', 'office-creator'],
    ['健身会员', 'fitness'],
    ['游戏加速器', 'gaming-accelerator'],
    ['平台会员', 'platform-membership'],
  ])('%s maps deterministically to %s for users and agents', (label, category) => {
    expect(read('README.md')).toContain(label);
    expect(read('SKILL.md')).toContain(label);
    expect(read('README.md')).toContain(`\`${category}\``);
    expect(read('SKILL.md')).toContain(`\`${category}\``);
  });

  test('keeps the category promise bounded and every query live', () => {
    const content = `${read('README.md')}\n${read('SKILL.md')}`;
    expect(content).toContain('按品类');
    expect(content).toContain('每次');
    expect(content).toContain('实时');
    expect(content).not.toContain('保证全网最低');
  });

  test('documents UTF-8-safe validation on Windows', () => {
    expect(read('README.md')).toContain('python -X utf8');
  });
});
