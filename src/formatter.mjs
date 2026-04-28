/**
 * formatter.mjs
 * Markdown / JSON 格式化
 */

import { formatUtcTime, formatLocalXTime } from './time-formatter.mjs';

export function formatMarkdown(handle, posts, { fetchedAt, limit } = {}) {
  const lines = [];
  lines.push(`## @${handle} 的最新 X 动态（${posts.length} 条）`);
  lines.push('');
  for (const post of posts) {
    const utc = formatUtcTime(post.published_at);
    const local = formatLocalXTime(post.published_at);
    const time = utc && local ? `${utc} / ${local}` : (utc || local || '未知时间');
    const textPreview = post.text
      ? post.text.replace(/\n/g, ' ').slice(0, 280) + (post.text.length > 280 ? '…' : '')
      : '';
    lines.push(`- **${time}** — ${textPreview} — [链接](${post.url})`);
    if (post.translation) {
      const transPreview = post.translation.replace(/\n/g, ' ').slice(0, 280) + (post.translation.length > 280 ? '…' : '');
      lines.push(`  - 译文：${transPreview}`);
    }
  }
  lines.push('');
  return lines.join('\n');
}

export function formatJson({ exitCode, success, handle, fetchedAt, count, limit, posts, warnings, errors, meta }) {
  return JSON.stringify({
    exit_code: exitCode,
    success,
    handle,
    fetched_at: fetchedAt,
    count,
    limit,
    posts,
    warnings: warnings || [],
    errors: errors || [],
    meta: {
      fetchers_tried: meta.fetchers_tried || [],
      fetcher_used: meta.fetcher_used || null,
    },
  }, null, 2);
}
