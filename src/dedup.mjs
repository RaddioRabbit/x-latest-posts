/**
 * dedup.mjs
 * 去重 + 排序
 *
 * Twitter/X status IDs are Snowflake IDs that encode a precise millisecond timestamp.
 * We use the Snowflake timestamp for sorting because Nitter-derived published_at
 * values can have minute-level drift, causing wrong ordering for nearby tweets.
 */

const TWITTER_EPOCH = 1288834974657n;

function snowflakeToTimestampMs(id) {
  try {
    const bigintId = typeof id === 'bigint' ? id : BigInt(id);
    return Number((bigintId >> 22n) + TWITTER_EPOCH);
  } catch {
    return 0;
  }
}

export function deduplicateAndSort(posts, { preferFetcherOrder = ['twitter_api_v2', 'nitter', 'browser'] } = {}) {
  const map = new Map();
  for (const post of posts) {
    if (!post.id) continue;
    const existing = map.get(post.id);
    if (!existing) {
      map.set(post.id, post);
      continue;
    }
    // Prefer higher-priority fetcher or more complete metrics
    const existingPriority = preferFetcherOrder.indexOf(existing.source_fetcher);
    const newPriority = preferFetcherOrder.indexOf(post.source_fetcher);
    const keepNew = newPriority < existingPriority ||
      (newPriority === existingPriority && completenessScore(post) > completenessScore(existing));
    if (keepNew) {
      map.set(post.id, post);
    }
  }
  const unique = Array.from(map.values());
  unique.sort((a, b) => {
    // Primary: Snowflake ID timestamp (most accurate)
    const sa = snowflakeToTimestampMs(a.id);
    const sb = snowflakeToTimestampMs(b.id);
    if (sa && sb && sa !== sb) {
      return sb - sa;
    }
    // Fallback: published_at for non-Twitter sources or missing IDs
    const da = a.published_at ? new Date(a.published_at).getTime() : 0;
    const db = b.published_at ? new Date(b.published_at).getTime() : 0;
    if (!da && !db) return 0;
    if (!da) return 1;
    if (!db) return -1;
    return db - da;
  });
  return unique;
}

function completenessScore(post) {
  let score = 0;
  if (post.text) score += 1;
  if (post.published_at) score += 1;
  if (post.metrics?.likes != null) score += 1;
  if (post.metrics?.replies != null) score += 1;
  if (post.metrics?.retweets != null) score += 1;
  return score;
}
