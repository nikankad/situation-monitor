/**
 * Data shaping shared by the design previews.
 *
 * Stories, places and outlets come from the headline list. Topic counts come from GDELT's
 * hourly history when it is available and from the headline list when it isn't.
 */

import { outletNamed } from '$lib/config/directory';
import { analyzeSentiment } from '$lib/analysis/sentiment';
import { CORRELATION_TOPICS } from '$lib/config/analysis';
import { getNewsCoordinates } from '$lib/config/map';
import type { MarketItem, NewsItem } from '$lib/types';
import { timeAgo } from '$lib/utils';
import type { CoverageHistory, StoryItem } from './types';

const HOUR = 60 * 60 * 1000;
export const HOURS = 24;
/** "Recent" compares the last 6 hours with the 6 before them. */
export const WINDOW = 6;

export interface Story {
	id: string;
	title: string;
	items: NewsItem[];
	sources: string[];
	/** Outlets that carried it. The archive knows of more than `items` holds. */
	outlets: number;
	/** Different wordings. Copies of one agency text count once, so this is closer to how many
	 *  newsrooms worked on the story. */
	versions: number;
	firstSeen: number;
	lastSeen: number;
	hourly: number[];
	isAlert: boolean;
	region?: string;
}

export interface Tone {
	/** Share of headlines matching negative, neutral and positive keywords. Sums to 1. */
	negative: number;
	neutral: number;
	positive: number;
}

export interface TopicRow {
	id: string;
	name: string;
	items: NewsItem[];
	sources: string[];
	hourly: number[];
	recent: number;
	previous: number;
	/** The change in count, allowing for more or less news overall. Above 1 is rising. */
	ratio: number;
	/** How sure the change is real and not chance. Useful for ranking topics of any size. */
	pace: number;
	/** What `hourly`, `recent` and `previous` count. */
	unit: 'articles' | 'headlines';
	tone: Tone;
}

export interface Place {
	id: string;
	name: string;
	lat: number;
	lon: number;
	items: NewsItem[];
	alerts: number;
}

/** Count items per hour, oldest first. The last bin is the hour ending at `now`. */
export function hourlyCounts(items: NewsItem[], now: number): number[] {
	const bins = new Array<number>(HOURS).fill(0);
	for (const item of items) {
		const bin = hourBin(item.timestamp, now);
		if (bin !== null) bins[bin]++;
	}
	return bins;
}

/** Which hourly bin a time falls in, or null outside the last 24 hours. */
export function hourBin(time: number, now: number): number | null {
	const hoursAgo = Math.floor((now - time) / HOUR);
	return hoursAgo >= 0 && hoursAgo < HOURS ? HOURS - 1 - hoursAgo : null;
}

/** Hourly bin of a GDELT step. Steps are named by when they start, so one on the hour is the later hour's. */
function stepBin(start: number, end: number): number | null {
	return hourBin(start + 1, end);
}

/** Headlines from the last 24 hours. */
export function lastDay<T extends NewsItem>(news: T[], now: number): T[] {
	return news.filter((i) => hourBin(i.timestamp, now) !== null);
}

export function sum(values: number[]): number {
	return values.reduce((total, v) => total + v, 0);
}

function uniqueSources(items: NewsItem[]): string[] {
	return [...new Set(items.map((i) => i.source))];
}

function titleKey(title: string): string {
	return title
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, ' ')
		.trim();
}

/**
 * GDELT stamps an article with the time it found it, often in one batch for many hours. Those
 * articles are good for seeing who carried a story but would add false spikes to hourly counts.
 */
export function hasPublishTime(item: NewsItem): boolean {
	return !item.id.startsWith('gdelt-');
}

/**
 * How well a headline can speak for its story. GDELT's are the least tidy, and outlets sometimes
 * post a sentence from the article, which ends in a full stop or runs long, instead of its title.
 * Between equals, an outlet from the directory goes first.
 */
function clarity(item: NewsItem): number {
	const sentence = /[.…]$/.test(item.title) || item.title.length > 120;
	return (hasPublishTime(item) ? 4 : 0) + (sentence ? 0 : 2) + (outletNamed(item.source) ? 1 : 0);
}

/**
 * Merge articles about the same event. Stories that most outlets wrote up in their own words
 * come first, then those carried by most outlets, then the newest.
 */
export function groupStories(news: StoryItem[], now: number): Story[] {
	const groups = new Map<string, StoryItem[]>();
	for (const item of news) {
		const key = item.story ?? titleKey(item.title);
		const group = groups.get(key);
		if (group) group.push(item);
		else groups.set(key, [item]);
	}

	return [...groups.entries()]
		.map(([id, members]) => {
			const items = [...members].sort((a, b) => clarity(b) - clarity(a));
			const sources = uniqueSources(items);
			const times = items.map((i) => i.timestamp);
			return {
				id,
				title: items[0].title,
				items,
				sources,
				outlets: Math.max(sources.length, ...members.map((i) => i.archived?.outlets ?? 0)),
				versions: Math.max(
					new Set(items.map((i) => titleKey(i.title))).size,
					...members.map((i) => i.archived?.versions ?? 0)
				),
				firstSeen: Math.min(...times),
				lastSeen: Math.max(...times),
				hourly: hourlyCounts(items.filter(hasPublishTime), now),
				isAlert: items.some((i) => i.isAlert),
				region: items.find((i) => i.region)?.region
			};
		})
		.sort(
			(a, b) =>
				Math.min(b.versions, b.outlets) - Math.min(a.versions, a.outlets) ||
				b.outlets - a.outlets ||
				b.lastSeen - a.lastSeen
		);
}

function toneOf(items: NewsItem[]): Tone {
	const d = analyzeSentiment(items, items.length)?.distribution;
	if (!d) return { negative: 0, neutral: 1, positive: 0 };
	return {
		negative: (d.alarming + d.critical + d.negative) / items.length,
		neutral: d.neutral / items.length,
		positive: d.positive / items.length
	};
}

/** Topic ids that don't read well when the hyphens are simply removed. */
const TOPIC_NAMES: Record<string, string> = {
	'ai-regulation': 'AI regulation',
	'israel-gaza': 'Israel and Gaza',
	'russia-ukraine': 'Russia and Ukraine'
};

export function topicName(id: string): string {
	if (id in TOPIC_NAMES) return TOPIC_NAMES[id];
	const name = id.replaceAll('-', ' ');
	return name.charAt(0).toUpperCase() + name.slice(1);
}

const PROPER_NAMES = /^(AI|China|Fed|Iran|Israel|Russia)\b/;

/** Topic name for use in the middle of a sentence. */
export function inSentence(name: string): string {
	return PROPER_NAMES.test(name) ? name : name.charAt(0).toLowerCase() + name.slice(1);
}

/** When the topic counts end. GDELT can run hours behind, so charts end at its last count. */
export function historyEnd(history: CoverageHistory | undefined, now: number): number {
	if (!history) return now;
	const last = Math.max(...Object.values(history).map((p) => p[p.length - 1]?.time ?? 0));
	return last > 0 ? Math.min(now, last + 15 * 60 * 1000) : now;
}

/**
 * Whether GDELT's counts cover the last day without holes. Its index sometimes skips hours, and
 * a chart would show each gap as silence and each return as a spike.
 */
export function isComplete(history: CoverageHistory, now: number): boolean {
	const end = historyEnd(history, now);
	const hours = new Set<number>();
	for (const points of Object.values(history)) {
		for (const p of points) {
			const bin = stepBin(p.time, end);
			if (bin !== null) hours.add(bin);
		}
	}
	return hours.size >= HOURS - 2;
}

/** All articles per hour. GDELT leaves out steps where a topic has none, so join every topic's. */
function overallVolume(history: CoverageHistory, end: number): number[] {
	const steps = new Map<number, number>();
	for (const points of Object.values(history)) for (const p of points) steps.set(p.time, p.total);
	const hourly = new Array<number>(HOURS).fill(0);
	for (const [time, total] of steps) {
		const bin = stepBin(time, end);
		if (bin !== null) hourly[bin] += total;
	}
	return hourly;
}

/** Compare two counts, scaling the earlier one by how much news there was overall. */
function compare(recent: number, previous: number, volume = 1): { ratio: number; pace: number } {
	const expected = previous * volume;
	return {
		ratio: recent / Math.max(1, expected),
		pace: (recent - expected) / Math.sqrt(Math.max(1, recent + expected))
	};
}

/** Counts between two times, for a topic with or without GDELT history. */
export function countBetween(
	topic: TopicRow,
	history: CoverageHistory | undefined,
	from: number,
	to: number
): number {
	const points = history?.[topic.id];
	if (!points) {
		return topic.items.filter((i) => hasPublishTime(i) && i.timestamp >= from && i.timestamp < to)
			.length;
	}
	return sum(points.filter((p) => p.time >= from && p.time < to).map((p) => p.count));
}

/**
 * One row per tracked topic with any coverage, busiest in the last 6 hours first.
 * With `history`, only topics it covers are listed, so every row counts the same thing.
 */
export function topicRows(news: NewsItem[], now: number, history?: CoverageHistory): TopicRow[] {
	const end = historyEnd(history, now);
	let volume = 1;
	if (history) {
		const totals = overallVolume(history, end);
		const before = sum(totals.slice(-2 * WINDOW, -WINDOW));
		if (before > 0) volume = sum(totals.slice(-WINDOW)) / before;
	}
	return CORRELATION_TOPICS.filter((topic) => !history || history[topic.id])
		.map((topic) => {
			const items = news.filter((i) => topic.patterns.some((p) => p.test(i.title)));
			const points = history?.[topic.id];
			let hourly = hourlyCounts(items.filter(hasPublishTime), now);
			if (points) {
				hourly = new Array<number>(HOURS).fill(0);
				for (const p of points) {
					const bin = stepBin(p.time, end);
					if (bin !== null) hourly[bin] += p.count;
				}
			}
			const recent = sum(hourly.slice(-WINDOW));
			const previous = sum(hourly.slice(-2 * WINDOW, -WINDOW));
			return {
				id: topic.id,
				name: topicName(topic.id),
				items,
				sources: uniqueSources(items),
				hourly,
				recent,
				previous,
				...compare(recent, previous, volume),
				unit: points ? ('articles' as const) : ('headlines' as const),
				tone: toneOf(items)
			};
		})
		.filter((row) => sum(row.hourly) > 0)
		.sort((a, b) => b.recent - a.recent || b.items.length - a.items.length);
}

/** Markets with a price, biggest move first. */
export function movers(markets: MarketItem[]): MarketItem[] {
	return markets
		.filter((m) => Number.isFinite(m.changePercent))
		.sort((a, b) => Math.abs(b.changePercent) - Math.abs(a.changePercent));
}

/** Group headlines by the place their title mentions. Headlines with no place are dropped. */
export function placesFrom(news: NewsItem[]): Place[] {
	const places = new Map<string, Place>();
	for (const item of news) {
		const at = getNewsCoordinates(item.title);
		if (!at) continue;
		let place = places.get(at.region);
		if (!place) {
			place = {
				id: at.region,
				name: placeName(at.region),
				lat: at.lat,
				lon: at.lon,
				items: [],
				alerts: 0
			};
			places.set(at.region, place);
		}
		place.items.push(item);
		if (item.isAlert) place.alerts++;
	}
	return [...places.values()].sort((a, b) => b.items.length - a.items.length);
}

const PLACE_NAMES: Record<string, string> = {
	usa: 'United States',
	uk: 'United Kingdom',
	saudi: 'Saudi Arabia',
	strait_hormuz: 'Strait of Hormuz'
};

function placeName(region: string): string {
	if (region in PLACE_NAMES) return PLACE_NAMES[region];
	return region
		.split('_')
		.map((w) => w.charAt(0).toUpperCase() + w.slice(1))
		.join(' ');
}

/** Where a value sits between the day's low and high, from 0 to 1. */
export function dayPosition(item: MarketItem, value: number | undefined): number | null {
	const { low, high } = item;
	if (low === undefined || high === undefined || value === undefined || !(high > low)) return null;
	return Math.min(1, Math.max(0, (value - low) / (high - low)));
}

export function formatPrice(price: number): string {
	if (Number.isNaN(price)) return '–';
	const digits = price >= 1000 ? 0 : 2;
	return price.toLocaleString('en-US', {
		minimumFractionDigits: digits,
		maximumFractionDigits: digits
	});
}

export function formatChange(percent: number): string {
	if (Number.isNaN(percent)) return '–';
	return `${percent > 0 ? '+' : percent < 0 ? '−' : ''}${Math.abs(percent).toFixed(1)}%`;
}

export function formatMillions(amount: number): string {
	if (amount >= 1e9) return `$${(amount / 1e9).toFixed(1)}B`;
	return amount >= 1e6 ? `$${(amount / 1e6).toFixed(0)}M` : `$${Math.round(amount / 1000)}K`;
}

/** "8m ago", or "just now". */
export function ago(timestamp: number): string {
	const text = timeAgo(timestamp);
	return text === 'just now' ? text : `${text} ago`;
}

export function count(n: number): string {
	return n.toLocaleString('en-US');
}

/** Contract descriptions arrive in capitals and can run to a paragraph. */
export function contractTitle(description: string): string {
	const text = /[a-z]/.test(description)
		? description
		: description.charAt(0) + description.slice(1).toLowerCase();
	return text.length > 90 ? `${text.slice(0, 88).replace(/\s+\S*$/, '')}…` : text;
}

export function clock(timestamp: number): string {
	return new Date(timestamp).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

/** Clock label for hourly bin `index`, for example "14:00". */
export function hourLabel(index: number, now: number): string {
	return clock(now - (HOURS - 1 - index) * HOUR);
}
