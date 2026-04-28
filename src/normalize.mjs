/**
 * normalize.mjs
 * 统一数据规范化：将不同 fetcher 的输出转换为内部标准 Post 结构
 */

import { toLocalIso } from './time-formatter.mjs';

export function normalizePost(item, fetcherName) {
  const id = String(item.externalId || item.id || '');
  const url = item.url || (id ? `https://x.com/${item.author || 'i'}/status/${id}` : '');
  const text = item.articleText || item.text || item.title || '';
  const publishedAt = item.publishedAt || item.published_at || null;
  const author = (item.author || item.author_handle || '').replace(/^@/, '').toLowerCase();

  const metrics = {
    likes: item.metadata?.likes ?? item.metrics?.likes ?? null,
    replies: item.metadata?.replies ?? item.metrics?.replies ?? null,
    retweets: item.metadata?.retweets ?? item.metrics?.retweets ?? null,
    quotes: item.metadata?.quotes ?? item.metrics?.quotes ?? null,
  };

  const media = (item.media || []).map((m) => ({
    type: m.type || 'image',
    url: m.url,
  }));

  const flags = {
    is_reply: item.flags?.is_reply ?? false,
    is_retweet: item.flags?.is_retweet ?? false,
    is_pinned: item.flags?.is_pinned ?? false,
  };

  return {
    id,
    url,
    text,
    published_at: publishedAt,
    published_at_local: toLocalIso(publishedAt),
    author_handle: author,
    metrics,
    media,
    flags,
    source_fetcher: fetcherName,
  };
}

export function normalizePosts(items, fetcherName) {
  if (!Array.isArray(items)) return [];
  return items.map((item) => normalizePost(item, fetcherName));
}
