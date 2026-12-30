# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Development Workflow

When working on a new feature:
1. Create a new branch before making any changes
2. Make all commits on that feature branch
3. Before opening a PR, run the `code-simplifier` agent to clean up the code

## Build & Development Commands

```bash
npm run dev          # Start dev server (localhost:5173)
npm run build        # Build the Worker (VITE_GITHUB_PAGES=1 builds the files for GitHub Pages)
npm run preview      # Run the build with a local database (localhost:4173)
npm run check        # TypeScript type checking
npm run check:watch  # Type checking in watch mode
npm run test         # Run Vitest in watch mode
npm run test:unit    # Run unit tests once
npm run test:e2e     # Run Playwright E2E tests on the last build (CHROMIUM_PATH picks a browser)
npm run lint         # ESLint + Prettier check
npm run format       # Auto-format with Prettier
```

## Technology Stack

- **SvelteKit 2.0** with Svelte 5 reactivity (`$state`, `$derived`, `$effect` runes)
- **TypeScript** (strict mode enabled)
- **Tailwind CSS** with custom dark theme
- **Vitest** (unit) + **Playwright** (E2E) for testing
- **Cloudflare** - a Worker serves the prerendered pages and `/api`, with a D1 database for accounts. GitHub Pages gets a copy without accounts

## Project Architecture

### Core Directories (`src/lib/`)

- **`archive/`** - Reads GDELT's raw files (`gdelt.ts`), compares days with what is usual (`baseline.ts`), and loads the collector's files (`load.ts`)
- **`monitor/`** - The main site: live data, country tagging, watch levels, and its UI in `monitor/ui/`
- **`designs/`** - Seven earlier design previews at `/designs`, on the same live data
- **`analysis/`** - Pattern correlation, narrative tracking, main character detection across news items
- **`api/`** - Data fetching from GDELT, RSS feeds, market APIs, CoinGecko
- **`components/`** - Svelte components organized into layout/, panels/, modals/, common/
- **`config/`** - Centralized configuration for feeds, keywords, analysis patterns, panels
- **`services/`** - Resilience layer: CacheManager, CircuitBreaker, RequestDeduplicator, ServiceClient
- **`stores/`** - Svelte stores for settings, news, markets, monitors, refresh orchestration
- **`types/`** - TypeScript interfaces

### Path Aliases

```typescript
$lib        → src/lib
$components → src/lib/components
$stores     → src/lib/stores
$services   → src/lib/services
$config     → src/lib/config
$types      → src/lib/types
```

### Routes

- `(monitor)/` - The site: `/`, `/my-topics`, `/account`, `/briefing`, `/changes`, `/map`, `/sea-air`, `/situation?id=RUS-UKR`, `/about`, `/live`, `/stories`, `/topics` (named Trends), `/countries`, `/alerts`, `/markets`
- `classic/` - The earlier panel dashboard. `components/`, `stores/refresh.ts` and most of `services/` serve it
- `designs/` - Design previews

## Key Architectural Patterns

### Monitor (`src/lib/monitor/`)
- `stream.ts` receives headlines as outlets post them on Bluesky, over a websocket. `src/lib/config/outlets.ts` lists the accounts; add only an outlet's own domain or a verified account
- `live.svelte.ts` merges the stream with feeds and GDELT, and loads prices, prediction markets and contracts, and keeps two days of headlines in localStorage
- `signals.ts` reads earthquakes (USGS), outbreaks (WHO) and exploited software (CISA); `prices.ts` reads currencies, metals and crypto; `trends.ts` finds rising names and countries named together
- `world.svelte.ts` adds disasters (GDACS), UK travel advice (GOV.UK) and Wikipedia's current events, and derives stories, countries and watch levels. Pages read from it
- `names.ts` lists how headlines name each country (case-sensitive, whole words); `events.ts` sorts headlines by kind and drops those not about world affairs
- `level.ts` holds the watch level rules. Every point must come with a reason the reader can see
- `data/countries.json` holds only places (codes, capitals, locations) and is written by `node scripts/update-countries.mjs`; don't edit it by hand. Never save figures, advice or anything else that changes in the repository
- There is no list of topics in the code. `topicRows` in `trends.ts` finds the names several outlets share; readers make their own in `topics.ts` (matching, sharing) and `topics.svelte.ts` (kept in the browser, and which are shown)
- `world.stories`, `feed`, `situations`, `rows` and the rest are limited to the topics shown (`world.focus`). Use `world.relevant()` for things that aren't stories. Watch levels always use all news
- Sources other than RSS and Polymarket are called straight from the browser. A source that fails must leave the page working and show in the Sources dialog
- Avoid Tailwind utility names (`grid`, `hidden`, `table`) as class names in components

### Collector (`src/collector/`)
- `scripts/collect.mjs` runs it through Vite, so it shares the site's TypeScript. Nothing it imports may use `$app` or runes
- `.github/workflows/collect.yml` runs it twice an hour and force-pushes the result to the `data` branch as a single commit. `state.json.gz` there carries what the next run needs
- `src/lib/archive/types.ts` describes the files. The site reads them from `VITE_ARCHIVE_URL`, and must work when they are missing
- `signals.ts` reads the sources other than news (fires, aircraft, ships, UK and US advice, sanctions, deaths, outages, World Bank figures). Each has its own interval, and one that fails keeps its last copy and that copy's time
- `changes.ts` writes `changes.json`. Watch levels and advice are compared with the last run, so their history starts when the collector first ran; the rest is worked out from dated data
- Raise `VERSION` in `collect.ts` after changing how events are counted, so that the history is counted again
- `analyze.ts` asks an AI model for a written analysis, only with an `ANTHROPIC_API_KEY` secret. It drops sections that name no report

### Situations and the briefing (`src/lib/monitor/`)
- `situations.ts` groups countries that share stories, then puts each story in one group. The United States joins groups but never links two
- `briefing.ts` and `signs.ts` write the text. Every sentence must state something counted. Never type in findings, places or figures as if they were news
- `rate.ts` works out watch levels for the site and the collector
- `marks.ts` turns places and signals into marks for `IncidentMap.svelte`, which draws on a canvas
- GDELT's violence counts include talk of violence. `baseline.ts` gives the trend `threats` where threats outnumber it
- `archive.svelte.ts` tops up the last 24 hours with GDELT's newest event files, read in the browser
- `archive/baseline.ts` compares shares of the day's events, not counts, because weekends bring half as much news
- `src/lib/config/directory.ts` lists known outlets by web address, with their home country and whether a government runs them. Names must match those in `outlets.ts`

### Ask AI (`src/lib/monitor/ask/`)
- `material.ts` writes out what the site shows for the model, and numbers the reports. Add new data there too when a page gets a new source
- `providers.ts` calls OpenRouter, Claude and Gemini straight from the browser; `login.ts` signs in to OpenRouter. Never send a reader's key anywhere but to its own service, the CORS proxy included
- `reply.ts` turns an answer into pieces to draw. Headlines and answers are untrusted: no `{@html}`, and link only to reports the site listed
- The system prompt stays the same for a whole conversation, so that report numbers hold and it can be cached

### Accounts and For you
- `src/lib/server/` runs only on the Worker: `accounts.ts` holds every SQL statement, `request.ts` the cookies, sessions and rate limit, then `passkeys.ts` and `google.ts`. Routes are in `src/routes/api/`. `hooks.server.ts` turns down changes sent from other sites
- Pages stay prerendered and must work without an account, and without a server (`HAS_ACCOUNTS`)
- `profile.ts` is what an account keeps. The server and the site both clean it with `cleanProfile`, and `mergeProfiles` joins two devices. A new setting goes there, in `preferences.svelte.ts` if it isn't a topic, and in the "Accounts" part of the About page
- Never store email addresses, AI keys, or which stories someone opened. Learning from what is opened stays off until the reader turns it on
- `foryou.ts` sorts stories in the browser. Every reason for a story's place must be shown with it
- Never edit a file in `migrations/` that has been deployed; add a new one
- The Worker is `situation-monitor-app`. `situation-monitor` is the news proxy: never deploy over it

### Service Layer (`src/lib/services/`)
All HTTP requests go through `ServiceClient` which integrates:
- **CacheManager**: Per-service caching with TTL
- **CircuitBreaker**: Prevents cascading failures
- **RequestDeduplicator**: Prevents concurrent duplicate requests

### Multi-Stage Refresh (`src/lib/stores/refresh.ts`)
Data fetches happen in 3 stages with staggered delays:
1. Critical (0ms): News, markets, alerts
2. Secondary (2s): Crypto, commodities, intel
3. Tertiary (4s): Contracts, whales, layoffs, polymarket

### Analysis Engine (`src/lib/analysis/`)
Unique business logic for intelligence analysis:
- Correlation detection across disparate news items
- Narrative tracking (fringe → mainstream progression)
- Entity prominence calculation ("main character" analysis)
- All use configurable regex patterns from `src/lib/config/analysis.ts`

### Configuration-Driven Design (`src/lib/config/`)
- `feeds.ts`: RSS sources across 6 categories (politics, tech, finance, gov, ai, intel)
- `keywords.ts`: Alert keywords, region detection, topic detection
- `analysis.ts`: Correlation topics and narrative patterns with severity levels
- `panels.ts`: Panel registry with display order
- `map.ts`: Map colors and region centers for `/classic`. No typed-in hotspots or descriptions

## Testing

**Unit tests**: Located alongside source as `*.test.ts` or `*.spec.ts`
**E2E tests**: In `tests/e2e/*.spec.ts`, run on the built Worker with a local database

## Deployment

`deploy-app.yml` puts the site on Cloudflare with `scripts/deploy.mjs`, once the `CLOUDFLARE_` secrets are set. `deploy.yml` builds with `VITE_GITHUB_PAGES=1` for GitHub Pages at `https://nikankad.github.io/situation-monitor/`

## External Dependencies

- **D3.js** for interactive map visualization
- **CORS proxy** (Cloudflare Worker) for RSS feed parsing
- **CoinGecko API** for cryptocurrency data
