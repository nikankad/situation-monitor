/**
 * Headlines, prices, prediction markets and contracts, kept up to date.
 *
 * New headlines stream in as outlets post them (stream.ts). RSS feeds add outlets that aren't in
 * the stream, and GDELT adds more outlets and hourly topic counts, slowly, because it accepts one
 * request every few seconds. The archive (archive.svelte.ts) adds the rest of the world's outlets. Headlines are kept for two days in this browser.
 */

import {
	fetchAllMarkets,
	fetchGovContracts,
	fetchPolymarket,
	type Contract,
	type Prediction
} from '$lib/api';
import { fetchGdeltNews, fetchRssFeed, fetchRssNews, NEWS_CATEGORIES } from '$lib/api/news';
import { fetchCoverageTimeline, type CoveragePoint } from '$lib/api/timeline';
import { CORRELATION_TOPICS, containsAlertKeyword } from '$lib/config';
import { EXTRA_FEEDS, FEEDS } from '$lib/config/feeds';
import { keywordsStore } from '$lib/stores';
import type { MarketItem, NewsCategory } from '$lib/types';
import { fetchCoins } from './prices';
import { historyEnd, isComplete, topicRows } from './derive';
import { assignStories, nameOutlets, tidyTitle } from './stories';
import { fetchBacklog, openStream, type StreamState } from './stream';
import type { CoverageHistory, StoryItem } from './types';

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const KEEP_NEWS = 48 * HOUR;
const KEEP_COUNTS = HOUR;
/** Counts older than this no longer describe "now". */
const MAX_LAG = 3 * HOUR;
/** Switch from headline counts to GDELT counts once this many topics have them. */
const MIN_TOPICS = 6;
/** Stop asking GDELT after this many refusals in a row, until the next round. */
const MAX_REFUSALS = 3;
/** The stream can replay this much quickly. After a longer absence, ask each outlet instead. */
const REPLAY = 2 * HOUR;
/** Redraw at most this often while headlines pour in, and less often on slow devices. */
const FLUSH = 1000;
/** Sorting stories may take up this share of the time at most */
const BUSY = 0.05;
/** Saving the whole list is slow, so wait for a pause. */
const SAVE = 20 * 1000;
/** Browsers allow about five million characters; this many headlines take one or two. */
const MAX_SAVED = 4000;

const NEWS_KEY = 'designs_news_v1';
const COUNTS_KEY = 'designs_counts_v1';

/** Research paper listings, not news. One day's list outnumbers every other feed combined. */
const NOT_NEWS = new Set(['ArXiv AI']);

/** The free price source quotes funds that follow each market, so the price shown is the fund's. */
const FUNDS: Record<string, string> = {
	'^GSPC': 'SPY',
	'^IXIC': 'QQQ',
	'^DJI': 'DIA',
	'^VIX': 'VIXY',
	'GC=F': 'GLD',
	'CL=F': 'USO',
	XLE: 'XLE'
};

const GDELT_CATEGORIES: NewsCategory[] = ['intel', 'politics', 'finance'];

function read<T>(key: string, fallback: T): T {
	try {
		const saved = localStorage.getItem(key);
		return saved ? (JSON.parse(saved) as T) : fallback;
	} catch {
		return fallback;
	}
}

function write(key: string, value: unknown): void {
	try {
		localStorage.setItem(key, JSON.stringify(value));
	} catch {
		// Storage is full or blocked; the page still works from what it just loaded
	}
}

type SavedCounts = Record<string, { at: number; points: Array<[number, number, number]> }>;

class LiveData {
	news = $state.raw<StoryItem[]>([]);
	markets = $state.raw<MarketItem[]>([]);
	predictions = $state.raw<Prediction[]>([]);
	contracts = $state.raw<Contract[]>([]);
	counts = $state.raw<CoverageHistory>({});
	now = $state(Date.now());
	/** True once there is something to draw, or the first attempt has failed. */
	ready = $state(false);
	updated = $state<number | null>(null);
	marketsLoaded = $state(false);
	miscLoaded = $state(false);
	/** Headlines each feed returned last time; 0 means it didn't answer. */
	feeds = $state.raw<Record<string, number>>({});

	/** GDELT counts, when enough topics have them without gaps. They may end hours ago. */
	history = $derived(
		Object.keys(this.counts).length >= MIN_TOPICS && isComplete(this.counts, this.now)
			? this.counts
			: undefined
	);
	/** The same counts, only if they are recent enough to say what is happening now. */
	freshHistory = $derived(
		this.history && this.now - historyEnd(this.history, this.now) < MAX_LAG
			? this.history
			: undefined
	);

	stream = $state<StreamState>('connecting');
	/** Outlets that answered when asked for their recent posts. */
	outletsAnswered = $state(0);
	/** Headlines that just came in, for the map to point out. */
	arrivals = $state.raw<StoryItem[]>([]);

	private pending: StoryItem[] = [];
	private flushing: ReturnType<typeof setTimeout> | undefined;
	private saving: ReturnType<typeof setTimeout> | undefined;
	private stopStream: (() => void) | undefined;
	private users = 0;
	private timers: ReturnType<typeof setInterval>[] = [];
	private countingSince = 0;
	private hasArchive = false;
	/** How long the last sorting took, in ms */
	private effort = 0;

	/** Start loading and refreshing. Returns a function that stops it. */
	start(): () => void {
		if (this.users++ === 0) this.begin();
		return () => {
			if (--this.users > 0) return;
			this.timers.forEach(clearInterval);
			this.stopStream?.();
		};
	}

	private begin(): void {
		this.now = Date.now();
		this.addNews(read<StoryItem[]>(NEWS_KEY, []));
		if (this.news.length > 0) this.ready = true;

		const streamed = this.news.find((i) => i.id.startsWith('sky-'));
		const gap = this.now - (streamed?.timestamp ?? 0);
		this.stopStream = openStream(
			gap < REPLAY && streamed ? streamed.timestamp : this.now - REPLAY / 4,
			(item) => this.receive([item]),
			(state) => (this.stream = state)
		);
		if (gap >= REPLAY) {
			void fetchBacklog((items) => {
				this.outletsAnswered++;
				this.receive(items);
			});
		}

		const saved = Object.entries(read<SavedCounts>(COUNTS_KEY, {}));
		this.counts = Object.fromEntries(
			saved
				.filter(([, s]) => this.now - s.at < KEEP_COUNTS)
				.map(([id, s]) => [id, s.points.map(([time, count, total]) => ({ time, count, total }))])
		);

		const loadNews = async () => {
			await this.loadFeeds();
			void this.loadGdelt();
		};
		void loadNews();
		void this.loadMarkets();
		void this.loadMisc();
		this.timers = [
			setInterval(() => (this.now = Date.now()), 30 * 1000),
			setInterval(() => void this.loadMarkets(), 2 * MINUTE),
			setInterval(() => void loadNews(), 5 * MINUTE),
			setInterval(() => void this.loadMisc(), 30 * MINUTE)
		];
	}

	/** Collect headlines for a moment, then add them together. */
	private receive(items: StoryItem[]): void {
		this.pending.push(...items);
		this.flushing ??= setTimeout(
			() => {
				this.flushing = undefined;
				const batch = this.pending;
				this.pending = [];
				const known = new Set(this.news.map((i) => i.id));
				this.addNews(batch);
				this.ready = true;
				this.updated = Date.now();
				this.arrivals = this.news.filter(
					(i) => i.id.startsWith('sky-') && !known.has(i.id) && this.now - i.timestamp < 3 * MINUTE
				);
				this.save();
			},
			Math.max(FLUSH, this.effort / BUSY)
		);
	}

	/** The archive's headlines replace the ones it gave before. */
	addArchive(items: StoryItem[]): void {
		this.hasArchive = items.length > 0;
		this.news = this.news.filter((i) => !i.archived || !i.id.startsWith('gkg-'));
		this.addNews(items);
		this.ready = true;
	}

	private save(): void {
		this.saving ??= setTimeout(() => {
			this.saving = undefined;
			// The archive's headlines come back with the next visit anyway
			const own = this.news.filter((i) => !i.id.startsWith('gkg-'));
			write(
				NEWS_KEY,
				own.slice(0, MAX_SAVED).map((i) => ({ ...i, archived: undefined }))
			);
		}, SAVE);
	}

	/** Merge new articles in, drop repeats and old ones, and work out the stories again. */
	private addNews(incoming: StoryItem[]): void {
		const started = performance.now();
		const now = Date.now();
		const keywords = keywordsStore.getActiveKeywords();
		const byLink = new Map<string, StoryItem>();
		// GDELT last: it only knows when it found an article, not when it was published. Then oldest
		// first, so an article posted again later keeps its first time
		const all = nameOutlets([...incoming, ...this.news]).sort(
			(a, b) =>
				Number(a.id.startsWith('gdelt-')) - Number(b.id.startsWith('gdelt-')) ||
				a.timestamp - b.timestamp
		);
		for (const item of all) {
			const age = now - item.timestamp;
			if (NOT_NEWS.has(item.source) || !item.pubDate || age < 0 || age > KEEP_NEWS) continue;
			const key = item.link.replace(/[?#].*$/, '');
			// Outlets reissue one article under several addresses
			const copy = `${item.source} ${item.title.toLowerCase()}`;
			const twin = byLink.get(key) ?? byLink.get(copy);
			if (twin) {
				twin.archived ??= item.archived;
				continue;
			}
			const alert = containsAlertKeyword(item.title, keywords);
			const kept: StoryItem = {
				id: item.id,
				title: item.id.startsWith('gdelt-') ? tidyTitle(item.title) : item.title,
				link: item.link,
				pubDate: item.pubDate,
				timestamp: item.timestamp,
				source: item.source,
				category: item.category,
				isAlert: alert.isAlert,
				region: item.region,
				urgent: item.urgent,
				archived: item.archived
			};
			byLink.set(key, kept);
			byLink.set(copy, kept);
		}
		const kept = [...new Set(byLink.values())];
		const stories = assignStories(kept, (i) => i.archived?.story);
		this.news = kept
			.map((item) => ({ ...item, story: stories.get(item.id) }))
			.sort((a, b) => b.timestamp - a.timestamp);
		this.now = now;
		this.effort = performance.now() - started;
	}

	private async loadFeeds(): Promise<void> {
		const results = await Promise.all([
			...NEWS_CATEGORIES.map((c) => fetchRssNews(c)),
			...EXTRA_FEEDS.map((f) => fetchRssFeed(f.url, f.name, f.category))
		]);
		const items = results.flat();
		const names = NEWS_CATEGORIES.flatMap((c) => FEEDS[c].map((f) => f.name));
		this.feeds = Object.fromEntries(
			names.map((name) => [name, items.filter((i) => i.source === name).length])
		);
		if (items.length > 0) {
			this.addNews(items);
			this.updated = Date.now();
			this.save();
		}
		this.ready = true;
	}

	/** More outlets for the stories, then hourly counts for each topic. */
	private async loadGdelt(): Promise<void> {
		// A full round takes minutes, so let one finish before starting the next
		if (Date.now() - this.countingSince < 10 * MINUTE) return;
		this.countingSince = Date.now();
		let refusals = 0;

		// The archive already holds what this would find
		for (const category of this.hasArchive ? [] : GDELT_CATEGORIES) {
			const items = await fetchGdeltNews(category, {
				timespan: '1d',
				maxRecords: 250,
				sort: 'hybridrel'
			});
			if (items.length > 0) {
				refusals = 0;
				this.addNews(items);
				this.save();
			} else if (++refusals >= MAX_REFUSALS) return;
		}

		// Topics in the headlines come first, so the most useful counts arrive soonest
		const mentioned = new Map(topicRows(this.news, this.now).map((t) => [t.id, t.items.length]));
		const queue = [...CORRELATION_TOPICS].sort(
			(a, b) => (mentioned.get(b.id) ?? 0) - (mentioned.get(a.id) ?? 0)
		);
		const saved = read<SavedCounts>(COUNTS_KEY, {});
		refusals = 0;
		for (const topic of queue) {
			if (this.users === 0) return;
			if (Date.now() - (saved[topic.id]?.at ?? 0) < KEEP_COUNTS) continue;
			const points: CoveragePoint[] | null = await fetchCoverageTimeline(topic.query);
			if (!points) {
				if (++refusals >= MAX_REFUSALS) return;
				continue;
			}
			refusals = 0;
			this.counts = { ...this.counts, [topic.id]: points };
			saved[topic.id] = {
				at: Date.now(),
				points: points.map((p) => [p.time, p.count, p.total])
			};
			write(COUNTS_KEY, saved);
		}
	}

	private async loadMarkets(): Promise<void> {
		const [data, coins] = await Promise.all([
			fetchAllMarkets(),
			fetchCoins(Date.now()).catch(() => [])
		]);
		const energy = data.sectors.filter((s) => s.symbol === 'XLE');
		const fromExchange: MarketItem[] = [
			...data.indices,
			...data.commodities,
			...energy.map((s) => ({ ...s, name: 'Energy sector' }))
		].map((m) => (FUNDS[m.symbol] ? { ...m, name: `${m.name} (${FUNDS[m.symbol]})` } : m));
		const crypto: MarketItem[] = coins.length
			? coins
			: data.crypto.map((c) => ({
					symbol: c.symbol,
					name: c.name,
					price: c.current_price,
					change: c.price_change_24h,
					changePercent: c.price_change_percentage_24h,
					type: 'crypto'
				}));
		const priced = [...fromExchange, ...crypto].filter((m) => m.price > 0);
		// Keep the last good prices if a refresh fails
		if (priced.length > 0) this.markets = priced;
		this.marketsLoaded = true;
	}

	private async loadMisc(): Promise<void> {
		await Promise.all([
			fetchPolymarket().then((found) => {
				if (found.length > 0) this.predictions = found;
			}),
			fetchGovContracts().then((found) => {
				if (found.length > 0) this.contracts = found;
			})
		]);
		this.miscLoaded = true;
	}
}

export const live = new LiveData();
