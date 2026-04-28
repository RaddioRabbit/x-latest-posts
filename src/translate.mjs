/**
 * translate.mjs
 * Lightweight translation using Google Translate free endpoint.
 * Skips translation if text is already in Chinese.
 */

const GOOGLE_TRANSLATE_URL = 'https://translate.googleapis.com/translate_a/single';

function isChinese(text) {
  if (!text || typeof text !== 'string') return false;
  // Heuristic: if more than 30% of characters are CJK, treat as Chinese
  const cjkMatches = text.match(/[\u4e00-\u9fff]/g);
  if (!cjkMatches) return false;
  const ratio = cjkMatches.length / text.length;
  return ratio > 0.3;
}

async function translateText(text, { to = 'zh-CN', timeoutMs = 10000 } = {}) {
  if (!text || typeof text !== 'string') {
    return { translatedText: '', detectedSourceLanguage: '' };
  }
  if (isChinese(text)) {
    return { translatedText: '', detectedSourceLanguage: 'zh', skipped: true };
  }

  const params = new URLSearchParams({
    client: 'gtx',
    sl: 'auto',
    tl: to,
    dt: 't',
    q: text,
  });

  const url = `${GOOGLE_TRANSLATE_URL}?${params.toString()}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; x-latest-posts/1.0)',
      },
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`translate api responded ${response.status}`);
    }
    const data = await response.json();
    // Response shape: [[["translated", "original", null, null, 1]], null, "source_lang"]
    const sentences = data?.[0];
    if (!Array.isArray(sentences)) {
      throw new Error('unexpected translate api response');
    }
    const translatedText = sentences.map((s) => s?.[0] || '').join('');
    const detectedSourceLanguage = data?.[2] || '';
    return { translatedText, detectedSourceLanguage };
  } catch (error) {
    if (error.name === 'AbortError') {
      throw new Error('translation request timed out');
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

async function runWithConcurrency(tasks, concurrency = 3) {
  const results = new Array(tasks.length);
  let index = 0;

  async function worker() {
    while (index < tasks.length) {
      const current = index++;
      results[current] = await tasks[current]();
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, tasks.length) }, () => worker());
  await Promise.all(workers);
  return results;
}

export async function translatePosts(posts, { to = 'zh-CN', timeoutMs = 10000, concurrency = 3 } = {}) {
  if (!Array.isArray(posts)) return [];

  const tasks = posts.map((post) => async () => {
    const text = post.text || '';
    try {
      const translation = await translateText(text, { to, timeoutMs });
      return {
        ...post,
        translation: translation.skipped
          ? null
          : (translation.translatedText || null),
      };
    } catch (error) {
      // Fail open: keep post without translation
      return {
        ...post,
        translation: null,
      };
    }
  });

  return runWithConcurrency(tasks, concurrency);
}

export { isChinese, translateText };
