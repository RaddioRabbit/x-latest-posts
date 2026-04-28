import { describe, it } from 'node:test';
import assert from 'node:assert';
import { normalizePost, normalizePosts } from '../src/normalize.mjs';

describe('normalizePost', () => {
  it('normalizes nitter-style item', () => {
    const item = {
      externalId: '123456',
      url: 'https://x.com/elonmusk/status/123456',
      author: 'elonmusk',
      publishedAt: '2026-04-15 08:00:00',
      articleText: 'Hello world',
      metadata: { likes: 10, replies: 2, retweets: 1 },
      flags: { is_reply: false, is_retweet: false, is_pinned: false },
    };
    const post = normalizePost(item, 'nitter');
    assert.strictEqual(post.id, '123456');
    assert.strictEqual(post.url, 'https://x.com/elonmusk/status/123456');
    assert.strictEqual(post.text, 'Hello world');
    assert.strictEqual(post.author_handle, 'elonmusk');
    assert.strictEqual(post.source_fetcher, 'nitter');
    assert.strictEqual(post.metrics.likes, 10);
  });

  it('normalizes browser-style item with missing fields', () => {
    const item = {
      id: '789',
      text: 'Browser post',
      author_handle: '@TestUser',
      published_at: '2026-04-15T08:00:00Z',
    };
    const post = normalizePost(item, 'browser');
    assert.strictEqual(post.id, '789');
    assert.strictEqual(post.author_handle, 'testuser');
    assert.strictEqual(post.text, 'Browser post');
    assert.strictEqual(post.source_fetcher, 'browser');
    assert.strictEqual(post.metrics.likes, null);
  });

  it('builds url from id when missing', () => {
    const item = {
      externalId: '999',
      author: 'paulg',
      articleText: 'No url',
    };
    const post = normalizePost(item, 'twitter_api_v2');
    assert.strictEqual(post.url, 'https://x.com/paulg/status/999');
  });
});

describe('normalizePosts', () => {
  it('returns empty array for non-array input', () => {
    assert.deepStrictEqual(normalizePosts(null, 'nitter'), []);
    assert.deepStrictEqual(normalizePosts(undefined, 'nitter'), []);
    assert.deepStrictEqual(normalizePosts('string', 'nitter'), []);
  });

  it('normalizes array of items', () => {
    const items = [
      { externalId: '1', articleText: 'A' },
      { externalId: '2', articleText: 'B' },
    ];
    const posts = normalizePosts(items, 'nitter');
    assert.strictEqual(posts.length, 2);
    assert.strictEqual(posts[0].id, '1');
    assert.strictEqual(posts[1].id, '2');
  });
});
