#!/usr/bin/env node
/**
 * fetch-x.mjs
 * 主 CLI 入口
 */

import { writeFileSync, readFileSync, mkdirSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractHandle, extractLimit, parseArgs } from '../src/parser.mjs';
import { fetchNitterRss } from '../src/fetchers/nitter.mjs';
import { fetchTwitterApiV2 } from '../src/fetchers/twitter-api.mjs';
import { fetchBrowserFallback } from '../src/fetchers/browser.mjs';
import { normalizePosts } from '../src/normalize.mjs';
import { deduplicateAndSort } from '../src/dedup.mjs';
import { formatMarkdown, formatJson } from '../src/formatter.mjs';
import { translatePosts } from '../src/translate.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const config = JSON.parse(readFileSync(resolve(__dirname, '../config/default.json'), 'utf8'));

const EXIT_SUCCESS = 0;
const EXIT_FATAL = 1;
const EXIT_RECOVERABLE = 2;
const EXIT_WARNING = 3;

function printCheckResult(label, ok, message) {
  const icon = ok ? '✅' : '⚠️ ';
  console.log(`${icon} ${label}: ${message}`);
}

async function runPreflightCheck(jsonMode) {
  const results = {
    nodejs: { ok: true, version: process.version, message: `Node.js ${process.version}` },
    nitter: { ok: false, message: 'checking...' },
    twitter_bearer_token: { ok: false, message: 'not set (recommended for stability)' },
    browser_fallback: { ok: false, message: 'checking...' },
    browser_cookies: { ok: false, message: 'no saved cookies found (optional)' },
  };

  // Node version
  const major = parseInt(process.version.slice(1).split('.')[0], 10);
  results.nodejs.ok = major >= 18;
  if (!results.nodejs.ok) results.nodejs.message = `Node.js ${process.version} is too old (need 18+)`;

  // Nitter check
  try {
    const base = config.nitter_instances[0];
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const resp = await fetch(base, {
      headers: { 'User-Agent': 'x-latest-posts/1.0.0' },
      signal: controller.signal,
    });
    clearTimeout(timer);
    results.nitter.ok = resp.ok;
    results.nitter.message = resp.ok ? `reachable (${base})` : `unreachable (${resp.status})`;
  } catch (e) {
    results.nitter.message = `unreachable (${e.message})`;
  }

  // Bearer token
  if (process.env.TWITTER_BEARER_TOKEN) {
    results.twitter_bearer_token.ok = true;
    results.twitter_bearer_token.message = 'set';
  }

  // Browser fallback
  try {
    await import('playwright-core');
    results.browser_fallback.ok = true;
    results.browser_fallback.message = 'Playwright available';
  } catch {
    results.browser_fallback.message = 'Playwright not installed (optional)';
  }

  if (jsonMode) {
    console.log(JSON.stringify(results, null, 2));
  } else {
    printCheckResult('Node.js', results.nodejs.ok, results.nodejs.message);
    printCheckResult('Nitter RSS', results.nitter.ok, results.nitter.message);
    printCheckResult('TWITTER_BEARER_TOKEN', results.twitter_bearer_token.ok, results.twitter_bearer_token.message);
    printCheckResult('Browser fallback', results.browser_fallback.ok, results.browser_fallback.message);
    printCheckResult('Browser cookies', results.browser_cookies.ok, results.browser_cookies.message);
  }

  const anyFatal = !results.nodejs.ok;
  process.exit(anyFatal ? EXIT_FATAL : EXIT_SUCCESS);
}

async function main() {
  const args = parseArgs(process.argv);

  if (args.check) {
    await runPreflightCheck(args.checkJson);
    return;
  }

  const major = parseInt(process.version.slice(1).split('.')[0], 10);
  if (major < 18) {
    console.error(formatJson({
      exitCode: EXIT_FATAL,
      success: false,
      handle: args.handle || '',
      fetchedAt: new Date().toISOString(),
      count: 0,
      limit: args.limit || config.default_limit,
      posts: [],
      warnings: [],
      errors: [{ code: 'E001', message: 'Node.js version too low (need 18+)' }],
      meta: { fetchers_tried: [], fetcher_used: null },
    }));
    process.exit(EXIT_FATAL);
  }

  let handle = args.handle;
  let limit = args.limit;
  let truncated = false;

  if (!handle && args.query) {
    handle = extractHandle(args.query);
    const limitResult = extractLimit(args.query, config.default_limit, config.max_limit);
    if (limit == null) limit = limitResult.limit;
    truncated = limitResult.truncated;
  }

  if (!handle) {
    console.error(formatJson({
      exitCode: EXIT_FATAL,
      success: false,
      handle: '',
      fetchedAt: new Date().toISOString(),
      count: 0,
      limit: limit || config.default_limit,
      posts: [],
      warnings: [],
      errors: [{ code: 'E002', message: 'Unable to parse X handle from input' }],
      meta: { fetchers_tried: [], fetcher_used: null },
    }));
    process.exit(EXIT_FATAL);
  }

  handle = handle.replace(/^@/, '').toLowerCase();
  limit = Math.min(Math.max(1, limit || config.default_limit), config.max_limit);

  const warnings = [];
  if (truncated || (args.limit && args.limit > config.max_limit)) {
    warnings.push({ code: 'E201', message: `Request limit exceeds ${config.max_limit}, truncated to ${limit}` });
  }

  const fetchersTried = [];
  const errors = [];
  let allPosts = [];
  let fetcherUsed = null;

  let fetcherOrder;
  if (args.preferBrowser) {
    fetcherOrder = ['browser', 'twitter_api_v2', 'nitter'];
  } else if (args.preferApi) {
    fetcherOrder = ['twitter_api_v2', 'nitter', 'browser'];
  } else {
    fetcherOrder = ['nitter', 'twitter_api_v2', 'browser'];
  }

  for (const fetcherName of fetcherOrder) {
    if (fetcherName === 'browser' && args.noBrowser) continue;
    fetchersTried.push(fetcherName);

    if (fetcherName === 'nitter') {
      const result = await fetchNitterRss(handle);
      if (result.success) {
        const normalized = normalizePosts(result.items, 'nitter');
        if (normalized.length) {
          allPosts = normalized;
          fetcherUsed = 'nitter';
          break;
        }
        // Treat empty result as recoverable error so fallback continues
        errors.push({ code: 'E101', message: 'nitter returned empty feed, trying fallback' });
      } else {
        errors.push({ code: result.code, message: result.error });
      }
    }

    if (fetcherName === 'twitter_api_v2') {
      const result = await fetchTwitterApiV2(handle, limit);
      if (result.success) {
        const normalized = normalizePosts(result.items, 'twitter_api_v2');
        if (normalized.length) {
          allPosts = normalized;
          fetcherUsed = 'twitter_api_v2';
          break;
        }
        errors.push({ code: 'E102', message: 'twitter api returned empty feed, trying fallback' });
      } else {
        errors.push({ code: result.code, message: result.error });
      }
    }

    if (fetcherName === 'browser') {
      const result = await fetchBrowserFallback(handle, limit);
      if (result.success) {
        const normalized = normalizePosts(result.items, 'browser');
        if (normalized.length) {
          allPosts = normalized;
          fetcherUsed = 'browser';
          break;
        }
        errors.push({ code: 'E103', message: 'browser fallback returned empty feed' });
      } else {
        errors.push({ code: result.code, message: result.error });
      }
    }
  }

  let posts = deduplicateAndSort(allPosts, {
    preferFetcherOrder: ['twitter_api_v2', 'nitter', 'browser'],
  }).slice(0, limit);

  posts = await translatePosts(posts);

  const fetchedAt = new Date().toISOString();
  const success = posts.length > 0;

  let exitCode = EXIT_SUCCESS;
  if (!success) {
    exitCode = EXIT_FATAL;
    // If we have errors that are recoverable-level, use EXIT_RECOVERABLE when appropriate
    const hasRecoverable = errors.some((e) => ['E101', 'E102', 'E103', 'E104'].includes(e.code));
    if (hasRecoverable) exitCode = EXIT_RECOVERABLE;
    errors.push({ code: 'E002', message: 'All fetchers failed, no posts retrieved' });
  } else if (warnings.length) {
    exitCode = EXIT_WARNING;
  }

  // Partial data case: some fetchers failed but we still have posts
  if (success && errors.length) {
    exitCode = EXIT_RECOVERABLE;
  }

  const jsonOutput = formatJson({
    exitCode,
    success,
    handle,
    fetchedAt,
    count: posts.length,
    limit,
    posts,
    warnings,
    errors,
    meta: {
      fetchers_tried: fetchersTried,
      fetcher_used: fetcherUsed,
    },
  });

  const mdOutput = formatMarkdown(handle, posts, { fetchedAt, limit });

  if (args.output) {
    const outDir = resolve(args.output);
    if (!existsSync(outDir)) mkdirSync(outDir, { recursive: true });
    writeFileSync(resolve(outDir, `${handle}-latest-posts.json`), jsonOutput, 'utf8');
    writeFileSync(resolve(outDir, `${handle}-latest-posts.md`), mdOutput, 'utf8');
    console.log(jsonOutput);
  } else {
    console.log(jsonOutput);
  }

  process.exit(exitCode);
}

main().catch((err) => {
  console.error(JSON.stringify({
    exit_code: EXIT_FATAL,
    success: false,
    handle: '',
    fetched_at: new Date().toISOString(),
    count: 0,
    limit: 20,
    posts: [],
    warnings: [],
    errors: [{ code: 'E002', message: err.message || String(err) }],
    meta: { fetchers_tried: [], fetcher_used: null },
  }, null, 2));
  process.exit(EXIT_FATAL);
});
