/**
 * nitter.mjs
 * Nitter RSS fetcher (Primary)
 */

import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

function loadConfig() {
  try {
    const __dirname = dirname(fileURLToPath(import.meta.url));
    const configPath = resolve(__dirname, '../../config/default.json');
    return JSON.parse(readFileSync(configPath, 'utf8'));
  } catch {
    return {
      nitter_instances: [
        'https://nitter.privacydev.net',
        'https://nitter.catsarch.com',
        'https://nitter.perennialte.ch',
      ],
      nitter_timeout_ms: 12000,
    };
  }
}
const config = loadConfig();

function formatSqliteDateTimeUtc(date) {
  const yyyy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(date.getUTCDate()).padStart(2, '0');
  const hh = String(date.getUTCHours()).padStart(2, '0');
  const mi = String(date.getUTCMinutes()).padStart(2, '0');
  const ss = String(date.getUTCSeconds()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${hh}:${mi}:${ss}`;
}

async function fetchText(url, { timeoutMs = 15000 } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      headers: {
        'User-Agent': 'x-latest-posts/1.0.0',
        'Accept': 'application/rss+xml,application/xml,text/xml,*/*',
      },
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`request failed: ${response.status}`);
    }
    return response.text();
  } catch (error) {
    if (error.name === 'AbortError') {
      throw new Error(`request timed out after ${timeoutMs}ms`);
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

function stripHtmlTags(html) {
  return (html || '')
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gis, ' ')
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gis, ' ')
    .replace(/<a\b[^>]*>(.*?)<\/a>/gis, '$1')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function parseRssItems(rssText, handle) {
  const items = [];
  const itemRegex = /<item>([\s\S]*?)<\/item>/g;
  let m;
  while ((m = itemRegex.exec(rssText)) !== null) {
    const chunk = m[1];
    const get = (tag) => {
      const r = new RegExp(`<${tag}[^>]*>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?<\\/${tag}>`);
      const match = chunk.match(r);
      return match ? match[1].trim() : '';
    };
    const title = get('title');
    if (title.startsWith('Pinned:')) continue;

    const link = get('link');
    const guid = get('guid');
    const pubDate = get('pubDate');
    const description = get('description');
    const creatorMatch = chunk.match(/<dc:creator>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\])?<\/dc:creator>/);
    const creator = creatorMatch ? creatorMatch[1].trim() : '';

    // Try to extract full text from description HTML (long tweets may be truncated in title)
    const descriptionText = stripHtmlTags(description);
    // Heuristic: remove trailing stats like "Replies: 10 Retweets: 5 Likes: 1.9万"
    const cleanDesc = descriptionText
      .replace(/\s*(?:Replies|Reply|Retweets|Retweet|Likes|Like|Quotes|Quote)\s*[:：]?\s*\d+(?:\.\d+)?[KkMmBb]?\s*$/gi, '')
      .replace(/\s{2,}/g, ' ')
      .trim();

    // Use description if it's clearly a superset of title (handles long tweets / threads)
    const articleText = (cleanDesc.length > title.length && (descriptionText.includes(title) || title.includes(cleanDesc.slice(0, Math.min(title.length, 30)))))
      ? cleanDesc
      : title;

    // Try to extract stats from description HTML
    const repliesMatch = descriptionText.match(/(?:Replies|Reply)\s*[:：]?\s*(\d+)/i) || description.match(/title="Replies">\s*<[^>]*>(\d+)/i);
    const retweetsMatch = descriptionText.match(/(?:Retweets|Retweet)\s*[:：]?\s*(\d+)/i) || description.match(/title="Retweets">\s*<[^>]*>(\d+)/i);
    const likesMatch = descriptionText.match(/(?:Likes|Like)\s*[:：]?\s*(\d+)/i) || description.match(/title="Likes">\s*<[^>]*>(\d+)/i);

    // Build canonical x.com URL
    let tweetUrl = guid || link || '';
    if (/^https?:\/\/nitter\./i.test(tweetUrl)) {
      tweetUrl = tweetUrl.replace(/^https?:\/\/nitter\.[^/]+/i, 'https://x.com');
    }
    if (!tweetUrl.includes('x.com') && !tweetUrl.includes('twitter.com')) {
      tweetUrl = '';
    }

    // Parse external id from URL
    let externalId = '';
    const statusMatch = (guid || '').match(/status\/(\d+)/) || (link || '').match(/status\/(\d+)/);
    if (statusMatch) {
      externalId = statusMatch[1];
      if (!tweetUrl) {
        tweetUrl = `https://x.com/${creator || handle || 'i'}/status/${externalId}`;
      }
    }

    // Parse date
    let publishedAt = null;
    if (pubDate) {
      const d = new Date(pubDate);
      if (!Number.isNaN(d.getTime())) {
        publishedAt = formatSqliteDateTimeUtc(d);
      }
    }

    items.push({
      externalId,
      title,
      url: tweetUrl || link || '',
      author: creator || handle || '',
      publishedAt,
      fetchedAt: publishedAt,
      articleText: title,
      discussionUrl: '',
      discussionText: '',
      rawContent: { title, link, guid, pubDate, description, creator },
      metadata: {
        source_type: 'twitter_feed',
        replies: Number(repliesMatch?.[1] || 0) || 0,
        retweets: Number(retweetsMatch?.[1] || 0) || 0,
        likes: Number(likesMatch?.[1] || 0) || 0,
      },
      flags: {
        is_pinned: false,
        is_reply: false,
        is_retweet: false,
      },
    });
  }
  return items;
}

export async function fetchNitterRss(handle, instances = config.nitter_instances, timeoutMs = config.nitter_timeout_ms) {
  const attempts = [];
  for (const base of instances) {
    const url = `${base.replace(/\/$/, '')}/${encodeURIComponent(handle)}/rss`;
    try {
      const text = await fetchText(url, { timeoutMs });
      if (!text.includes('<item>')) {
        throw new Error('rss feed empty');
      }
      const items = parseRssItems(text, handle);
      if (!items.length) {
        throw new Error('rss feed parsed but no items');
      }
      return { success: true, items, instance: base };
    } catch (err) {
      attempts.push(`${base}: ${err.message}`);
    }
  }
  return {
    success: false,
    error: `nitter unavailable for @${handle}; ${attempts.join(' | ')}`,
    code: 'E101',
    attempts,
  };
}
