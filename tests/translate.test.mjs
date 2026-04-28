import { describe, it } from 'node:test';
import assert from 'node:assert';
import { isChinese, translateText, translatePosts } from '../src/translate.mjs';

describe('isChinese', () => {
  it('returns true for mostly Chinese text', () => {
    assert.strictEqual(isChinese('这是一个测试'), true);
  });

  it('returns false for English text', () => {
    assert.strictEqual(isChinese('Hello world'), false);
  });

  it('returns false for mixed text with few CJK chars', () => {
    assert.strictEqual(isChinese('Hello world 你好'), false);
  });

  it('returns false for empty or non-string input', () => {
    assert.strictEqual(isChinese(''), false);
    assert.strictEqual(isChinese(null), false);
    assert.strictEqual(isChinese(undefined), false);
  });
});

describe('translateText', () => {
  it('skips translation for Chinese text', async () => {
    const result = await translateText('你好世界');
    assert.strictEqual(result.skipped, true);
    assert.strictEqual(result.translatedText, '');
  });

  it('returns empty for empty text', async () => {
    const result = await translateText('');
    assert.strictEqual(result.translatedText, '');
    assert.strictEqual(result.detectedSourceLanguage, '');
  });
});

describe('translatePosts', () => {
  it('adds translation field to posts', async () => {
    const posts = [
      { id: '1', text: 'Hello world' },
      { id: '2', text: '你好世界' },
    ];
    const results = await translatePosts(posts);
    assert.strictEqual(results.length, 2);
    assert.strictEqual(results[0].id, '1');
    assert.ok('translation' in results[0]);
    assert.strictEqual(results[1].id, '2');
    assert.strictEqual(results[1].translation, null);
  });

  it('returns empty array for non-array input', async () => {
    assert.deepStrictEqual(await translatePosts(null), []);
    assert.deepStrictEqual(await translatePosts(undefined), []);
    assert.deepStrictEqual(await translatePosts('string'), []);
  });
});
