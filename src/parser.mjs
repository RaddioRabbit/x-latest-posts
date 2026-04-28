/**
 * parser.mjs
 * Handle extraction + limit parsing from natural language queries or CLI args.
 */

const HANDLE_RE = /(?:^|[^\w])(?:x\.com\/|twitter\.com\/)([a-zA-Z0-9_]{1,15})(?:[^\w]|$)/;
const AT_HANDLE_RE = /(?:^|[^\w])@([a-zA-Z0-9_]{1,15})(?:[^\w]|$)/;
const CHINESE_NUMBERS = {
  一: 1, 二: 2, 三: 3, 四: 4, 五: 5,
  六: 6, 七: 7, 八: 8, 九: 9, 十: 10,
  两: 2,
};

function parseChineseNumber(str) {
  if (!str) return null;
  const trimmed = str.trim();
  if (/^\d+$/.test(trimmed)) return parseInt(trimmed, 10);
  const chars = trimmed.split('');
  let total = 0;
  for (const ch of chars) {
    const val = CHINESE_NUMBERS[ch];
    if (val !== undefined) total += val;
  }
  return total > 0 ? total : null;
}

export function extractHandle(input) {
  if (!input || typeof input !== 'string') return null;
  const cleaned = input.trim();

  // 1. URL path extraction
  const urlMatch = cleaned.match(HANDLE_RE);
  if (urlMatch) {
    return urlMatch[1].toLowerCase();
  }

  // 2. @handle extraction
  const atMatch = cleaned.match(AT_HANDLE_RE);
  if (atMatch) {
    return atMatch[1].toLowerCase();
  }

  // 3. Natural language heuristic: look for "xxx 的 x/twitter"
  const nlMatch = cleaned.match(/([a-zA-Z0-9_\u4e00-\u9fa5]+)\s*的\s*(?:x|twitter|推特)/i);
  if (nlMatch) {
    const candidate = nlMatch[1].trim();
    // If it's purely alphanumeric/underscore, treat as handle
    if (/^[a-zA-Z0-9_]+$/.test(candidate)) {
      return candidate.toLowerCase();
    }
    // For Chinese names we can't map to handle; return null so caller can ask
    return null;
  }

  // 4. Fallback: any bare word that looks like a handle near keywords
  const bareMatch = cleaned.match(/(?:搜|查|获取|看看)\s+([a-zA-Z0-9_]{1,15})(?:\s|$)/i);
  if (bareMatch) {
    return bareMatch[1].toLowerCase();
  }

  return null;
}

export function extractLimit(input, defaultLimit = 20, maxLimit = 50) {
  if (!input || typeof input !== 'string') return { limit: defaultLimit, truncated: false };

  // Arabic numerals
  const numMatch = input.match(/(?:最新\s*)(\d+)\s*条/);
  if (numMatch) {
    const n = parseInt(numMatch[1], 10);
    return { limit: Math.min(n, maxLimit), truncated: n > maxLimit };
  }

  // Chinese numerals
  const cnMatch = input.match(/(?:最新\s*)([一二两三四五六七八九十]+)\s*条?/);
  if (cnMatch) {
    const n = parseChineseNumber(cnMatch[1]);
    if (n !== null) {
      return { limit: Math.min(n, maxLimit), truncated: n > maxLimit };
    }
  }

  return { limit: defaultLimit, truncated: false };
}

export function parseArgs(argv) {
  const args = argv.slice(2);
  const result = {
    handle: null,
    limit: null,
    output: null,
    check: false,
    checkJson: false,
    preferApi: false,
    preferBrowser: false,
    noBrowser: false,
    query: null,
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    switch (arg) {
      case '--handle':
        result.handle = args[++i] || null;
        break;
      case '--limit':
        result.limit = parseInt(args[++i] || '20', 10);
        break;
      case '--output':
      case '-o':
        result.output = args[++i] || null;
        break;
      case '--check':
        result.check = true;
        break;
      case '--json':
        result.checkJson = true;
        break;
      case '--prefer-api':
        result.preferApi = true;
        break;
      case '--prefer-browser':
        result.preferBrowser = true;
        break;
      case '--no-browser':
        result.noBrowser = true;
        break;
      default:
        if (!arg.startsWith('-')) {
          result.query = arg;
        }
        break;
    }
  }

  return result;
}
