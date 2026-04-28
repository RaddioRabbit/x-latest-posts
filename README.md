# x-latest-posts

多源降级获取指定 X（Twitter）账号最新帖子的工具。

[![CI](https://github.com/RaddioRabbit/x-latest-posts/actions/workflows/ci.yml/badge.svg)](https://github.com/RaddioRabbit/x-latest-posts/actions/workflows/ci.yml)

## 特性

- **多源降级**：Nitter RSS → Twitter API v2 → Playwright 浏览器自动化
- **自然语言查询**：支持中英文，如 `"elonmusk 最新10条"`、`"x.com/elonmusk 最新五条"`、`@elonmusk`
- **结构化输出**：JSON（机器可读）+ Markdown（人类可读）
- **智能去重**：合并多源结果，优先保留高质量数据
- **自动翻译**：非中文帖子自动翻译为中文
- **Snowflake 排序**：利用 Twitter 状态 ID 的时间戳实现精准时序排序
- **Shell 友好退出码**：`0` 成功、`1` 致命错误、`2` 可恢复错误、`3` 警告

## 环境要求

- **Node.js**：18 或更高版本
- **TWITTER_BEARER_TOKEN**（可选但推荐）：[Twitter 开发者后台](https://developer.twitter.com/en/portal/dashboard)
- **Playwright**（可选）：仅浏览器降级需要

## 安装

```bash
# 克隆
git clone https://github.com/RaddioRabbit/x-latest-posts.git
cd x-latest-posts

# 安装依赖
npm install

# 可选：安装 Playwright 以启用浏览器降级
npx playwright-core install chromium
```

## 使用方法

### 命令行

```bash
# 基础用法
node scripts/fetch-x.mjs --handle elonmusk --limit 5

# 自然语言查询
node scripts/fetch-x.mjs "elonmusk latest 10 posts"
node scripts/fetch-x.mjs "x.com/elonmusk 最新五条"

# 保存到目录
node scripts/fetch-x.mjs --handle elonmusk --limit 10 --output ./out

# 优先使用 Twitter API v2
node scripts/fetch-x.mjs --handle elonmusk --prefer-api

# 禁用浏览器降级
node scripts/fetch-x.mjs --handle elonmusk --no-browser

# 运行前置检查
node scripts/fetch-x.mjs --check
node scripts/fetch-x.mjs --check --json
```

### 选项

| 选项 | 说明 |
|------|------|
| `--handle <用户名>` | 目标 X 用户名 |
| `--limit <数字>` | 帖子数量（默认：20，最大：50） |
| `--output <目录>` / `-o <目录>` | 输出目录，生成 JSON 和 Markdown 文件 |
| `--prefer-api` | 优先使用 Twitter API v2 |
| `--prefer-browser` | 优先使用浏览器降级 |
| `--no-browser` | 禁用 Playwright 浏览器降级 |
| `--check` | 运行前置依赖检查 |
| `--json` | 配合 `--check` 输出 JSON 格式结果 |

### 程序化调用

```js
import { fetchNitterRss } from './src/fetchers/nitter.mjs';
import { normalizePosts } from './src/normalize.mjs';
import { deduplicateAndSort } from './src/dedup.mjs';

const result = await fetchNitterRss('elonmusk');
if (result.success) {
  const posts = normalizePosts(result.items, 'nitter');
  console.log(deduplicateAndSort(posts));
}
```

## 输出格式

### JSON

```json
{
  "exit_code": 0,
  "success": true,
  "handle": "elonmusk",
  "fetched_at": "2025-04-15T08:30:00Z",
  "count": 5,
  "limit": 5,
  "posts": [
    {
      "id": "1901234567890123456",
      "url": "https://x.com/elonmusk/status/1901234567890123456",
      "text": "Starship update coming soon",
      "published_at": "2025-04-15T07:00:00Z",
      "published_at_local": "2025-04-15T15:00:00+08:00",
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

- **2025-04-15 07:00:00 UTC / Apr 15, 2025 · 3:00 PM CST** — Starship update coming soon — [链接](https://x.com/elonmusk/status/1901234567890123456)
```

## 获取器优先级

默认顺序：**Nitter RSS → Twitter API v2 → 浏览器自动化**

任一获取器返回帖子即停止降级。结果会经过规范化、按 `id` 去重、按 `published_at` 降序排列，并截断至 `limit` 数量。

## 错误码

| 代码 | 级别 | 含义 |
|------|------|------|
| E001 | 致命 | Node.js 版本过低 |
| E002 | 致命 | 无法解析 X 用户名 / 所有获取器失败 |
| E003 | 致命 | 目标账号不存在或已被封禁 |
| E004 | 致命 | 账号受保护（需登录） |
| E101 | 可恢复 | 所有 Nitter 实例不可用 |
| E102 | 可恢复 | Twitter API 配额超限或请求失败 |
| E103 | 可恢复 | 浏览器降级被登录墙拦截或失败 |
| E104 | 可恢复 | 部分帖子缺失时间或互动数据 |
| E201 | 警告 | 请求数量超过 50，已截断 |

## 架构

```
┌─────────────┐     ┌─────────────────┐     ┌──────────────┐
│   解析器     │────▶│    获取链        │────▶│   规范化器    │
│ (自然语言/CLI)│     │ Nitter→API→浏览器 │   │              │
└─────────────┘     └─────────────────┘     └──────────────┘
                                                     │
                              ┌──────────────┐      │
                              │   去重排序器  │◀─────┘
                              │ (Snowflake)  │
                              └──────────────┘
                                     │
                              ┌──────────────┐
                              │    翻译器     │
                              │ (Google API) │
                              └──────────────┘
                                     │
                              ┌──────────────┐
                              │    格式化器   │
                              │ JSON / Markdown│
                              └──────────────┘
```

## 在 AI Agent 中使用

本 Skill 同时兼容多个 AI Agent 框架，只需将仓库中的 `SKILL.md` 按对应框架的路径放置即可。

### Claude Code

Claude Code 通过 `SKILL.md` 文件自动识别 Skill。

**安装方式：**

```bash
# 个人全局使用（所有项目可用）
git clone https://github.com/RaddioRabbit/x-latest-posts.git ~/.claude/skills/x-latest-posts

# 或仅当前项目使用
git clone https://github.com/RaddioRabbit/x-latest-posts.git .claude/skills/x-latest-posts
```

**调用方式：**

```
/x-latest-posts
```

或在对话中直接描述需求，Claude 会根据 `SKILL.md` 中的 `description` 自动触发：

> "帮我查一下 elonmusk 的最新 10 条 X 帖子"

### Codex (OpenAI)

Codex 通过 `AGENTS.md` 或 `.codex/skills/` 目录加载 Skill。

**安装方式：**

```bash
# 方式一：复制到项目级 skills 目录
mkdir -p .codex/skills
git clone https://github.com/RaddioRabbit/x-latest-posts.git .codex/skills/x-latest-posts

# 方式二：在 AGENTS.md 中引用
# 在 AGENTS.md 中添加 @x-latest-posts 的调用说明
```

**调用方式：**

在 Codex 对话中直接描述需求即可，Codex 会自动读取 `.codex/skills/` 下的 Skill 定义并执行。

### Hermes Agent (Nous Research)

Hermes 通过 `~/.hermes/skills/` 目录管理 Skill，支持通过 CLI 或配置文件加载。

**安装方式：**

```bash
# 克隆到 Hermes skills 目录
git clone https://github.com/RaddioRabbit/x-latest-posts.git ~/.hermes/skills/x-latest-posts

# 或通过 Hermes CLI 安装（如果已发布到 Skills Catalog）
hermes skills install x-latest-posts
```

**调用方式：**

Hermes 会根据 Skill 的触发描述自动匹配调用，也可以在对话中显式指定：

> "获取 x.com/elonmusk 的最新帖子"

### OpenClaw

OpenClaw Skill 是一个包含 `SKILL.md` 的目录，支持通过 ClawHub 或手动安装。

**安装方式：**

```bash
# 方式一：手动安装到全局
mkdir -p ~/.openclaw/skills
git clone https://github.com/RaddioRabbit/x-latest-posts.git ~/.openclaw/skills/x-latest-posts

# 方式二：手动安装到项目级
mkdir -p skills
git clone https://github.com/RaddioRabbit/x-latest-posts.git skills/x-latest-posts
```

**调用方式：**

在 OpenClaw 对话中描述需求即可，Agent 会根据 `SKILL.md` 的 `description` 自动识别并调用：

> "查看 @elonmusk 的最新五条 X 动态"

### Skill 文件说明

各框架通用的核心文件是 `SKILL.md`，其格式如下：

```yaml
---
name: x-latest-posts
description: Use when the user wants to get the latest posts/tweets from a specific X (Twitter) account...
---
```

`description` 字段是 Agent 判断是否触发该 Skill 的关键依据，支持自然语言匹配。

## 测试

```bash
npm test
```

## 许可证

[MIT](LICENSE)
