# Situation Monitor

A live view of world affairs: what is happening, how it fits together, and who is reporting it. A small job counts the news of thousands of outlets twice an hour, and the site joins that with live sources in the browser. Readers can make an account, which keeps their topics and settings on all their devices. Built for educational purposes.

![Situation Monitor Dashboard](static/ss.png)

## Features

- **Overview** - World map colored by watch level, headlines or travel advice, disaster alerts, a 24-hour timeline, situations, recent changes and headlines as they arrive
- **For you** - Stories in the reader's own order, each with the reason it is there. “More or less like this” changes it
- **Accounts** - Optional. Sign in with a passkey or Google; no password and no email address
- **Briefing** - The day written up as one story: the main situations, what happened in each, how violence compares with usual, and what else stands out
- **What changed** - What got worse or better since your last visit, or over 1, 7 or 30 days: watch levels, violence, threats, travel advice, sanctions, shipping and disasters, plus who is gaining or losing attention
- **Map** - Violence, protests and threats by city, with layers for deaths in conflict, military aircraft, shipping routes, fires and disasters
- **Situations** - Each ongoing situation in full, with three months of history, every development, and what outlets in each country say about it
- **Live** - Running feed from about a hundred outlets, filtered by region, kind of event or word
- **Stories** - Headlines about the same event grouped into one story, showing which outlets carried it and when, filtered by kind of event
- **Trends** - Reports of violence and protests worldwide over three months, countries out of the ordinary, hostile acts between countries, which countries get the attention, names on the rise, countries named together, and hour-by-hour charts of countries, kinds of event and the topics the headlines share
- **Countries** - 193 countries with news, watch level, travel advice, disasters, prediction markets and World Bank figures
- **Alerts** - Disasters, earthquakes, disease outbreaks, US sanctions and travel warnings, and software under attack
- **Sea and air** - Ships a day through 28 chokepoints against last year, and military aircraft in the air
- **Markets** - Metals, crypto, currencies and stocks, Polymarket odds and new US government contracts
- **Ask AI** - Ask about anything the site shows. Answers cite the reports they rest on. Runs on the reader's own account: sign in with OpenRouter (Claude, ChatGPT, Gemini and free models) or paste a Claude or Gemini key
- **My topics** - Make your own topics from words and countries, pick one from the news, or share a set by link. The bar under the menu limits every page to the topics you choose. Optional browser notifications

Watch levels are a rule of thumb for where to look first, not a forecast. Each one lists its reasons. Places and kinds of event are read from headlines, so some will be wrong.

## Where the sentences come from

No sentence about the news is stored in the code as finished text. Each one is a template filled with counts when the page opens. "Reports of violence are far above a usual day in Lebanon (183 against 27)" means that GDELT filed 183 events in the last 24 hours as assault, fighting or mass violence there, and that the middle value of the last 30 days, scaled to how much news there is today, is 27. While a page is open, the browser reads GDELT's newest event files every 10 minutes, so these counts move even when the collector is late.

GDELT often files talk of an attack as an attack. Where threats outnumber violence, the site says that threats are up and doesn't count it as violence.

Nothing about the news is typed in or saved with the site. The topics on the Trends page are names that at least three outlets used in the last 24 hours, so there is no list of topics to keep up to date. The only other topics are the ones a reader makes, which stay in their browser. Travel advice and country figures are read by the collector, and the browser checks the UK advice again. Only what is needed to read headlines is fixed: country names and locations, words that mark kinds of event, lists of outlets, and the rules for watch levels.

## Topics

A topic has words to look for, words to leave out, and countries. A headline needs one of the words and, if countries are chosen, its story must be about one of them. Matching happens in the browser on the headlines it holds (the last 24 hours), and a search of GDELT for each topic adds more outlets when GDELT answers. Those extra headlines count only for the topic, so following something doesn't make it look bigger in the world's news.

While topics are chosen, headlines, stories, situations, the briefing, trends and Ask AI are about them alone. The map, alerts, changes and markets keep to what mentions them or the countries they are about. Watch levels and counts of violence always cover all news.

## Ask AI

The browser sends each question straight to the service the reader connects, with the counts, numbered headlines and signals on the site at that moment. There is no server in between, and the site's owner pays nothing. The key is kept in the tab, or on the device if the reader asks for that.

Signing in directly with a claude.ai or ChatGPT plan isn't possible here. Anthropic doesn't allow it in other products, and OpenAI limits it to programs on the reader's own computer unless it approves the site. OpenAI's API also hides its error replies from web pages, so their models are offered through OpenRouter.

## The news collector

`.github/workflows/collect.yml` runs `node scripts/collect.mjs` twice an hour. It reads GDELT's raw files (every article it indexed in the last 24 hours, plus 90 days of recorded events), groups the headlines into stories, reads the other sources below, notes what changed since the last run, and force-pushes a few JSON files to the `data` branch, where the site reads them. The first run also loads the past, which takes a minute or two. Without the `data` branch the site still works from its live sources.

The site shows up to when the news was counted. Scheduled workflows run only from the default branch, often start late (GitHub has left gaps of several hours), and GitHub pauses them after 60 days without activity in the repository.

To have an AI model write the analysis at the top of the briefing, add a repository secret `ANTHROPIC_API_KEY`. It writes a new one about every six hours, which is billed to your Anthropic account. Without the secret, the briefing is put together from counts and headlines alone.

To add internet outages, create a free Cloudflare API token that can read Radar and add it as a repository secret `CLOUDFLARE_RADAR_TOKEN`.

To try the collector on your computer:

```bash
node scripts/collect.mjs archive     # writes archive/*.json
npx --yes http-server archive --cors -p 4199
VITE_ARCHIVE_URL=http://localhost:4199 npm run dev
```

The earlier dashboard is at `/classic` and the design previews are at `/designs`.

## Tech Stack

- **Frontend**: SvelteKit, TypeScript, Tailwind CSS
- **Build**: Vite, PostCSS
- **Testing**: Vitest, Playwright
- **Data Sources**:
  - Bluesky (outlets' own accounts, streamed live; the list is in `src/lib/config/outlets.ts`)
  - News feeds and Polymarket, through a Cloudflare Worker proxy
  - [GDELT](https://www.gdeltproject.org/) (worldwide news index and event history)
  - [NASA FIRMS](https://firms.modaps.eosdis.nasa.gov/) (fires and heat seen by satellite)
  - [IMF PortWatch](https://portwatch.imf.org/) (ships through chokepoints)
  - [adsb.lol](https://www.adsb.lol/) (military aircraft, Open Database License)
  - [Uppsala Conflict Data Program](https://ucdp.uu.se/) (deaths in conflict, CC BY 4.0)
  - US State Department (travel advice) and Federal Register (sanctions notices)
  - Cloudflare Radar (internet outages, CC BY-NC 4.0, needs a token)
  - GDACS (disaster alerts)
  - USGS (earthquakes), WHO (outbreaks) and CISA (exploited software)
  - Frankfurter (European Central Bank exchange rates)
  - GOV.UK (travel advice, Open Government Licence)
  - Wikipedia current events (CC BY-SA 4.0)
  - World Bank (country figures, CC BY 4.0)
  - CoinGecko, Finnhub and USAspending

## Getting Started

### Prerequisites

- Node.js 22+
- npm/pnpm

### Installation

```bash
# Clone the repository
git clone <repository-url>
cd situation-monitor

# Install dependencies
npm install

# Setup environment variables
cp .env.example .env
```

### Environment Configuration

Update `.env` with your API keys:

```env
VITE_FINNHUB_API_KEY=your_finnhub_key
```

**Getting API Keys:**
- [Finnhub](https://finnhub.io/) - Free tier available

### Development

```bash
# Start dev server
npm run dev

# Run tests
npm test

# Run end-to-end tests
npm run test:e2e

# Build for production
npm run build

# Run the built site as Cloudflare would, with a local database
npm run preview

# Update where countries are (codes, capitals, locations)
node scripts/update-countries.mjs
```

### Accounts and hosting

The site is a [Cloudflare Worker](https://developers.cloudflare.com/workers/) that serves the pages and answers `/api`, with a D1 database for accounts. `npm run dev` and `npm run preview` make a local copy of the database by themselves. To try signing in with Google locally, put `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in a file named `.dev.vars`.

`.github/workflows/deploy-app.yml` deploys it on every push to `main`, once these repository secrets exist:

| Secret | What it is |
|---|---|
| `CLOUDFLARE_API_TOKEN` | A token that can edit Workers and D1. Start from Cloudflare's “Edit Cloudflare Workers” template and add “D1: Edit” |
| `CLOUDFLARE_ACCOUNT_ID` | Shown on the Workers page of the Cloudflare dashboard |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Optional: an OAuth client for a web application, with `https://<the site's address>/api/google/callback` as its redirect address |

The first deployment creates the database. Passkeys belong to the address they were made on, so settle on an address before people sign up: moving to another one locks out everyone who only has a passkey.

GitHub Pages can only serve files. The copy that `deploy.yml` puts there is built with `VITE_GITHUB_PAGES=1`, and has everything except accounts.

## Project Structure

```
config/                 # Build, styling, lint, and test tooling
docs/                   # Project documentation and roadmap
src/
├── collector/           # Scheduled job that gathers the world's news
├── lib/
│   ├── archive/         # Reads GDELT's files and compares days with what is usual
│   ├── analysis/        # Sentiment, narrative, correlation analysis
│   ├── api/            # External API integrations
│   ├── components/     # Svelte components (panels, modals, layout)
│   ├── config/         # Dashboard data and feature configuration
│   ├── server/         # Accounts: database, sessions, passkeys, Google
│   ├── services/       # Cache, circuit breaker, deduplication
│   ├── stores/         # Svelte stores (state management)
│   ├── types/          # TypeScript type definitions
│   └── utils/          # Utility functions
└── routes/             # SvelteKit routes
static/                 # Public assets
migrations/             # Tables of the accounts database
.github/workflows/      # CI and deployment
```

Run tooling through the npm scripts above; they select the files in `config/`.
SvelteKit, TypeScript, Prettier, and Vercel keep their conventional configuration
files at the repository root for automatic discovery. See [the configuration
guide](config/README.md) for individual tool commands.

## Key Features Explained

### Panel System
The dashboard consists of configurable panels that can be enabled/disabled and reordered:
- Global Situation map (GDELT-derived conflict regions, news clusters)
- News panels (Politics, Tech, Finance, Government)
- Markets (indices, sectors, commodities, crypto)
- Pattern Analysis and Global Sentiment
- Polymarket and Gov Contracts

### Settings
Access dashboard settings to:
- Toggle panels on/off
- Reorder panels via drag-and-drop
- Switch between light/dark themes
- Reset to default configuration

## Data Sources

- **GDELT Project** - Global conflict and event data
- **Reuters, AP, Foreign Affairs, CSIS, Brookings** - News sources
- **War on the Rocks, Bellingcat, ISW** - Specialized geopolitical analysis
- **Finnhub** - Financial market data
- Additional verified intelligence sources

## Performance Features

- **Circuit Breaker** - Prevents cascading API failures
- **Request Deduplication** - Eliminates redundant API calls
- **Response Caching** - Reduces API usage and improves responsiveness
- **Request Registry** - Tracks in-flight requests to prevent duplicates

## Testing

```bash
# Unit tests (once)
npm run test:unit

# Watch mode
npm run test

# Type checking and lint
npm run check
npm run lint

# E2E tests (requires a built preview server)
npm run test:e2e
```

## Disclaimer

This tool is for informational purposes only. Always verify information through official sources before making decisions.



## Contributing

Contributions are welcome. Please ensure tests pass and code follows the existing style.

## Support

For issues, questions, or suggestions, please open an issue in the repository.

---

_Fork of [hipcityreg/situation-monitor](https://github.com/hipcityreg/situation-monitor)_

---

