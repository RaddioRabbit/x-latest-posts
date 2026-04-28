# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] - 2025-04-15

### Added
- Multi-source fallback fetching: Nitter RSS -> Twitter API v2 -> Playwright browser automation
- Natural language query parsing (supports Chinese and English)
- Structured JSON and Markdown output formats
- Deduplication and sorting by Snowflake ID timestamp
- Automatic translation to Chinese via Google Translate
- Preflight check CLI (`--check`)
- Configurable fetcher priority (`--prefer-api`, `--prefer-browser`)
- Exit codes for shell integration (0 = success, 1 = fatal, 2 = recoverable, 3 = warning)
