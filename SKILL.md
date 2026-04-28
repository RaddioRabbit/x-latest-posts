---
name: x-latest-posts
description: Use when the user wants to get the latest posts/tweets from a specific X (Twitter) account. Trigger on phrases like "latest X posts", "某人的 X 最新消息", "twitter 最新动态", "x.com/xxx 的最新帖子", or any request mentioning a specific X handle and wanting recent tweets. This skill fetches, normalizes, deduplicates, and formats the output into structured JSON and Markdown.
---

# x-latest-posts

Fetch the latest posts from a specified X (Twitter) account with multi-source fallback (Nitter RSS → Twitter API v2 → Browser automation).

## Quick Reference

```bash
# Fetch latest posts for a handle
node scripts/fetch-x.mjs --handle elonmusk --limit 5

# Output to directory
node scripts/fetch-x.mjs --handle elonmusk --limit 10 --output ./out

# Prefer Twitter API v2
node scripts/fetch-x.mjs --handle elonmusk --prefer-api

# Disable browser fallback
node scripts/fetch-x.mjs --handle elonmusk --no-browser

# Preflight check
node scripts/fetch-x.mjs --check
node scripts/fetch-x.mjs --check --json
```

## Preconditions

- **Node.js**: 18+ required.
- **TWITTER_BEARER_TOKEN**: Optional but recommended for stability when using Twitter API v2.
- **Playwright**: Optional, only needed for browser fallback.
- **Browser cookies**: Optional; if available via `setup-browser-cookies`, may improve browser fallback success rate.

## Error Levels

| Code | Level | Meaning |
|------|-------|---------|
| E001 | FATAL | Node.js version too low |
| E002 | FATAL | Cannot parse X handle / all fetchers failed |
| E003 | FATAL | Target account not found or suspended |
| E004 | FATAL | Account is protected (requires login) |
| E101 | RECOVERABLE | All Nitter instances unavailable |
| E102 | RECOVERABLE | Twitter API quota exceeded or failed |
| E103 | RECOVERABLE | Browser fallback blocked by login wall or failed |
| E104 | RECOVERABLE | Some posts missing time/metrics |
| E201 | WARNING | Request limit exceeded 50, truncated |

Exit codes: `0` = success, `1` = fatal, `2` = recoverable (may have partial data), `3` = warning.

## Sub-Skill / CLI Contract

When invoking this skill from another skill or script, use the CLI directly:

```bash
node /path/to/x-latest-posts/scripts/fetch-x.mjs \
  --handle <username> \
  [--limit <n>] \
  [--output <dir>] \
  [--prefer-api] \
  [--no-browser]
```

- `--handle` (required): Target X username.
- `--limit` (optional): Number of posts, default `20`, max `50`.
- `--output` / `-o` (optional): Output directory. Writes `{handle}-latest-posts.json` and `{handle}-latest-posts.md`.
- `--prefer-api` (optional): Use Twitter API v2 before Nitter.
- `--no-browser` (optional): Disable Playwright browser fallback.

## Natural Language Parsing

If called without `--handle`, the first positional argument is treated as a natural language query:

- URLs like `x.com/xxx` or `twitter.com/xxx` extract the path username.
- `@xxx` extracts the handle.
- Phrases like "最新十条" or "最新20条" set the limit.

## Output Format

### JSON

```json
{
  "exit_code": 0,
  "success": true,
  "handle": "elonmusk",
  "fetched_at": "2026-04-15T08:30:00Z",
  "count": 5,
  "limit": 5,
  "posts": [
    {
      "id": "1901234567890123456",
      "url": "https://x.com/elonmusk/status/1901234567890123456",
      "text": "Starship update coming soon",
      "published_at": "2026-04-15T07:00:00Z",
      "published_at_local": "2026-04-15T15:00:00+08:00",
      "author_handle": "elonmusk",
      "metrics": { "likes": 12000, "replies": 800, "retweets": 2100, "quotes": 450 },
      "media": [],
      "flags": { "is_reply": false, "is_retweet": false, "is_pinned": false },
      "source_fetcher": "nitter"
    }
  ],
  "warnings": [],
  "errors": [],
  "meta": {
    "fetchers_tried": ["nitter"],
    "fetcher_used": "nitter"
  }
}
```

### Markdown

```markdown
## @elonmusk 的最新 X 动态（5 条）

- **2026-04-15 07:00:00 UTC / Apr 15, 2026 · 3:00 PM CST** — Starship update coming soon — [链接](https://x.com/elonmusk/status/1901234567890123456)
```

## Fetcher Priority & Fallback

Default order: Nitter RSS → Twitter API v2 → Browser automation.
With `--prefer-api`: Twitter API v2 → Nitter RSS → Browser automation.
Any fetcher that returns posts stops the chain. Results are normalized, deduplicated by `id`, sorted by `published_at` descending, and truncated to `limit`.
