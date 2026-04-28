import { describe, it } from 'node:test';
import assert from 'node:assert';
import { extractHandle, extractLimit, parseArgs } from '../src/parser.mjs';

describe('extractHandle', () => {
  it('extracts handle from x.com URL', () => {
    assert.strictEqual(extractHandle('获取 x.com/elonmusk 的最新帖子'), 'elonmusk');
    assert.strictEqual(extractHandle('https://x.com/paulg/status/123'), 'paulg');
  });

  it('extracts handle from twitter.com URL', () => {
    assert.strictEqual(extractHandle('看看 twitter.com/karpathy 的动态'), 'karpathy');
  });

  it('extracts handle from @username', () => {
    assert.strictEqual(extractHandle('看看 @karpathy 最近在 X 上发了什么'), 'karpathy');
    assert.strictEqual(extractHandle('@elonmusk 的最新消息'), 'elonmusk');
  });

  it('returns null for ambiguous Chinese names without handle', () => {
    assert.strictEqual(extractHandle('帮我搜一下马斯克的 x 的最新消息'), null);
  });

  it('extracts bare alphanumeric handle near keywords', () => {
    assert.strictEqual(extractHandle('查查 elonmusk 的推特'), 'elonmusk');
  });

  it('returns null for empty or non-string input', () => {
    assert.strictEqual(extractHandle(''), null);
    assert.strictEqual(extractHandle(null), null);
    assert.strictEqual(extractHandle(undefined), null);
  });
});

describe('extractLimit', () => {
  it('defaults to 20 with no number', () => {
    const result = extractLimit('帮我查一下某人在推特上的最新推文');
    assert.strictEqual(result.limit, 20);
    assert.strictEqual(result.truncated, false);
  });

  it('parses Arabic numerals', () => {
    const result = extractLimit('最新20条推文');
    assert.strictEqual(result.limit, 20);
    assert.strictEqual(result.truncated, false);
  });

  it('parses Chinese numerals', () => {
    const result = extractLimit('最新十条');
    assert.strictEqual(result.limit, 10);
    assert.strictEqual(result.truncated, false);
  });

  it('truncates above max', () => {
    const result = extractLimit('最新100条', 20, 50);
    assert.strictEqual(result.limit, 50);
    assert.strictEqual(result.truncated, true);
  });
});

describe('parseArgs', () => {
  it('parses all flags correctly', () => {
    const args = parseArgs(['node', 'script', '--handle', 'elonmusk', '--limit', '5', '--output', '/tmp/out', '--check', '--json', '--prefer-api', '--no-browser']);
    assert.strictEqual(args.handle, 'elonmusk');
    assert.strictEqual(args.limit, 5);
    assert.strictEqual(args.output, '/tmp/out');
    assert.strictEqual(args.check, true);
    assert.strictEqual(args.checkJson, true);
    assert.strictEqual(args.preferApi, true);
    assert.strictEqual(args.noBrowser, true);
  });

  it('parses positional query', () => {
    const args = parseArgs(['node', 'script', '帮我搜一下马斯克的 x 的最新消息']);
    assert.strictEqual(args.query, '帮我搜一下马斯克的 x 的最新消息');
  });
});
