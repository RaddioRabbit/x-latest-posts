import { describe, it } from 'node:test';
import assert from 'node:assert';
import { deduplicateAndSort } from '../src/dedup.mjs';

describe('deduplicateAndSort', () => {
  it('removes duplicates by id keeping higher priority fetcher', () => {
    const posts = [
      { id: '1', published_at: '2026-04-15T08:00:00Z', source_fetcher: 'nitter', text: 'A', metrics: { likes: null } },
      { id: '1', published_at: '2026-04-15T08:00:00Z', source_fetcher: 'twitter_api_v2', text: 'A', metrics: { likes: 10 } },
    ];
    const result = deduplicateAndSort(posts);
    assert.strictEqual(result.length, 1);
    assert.strictEqual(result[0].source_fetcher, 'twitter_api_v2');
  });

  it('sorts by published_at descending', () => {
    const posts = [
      { id: '1', published_at: '2026-04-15T06:00:00Z', source_fetcher: 'nitter' },
      { id: '2', published_at: '2026-04-15T09:00:00Z', source_fetcher: 'nitter' },
      { id: '3', published_at: '2026-04-15T07:00:00Z', source_fetcher: 'nitter' },
    ];
    const result = deduplicateAndSort(posts);
    assert.deepStrictEqual(result.map(p => p.id), ['2', '3', '1']);
  });

  it('places items without published_at at the end', () => {
    const posts = [
      { id: '1', published_at: null, source_fetcher: 'browser' },
      { id: '2', published_at: '2026-04-15T07:00:00Z', source_fetcher: 'nitter' },
    ];
    const result = deduplicateAndSort(posts);
    assert.deepStrictEqual(result.map(p => p.id), ['2', '1']);
  });

  it('prefers more complete post when same fetcher', () => {
    const posts = [
      { id: '1', published_at: '2026-04-15T08:00:00Z', source_fetcher: 'nitter', text: 'A', metrics: { likes: null } },
      { id: '1', published_at: '2026-04-15T08:00:00Z', source_fetcher: 'nitter', text: 'A', metrics: { likes: 5, replies: 1, retweets: 2 } },
    ];
    const result = deduplicateAndSort(posts);
    assert.strictEqual(result.length, 1);
    assert.strictEqual(result[0].metrics.likes, 5);
  });

  it('returns empty array for empty input', () => {
    assert.deepStrictEqual(deduplicateAndSort([]), []);
  });
});
