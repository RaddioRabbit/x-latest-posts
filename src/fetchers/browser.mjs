/**
 * browser.mjs
 * Playwright browser fallback (Tertiary)
 */

import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

function loadConfig() {
  try {
    const __dirname = dirname(fileURLToPath(import.meta.url));
    const configPath = resolve(__dirname, '../../config/default.json');
    return JSON.parse(readFileSync(configPath, 'utf8'));
  } catch {
    return { browser_timeout_ms: 30000, max_limit: 50, default_limit: 20 };
  }
}
const config = loadConfig();

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runPlaywrightScript(code) {
  return new Promise((resolve, reject) => {
    const proc = spawn('node', ['--input-type=module'], {
      stdio: ['pipe', 'pipe', 'pipe'],
      env: { ...process.env },
    });
    let stdout = '';
    let stderr = '';
    proc.stdout.on('data', (d) => { stdout += d.toString(); });
    proc.stderr.on('data', (d) => { stderr += d.toString(); });
    proc.on('close', (code) => {
      if (code !== 0) {
        reject(new Error(stderr || `playwright script exited with ${code}`));
      } else {
        resolve(stdout);
      }
    });
    proc.stdin.write(code);
    proc.stdin.end();
  });
}

async function tryPlaywrightFetch(handle, limit) {
  const url = `https://x.com/${encodeURIComponent(handle)}`;
  const script = `
import { chromium } from 'playwright-core';

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    viewport: { width: 1280, height: 800 },
  });
  const page = await context.newPage();
  try {
    await page.goto(${JSON.stringify(url)}, { waitUntil: 'load', timeout: 30000 });
    // Wait for hydration and initial tweets to render
    await page.waitForTimeout(5000);

    // Detect login wall
    const loginText = await page.locator('text=/Log in/i').count().catch(() => 0);
    if (loginText > 2) {
      console.log(JSON.stringify({ error: 'login wall detected', code: 'E103' }));
      await browser.close();
      return;
    }

    // Scroll up to 3 times to load more tweets
    for (let i = 0; i < 3; i++) {
      await page.evaluate(() => window.scrollBy(0, 800));
      await page.waitForTimeout(2000);
    }

    const posts = await page.evaluate((max) => {
      const results = [];
      const articles = document.querySelectorAll('article[data-testid="tweet"]');
      articles.forEach((el, idx) => {
        if (idx >= max) return;
        const timeEl = el.querySelector('time');
        const linkEl = timeEl?.closest('a');
        const textEls = el.querySelectorAll('[data-testid="tweetText"]');
        const text = Array.from(textEls).map(t => t.innerText).join('\\n');
        const href = linkEl ? linkEl.getAttribute('href') : '';
        const idMatch = href.match(/\\/status\\/(\\d+)/);
        const id = idMatch ? idMatch[1] : '';
        const url = id ? 'https://x.com' + href : '';
        const datetime = timeEl ? timeEl.getAttribute('datetime') : '';
        results.push({
          id,
          text,
          url,
          published_at: datetime,
          author_handle: '${handle}',
        });
      });
      return results;
    }, ${limit});

    console.log(JSON.stringify({ posts }));
  } catch (e) {
    console.log(JSON.stringify({ error: e.message, code: 'E103' }));
  } finally {
    await browser.close();
  }
})();
`;
  const output = await runPlaywrightScript(script);
  const jsonLine = output.trim().split('\n').pop();
  const result = JSON.parse(jsonLine);
  if (result.error) {
    throw new Error(result.error);
  }
  return result.posts || [];
}

export async function fetchBrowserFallback(handle, limit = 20) {
  try {
    const posts = await tryPlaywrightFetch(handle, limit);
    if (!posts.length) {
      return {
        success: false,
        error: 'browser fallback returned no posts',
        code: 'E103',
      };
    }
    const items = posts.map((p) => ({
      externalId: p.id,
      title: (p.text || '').slice(0, 200),
      url: p.url || `https://x.com/${handle}/status/${p.id}`,
      author: handle,
      publishedAt: p.published_at ? new Date(p.published_at).toISOString() : null,
      fetchedAt: new Date().toISOString(),
      articleText: p.text || '',
      discussionUrl: '',
      discussionText: '',
      rawContent: p,
      metadata: {
        source_type: 'twitter_feed',
        likes: 0,
        replies: 0,
        retweets: 0,
      },
      flags: {
        is_pinned: false,
        is_reply: false,
        is_retweet: false,
      },
    }));
    return { success: true, items };
  } catch (error) {
    const msg = error.message || String(error);
    const code = msg.includes('login wall') ? 'E103' : 'E103';
    return {
      success: false,
      error: `browser fallback failed: ${msg}`,
      code,
    };
  }
}
