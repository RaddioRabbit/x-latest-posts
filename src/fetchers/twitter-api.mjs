/**
 * twitter-api.mjs
 * Twitter API v2 fetcher (Secondary)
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
    return { api_timeout_ms: 15000 };
  }
}
const config = loadConfig();

function toIsoUtc(date) {
  return date.toISOString();
}

export async function fetchTwitterApiV2(handle, limit = 20) {
  const bearerToken = process.env.TWITTER_BEARER_TOKEN || '';
  if (!bearerToken) {
    return {
      success: false,
      error: 'TWITTER_BEARER_TOKEN not configured',
      code: 'E102',
    };
  }

  const cleanedHandle = handle.replace(/^@/, '');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.api_timeout_ms || 15000);

  try {
    // Lookup user ID by username
    const lookupResp = await fetch(
      `https://api.twitter.com/2/users/by/username/${encodeURIComponent(cleanedHandle)}?user.fields=id`,
      {
        headers: { Authorization: `Bearer ${bearerToken}` },
        signal: controller.signal,
      },
    );
    if (!lookupResp.ok) {
      if (lookupResp.status === 404) {
        return {
          success: false,
          error: `twitter user not found: @${cleanedHandle}`,
          code: 'E003',
        };
      }
      return {
        success: false,
        error: `twitter api lookup failed: ${lookupResp.status}`,
        code: 'E102',
      };
    }
    const { data: userData } = await lookupResp.json();
    const userId = userData?.id;
    if (!userId) {
      return {
        success: false,
        error: 'twitter user not found',
        code: 'E003',
      };
    }

    // Fetch recent tweets
    const tweetsResp = await fetch(
      `https://api.twitter.com/2/users/${userId}/tweets?max_results=${Math.min(limit * 2, 100)}&tweet.fields=created_at,public_metrics,author_id,referenced_tweets`,
      {
        headers: { Authorization: `Bearer ${bearerToken}` },
        signal: controller.signal,
      },
    );
    if (!tweetsResp.ok) {
      return {
        success: false,
        error: `twitter api tweets failed: ${tweetsResp.status}`,
        code: 'E102',
      };
    }
    const { data: tweets } = await tweetsResp.json();
    if (!Array.isArray(tweets)) {
      return {
        success: false,
        error: 'invalid twitter api response',
        code: 'E102',
      };
    }

    const items = tweets.map((t) => {
      const publishedAt = new Date(t.created_at);
      const isRetweet = t.referenced_tweets?.some((r) => r.type === 'retweeted') || false;
      const isReply = t.referenced_tweets?.some((r) => r.type === 'replied_to') || false;
      return {
        externalId: t.id,
        title: (t.text || '').slice(0, 200),
        url: `https://x.com/${cleanedHandle}/status/${t.id}`,
        author: cleanedHandle,
        publishedAt: toIsoUtc(publishedAt),
        fetchedAt: toIsoUtc(publishedAt),
        articleText: t.text || '',
        discussionUrl: '',
        discussionText: '',
        rawContent: t,
        metadata: {
          source_type: 'twitter_feed',
          likes: t.public_metrics?.like_count || 0,
          replies: t.public_metrics?.reply_count || 0,
          retweets: t.public_metrics?.retweet_count || 0,
          quotes: t.public_metrics?.quote_count || 0,
        },
        flags: {
          is_pinned: false,
          is_reply: isReply,
          is_retweet: isRetweet,
        },
      };
    });

    return { success: true, items };
  } catch (error) {
    if (error.name === 'AbortError') {
      return {
        success: false,
        error: 'twitter api request timed out',
        code: 'E102',
      };
    }
    return {
      success: false,
      error: error.message,
      code: 'E102',
    };
  } finally {
    clearTimeout(timer);
  }
}
